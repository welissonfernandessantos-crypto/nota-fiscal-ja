import { createHmac, timingSafeEqual } from "node:crypto";
import { lerSegredo } from "../segredos";
import type { EventoPagamento, GatewayPagamento, Pagador } from "./gateway";
import { urlSite } from "./url";

/**
 * Mercado Pago (API de pagamentos v1 + Checkout Pro para cartão).
 *
 * - Chave de API = Access Token da aplicação do administrador, cadastrado no painel.
 *   Credenciais de teste (sandbox) e de produção usam o mesmo código; muda só o token.
 * - Segredo do webhook = "assinatura secreta" mostrada em Suas integrações > Webhooks.
 * - O webhook nunca é confiado sozinho: depois de validar a assinatura, o pagamento é
 *   consultado na API do Mercado Pago e só então o status é aceito.
 */
const API = "https://api.mercadopago.com";
const PIX_VALIDADE_MIN = 60;

async function token(): Promise<string> {
  const t = await lerSegredo("gateway_api_key");
  if (!t) throw new Error("Cadastre o Access Token do Mercado Pago no painel (Configurações > Pagamentos).");
  return t;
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
    const msg = (j as { message?: string }).message ?? r.statusText;
    throw new Error(`Mercado Pago recusou a cobrança (${r.status}): ${msg}`);
  }
  return j as T;
}

function urlWebhook(): string | undefined {
  const base = urlSite();
  // O Mercado Pago só aceita endereço público https; em localhost o aviso fica pelo painel deles.
  return base.startsWith("https://") ? `${base}/api/pagamentos/webhook/mercadopago` : undefined;
}

function pagadorMP(p: Pagador) {
  const doc = (p.documento ?? "").replace(/\D/g, "");
  const [primeiro, ...resto] = p.nome.trim().split(/\s+/);
  return {
    email: p.email ?? undefined,
    first_name: primeiro,
    last_name: resto.join(" ") || undefined,
    identification: doc.length === 14 ? { type: "CNPJ", number: doc } : doc.length === 11 ? { type: "CPF", number: doc } : undefined,
  };
}

interface PagamentoMP {
  id: number;
  status: string;
  transaction_amount: number;
  external_reference: string | null;
  payment_type_id: string;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
}

function traduzirStatus(s: string): EventoPagamento["status"] {
  switch (s) {
    case "approved": return "pago";
    case "rejected": return "recusado";
    case "cancelled": return "expirado";
    case "refunded":
    case "charged_back": return "estornado";
    default: return "pendente"; // pending, in_process, authorized, in_mediation
  }
}

function traduzirMetodo(t: string): EventoPagamento["metodo"] {
  if (t === "bank_transfer") return "pix";
  if (t === "ticket") return "boleto";
  return "cartao";
}

/** Confere o cabeçalho x-signature: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;". */
export function assinaturaValida(segredo: string, xSignature: string | null, xRequestId: string | null, dataId: string): boolean {
  if (!xSignature) return false;
  const partes = Object.fromEntries(xSignature.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const { ts, v1 } = partes;
  if (!ts || !v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  let manifesto = `id:${id};`;
  if (xRequestId) manifesto += `request-id:${xRequestId};`;
  manifesto += `ts:${ts};`;
  const esperado = createHmac("sha256", segredo).update(manifesto).digest("hex");
  const a = Buffer.from(esperado, "hex");
  const b = Buffer.from(v1, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export const gatewayMercadoPago: GatewayPagamento = {
  nome: "mercadopago",

  async criarPix({ pagamentoId, valorCentavos, descricao, pagador }) {
    if (!pagador.email) throw new Error("Para gerar o Pix, cadastre um e-mail de avisos da empresa.");
    const expiraEm = new Date(Date.now() + PIX_VALIDADE_MIN * 60_000);
    const pg = await chamar<PagamentoMP>("POST", "/v1/payments", {
      transaction_amount: valorCentavos / 100,
      description: descricao,
      payment_method_id: "pix",
      external_reference: pagamentoId,
      notification_url: urlWebhook(),
      date_of_expiration: expiraEm.toISOString(),
      payer: pagadorMP(pagador),
    }, `pix-${pagamentoId}`);
    const dados = pg.point_of_interaction?.transaction_data;
    if (!dados?.qr_code) throw new Error("O Mercado Pago não devolveu o código Pix. Confira se a conta tem chave Pix cadastrada.");
    return { gatewayId: String(pg.id), copiaCola: dados.qr_code, qrCodeBase64: dados.qr_code_base64 ?? null, expiraEm };
  },

  async criarCheckoutCartao({ pagamentoId, valorCentavos, descricao, pagador, urlRetorno }) {
    const pref = await chamar<{ id: string; init_point: string; sandbox_init_point?: string }>("POST", "/checkout/preferences", {
      items: [{ id: pagamentoId, title: descricao, quantity: 1, unit_price: valorCentavos / 100, currency_id: "BRL" }],
      payer: { email: pagador.email ?? undefined, name: pagador.nome },
      external_reference: pagamentoId,
      notification_url: urlWebhook(),
      back_urls: { success: urlRetorno, pending: urlRetorno, failure: urlRetorno },
      auto_return: urlRetorno.startsWith("https://") ? "approved" : undefined,
      // Só cartão aqui; o Pix já aparece na nossa própria tela.
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "bank_transfer" }, { id: "atm" }], installments: 1 },
      statement_descriptor: "NOTAFISCALJA",
    }, `cartao-${pagamentoId}-${Date.now()}`);
    const teste = (await token()).startsWith("TEST-");
    return { url: teste && pref.sandbox_init_point ? pref.sandbox_init_point : pref.init_point };
  },

  async lerWebhook(req) {
    const url = new URL(req.url);
    const corpo = (await req.json().catch(() => null)) as { type?: string; data?: { id?: string | number } } | null;
    const tipo = corpo?.type ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
    const dataId = url.searchParams.get("data.id") ?? (corpo?.data?.id != null ? String(corpo.data.id) : null);
    if (tipo !== "payment" || !dataId) return null;

    const segredo = await lerSegredo("gateway_webhook_token");
    if (!segredo || !assinaturaValida(segredo, req.headers.get("x-signature"), req.headers.get("x-request-id"), dataId)) return null;

    // Fonte da verdade: a própria API do Mercado Pago.
    const pg = await chamar<PagamentoMP>("GET", `/v1/payments/${encodeURIComponent(dataId)}`);
    return {
      gatewayId: String(pg.id),
      pagamentoId: pg.external_reference ?? undefined,
      valorCentavos: Math.round(pg.transaction_amount * 100),
      metodo: traduzirMetodo(pg.payment_type_id),
      status: traduzirStatus(pg.status),
    };
  },
};
