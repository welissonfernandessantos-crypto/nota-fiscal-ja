import { createHmac, timingSafeEqual } from "node:crypto";
import { lerSegredo } from "../segredos";
import type { EventoPagamento, GatewayPagamento, Pagador } from "./gateway";

/**
 * Mercado Pago pela API de Orders (o tipo de API que o painel do Mercado Pago oferece hoje
 * para aplicações novas; a API de Preferences antiga virou legado).
 *
 * - Pix: order "online" automática com pagamento Pix; o QR Code aparece na nossa tela.
 * - Cartão: order de Checkout Pro (processing_mode "manual"); o cliente é levado ao checkout_url.
 * - Chave de API = Access Token da aplicação do administrador, cadastrado no painel.
 *   Credenciais de teste (sandbox) e de produção usam o mesmo código; muda só o token.
 * - Segredo do webhook = "assinatura secreta" mostrada em Suas integrações > Webhooks (evento "Order").
 * - O webhook nunca é confiado sozinho: depois de validar a assinatura, a order é
 *   consultada na API do Mercado Pago e só então o status é aceito.
 */
const API = "https://api.mercadopago.com";
const PIX_VALIDADE_MIN = 60;

async function token(): Promise<string> {
  const t = await lerSegredo("gateway_api_key");
  if (!t) throw new Error("Cadastre o Access Token do Mercado Pago no painel (Configurações > Recebimento).");
  return t.trim();
}

async function chamar<T>(metodo: "GET" | "POST", caminho: string, corpo?: unknown, idempotencia?: string): Promise<T> {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${await token()}`,
      "Content-Type": "application/json",
      ...(idempotencia ? { "X-Idempotency-Key": idempotencia } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j as { message?: string; errors?: { message?: string; details?: string[] }[] };
    const msg = e.errors?.map((x) => [x.message, ...(x.details ?? [])].filter(Boolean).join(": ")).join("; ") || e.message || r.statusText;
    throw new Error(`Mercado Pago recusou a cobrança (${r.status}): ${msg}`);
  }
  return j as T;
}

/** Valor em reais no formato de texto que a API de Orders pede ("4.90"). */
const reais = (centavos: number) => (centavos / 100).toFixed(2);

const cacheTeste = new Map<string, boolean>();

/**
 * Diz se o token é de teste. As credenciais de teste novas também começam com APP_USR-,
 * então perguntamos ao Mercado Pago de quem é a conta: usuários de teste têm e-mail @testuser.com.
 */
async function tokenDeTeste(): Promise<boolean> {
  const t = await token();
  if (t.startsWith("TEST-")) return true;
  if (cacheTeste.has(t)) return cacheTeste.get(t)!;
  const eu = await chamar<{ nickname?: string; email?: string; tags?: string[] }>("GET", "/users/me").catch(() => null);
  const teste = Boolean(eu && (eu.email?.endsWith("@testuser.com") || /^test/i.test(eu.nickname ?? "") || eu.tags?.includes("test_user")));
  if (eu) cacheTeste.set(t, teste);
  return teste;
}

/** No sandbox o Mercado Pago só aceita e-mail de comprador de teste. */
async function emailPagador(email: string | null): Promise<string> {
  if (await tokenDeTeste()) return "comprador@testuser.com";
  if (!email) throw new Error("Para pagar, cadastre um e-mail de avisos da empresa.");
  return email;
}

function pagadorMP(p: Pagador, email: string) {
  const doc = (p.documento ?? "").replace(/\D/g, "");
  const [primeiro, ...resto] = p.nome.trim().split(/\s+/);
  return {
    email,
    first_name: primeiro || undefined,
    last_name: resto.join(" ") || undefined,
    identification: doc.length === 14 ? { type: "CNPJ", number: doc } : doc.length === 11 ? { type: "CPF", number: doc } : undefined,
  };
}

interface OrderMP {
  id: string;
  status: string;
  status_detail?: string;
  total_amount: string;
  total_paid_amount?: string;
  external_reference?: string;
  checkout_url?: string;
  transactions?: { payments?: { id: string; status: string; payment_method?: { id?: string; type?: string; qr_code?: string; qr_code_base64?: string } }[] };
}

function traduzirStatus(o: OrderMP): EventoPagamento["status"] {
  switch (o.status) {
    case "processed": return "pago";
    case "failed": return "recusado";
    case "canceled":
    case "expired": return "expirado";
    case "refunded":
    case "charged_back": return "estornado";
    default: return "pendente"; // created, processing, action_required
  }
}

function traduzirMetodo(o: OrderMP): EventoPagamento["metodo"] {
  const pg = o.transactions?.payments?.find((p) => p.status === "processed") ?? o.transactions?.payments?.[0];
  const tipo = pg?.payment_method?.type;
  if (pg?.payment_method?.id === "pix" || tipo === "bank_transfer") return "pix";
  if (tipo === "ticket") return "boleto";
  return tipo ? "cartao" : undefined;
}

/**
 * Confere o cabeçalho x-signature: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;".
 * A documentação manda o id em minúsculas e o SDK oficial usa como veio; aceitamos os dois.
 */
export function assinaturaValida(segredo: string, xSignature: string | null, xRequestId: string | null, dataId: string): boolean {
  if (!xSignature) return false;
  const partes = Object.fromEntries(xSignature.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const { ts, v1 } = partes;
  if (!ts || !v1 || !/^[0-9a-f]+$/i.test(v1)) return false;
  const recebido = Buffer.from(v1, "hex");
  return [...new Set([dataId, dataId.toLowerCase()])].some((id) => {
    const manifesto = `id:${id};${xRequestId ? `request-id:${xRequestId};` : ""}ts:${ts};`;
    const esperado = createHmac("sha256", segredo).update(manifesto).digest();
    return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
  });
}

export const gatewayMercadoPago: GatewayPagamento = {
  nome: "mercadopago",

  async criarPix({ pagamentoId, valorCentavos, pagador }) {
    const expiraEm = new Date(Date.now() + PIX_VALIDADE_MIN * 60_000);
    const order = await chamar<OrderMP>("POST", "/v1/orders", {
      type: "online",
      processing_mode: "automatic",
      total_amount: reais(valorCentavos),
      external_reference: pagamentoId,
      // No sandbox, comprador "APRO" faz o Mercado Pago aprovar o Pix sozinho em instantes.
      payer: (await tokenDeTeste())
        ? { email: "test_payer@example.com", first_name: "APRO" }
        : pagadorMP(pagador, await emailPagador(pagador.email)),
      transactions: { payments: [{ amount: reais(valorCentavos), payment_method: { id: "pix", type: "bank_transfer" }, expiration_time: `PT${PIX_VALIDADE_MIN}M` }] },
    }, `pix-${pagamentoId}`);
    const pm = order.transactions?.payments?.[0]?.payment_method;
    if (!pm?.qr_code) throw new Error("O Mercado Pago não devolveu o código Pix. Confira se a conta tem chave Pix cadastrada.");
    return { gatewayId: order.id, copiaCola: pm.qr_code, qrCodeBase64: pm.qr_code_base64 ?? null, expiraEm };
  },

  async criarCheckoutCartao({ pagamentoId, valorCentavos, descricao, pagador, urlRetorno }) {
    const https = urlRetorno.startsWith("https://");
    const order = await chamar<OrderMP>("POST", "/v1/orders", {
      type: "online",
      processing_mode: "manual",
      capture_mode: "automatic_async",
      total_amount: reais(valorCentavos),
      external_reference: pagamentoId,
      description: descricao.slice(0, 150),
      payer: { email: await emailPagador(pagador.email) },
      items: [{ title: descricao.slice(0, 150), quantity: 1, unit_price: reais(valorCentavos) }],
      config: {
        online: https ? { success_url: urlRetorno, failure_url: urlRetorno, pending_url: urlRetorno, auto_return: "all" } : undefined,
        // Boleto fica de fora: demora dias e a nota precisa sair na hora.
        payment_method: { not_allowed_types: ["ticket"], max_installments: 1 },
      },
    }, `cartao-${pagamentoId}-${Date.now()}`);
    if (!order.checkout_url) throw new Error("O Mercado Pago não devolveu o endereço de pagamento.");
    return { url: order.checkout_url };
  },

  async lerWebhook(req) {
    const url = new URL(req.url);
    const corpo = (await req.json().catch(() => null)) as { type?: string; data?: { id?: string | number } } | null;
    const tipo = corpo?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
    const dataId = url.searchParams.get("data.id") ?? (corpo?.data?.id != null ? String(corpo.data.id) : null);
    if (!dataId) return null;
    // Outros eventos (ex.: "payment", se marcado no painel) não interessam: responde ok para não haver reenvio.
    if (tipo !== "order") return { gatewayId: "", status: "pendente" };

    const segredo = await lerSegredo("gateway_webhook_token");
    if (!segredo || !assinaturaValida(segredo, req.headers.get("x-signature"), req.headers.get("x-request-id"), dataId)) return null;

    // Fonte da verdade: a própria API do Mercado Pago.
    const order = await chamar<OrderMP>("GET", `/v1/orders/${encodeURIComponent(dataId.toUpperCase())}`);
    const pago = order.total_paid_amount ?? order.total_amount;
    return {
      gatewayId: order.id,
      pagamentoId: order.external_reference,
      valorCentavos: Math.round(Number(pago) * 100),
      metodo: traduzirMetodo(order),
      status: traduzirStatus(order),
    };
  },
};
