import type { Plano } from "@nfj/core";
import { lerConfiguracao } from "./configuracao";
import { gatewayAtual } from "./pagamentos";
import { ErroHttp, type Perfil } from "./sessao";
import { supabaseServico } from "./supabase/servidor";

export interface PagamentoPix {
  id: string;
  valorCentavos: number;
  copiaCola: string;
  qrCodeBase64: string | null;
  expiraEm: string;
}

const hojeISO = () => new Date().toISOString().slice(0, 10);

function maisUmMes(dataISO: string): string {
  const d = new Date(`${dataISO}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

/** Plano ativo no painel com esse id, ou null. */
export async function planoPorId(planoId: string): Promise<Plano | null> {
  const { precos } = await lerConfiguracao();
  return precos.planos.find((p) => p.id === planoId && p.ativo) ?? null;
}

/**
 * Começa a assinatura de um plano: cria a assinatura "pendente" e o Pix da primeira mensalidade.
 * Ela só passa a valer quando o pagamento é confirmado (ativarAssinatura).
 */
export async function iniciarAssinatura(perfil: Perfil, planoId: string): Promise<PagamentoPix> {
  const plano = await planoPorId(planoId);
  if (!plano) throw new ErroHttp(404, "Esse plano não está disponível.");
  const db = supabaseServico();

  const { data: vigente } = await db.from("assinaturas").select("id").eq("usuario_id", perfil.id).in("status", ["ativa", "tolerancia"]).limit(1).maybeSingle();
  if (vigente) throw new ErroHttp(409, "Você já tem um plano ativo. Para trocar de plano, fale com o suporte.");

  // Uma assinatura pendente antiga (Pix não pago) é descartada para não acumular.
  await db.from("assinaturas").update({ status: "cancelada" }).eq("usuario_id", perfil.id).eq("status", "pendente");

  const inicio = hojeISO();
  const { data: assinatura, error } = await db.from("assinaturas").insert({
    usuario_id: perfil.id, plano_id: plano.id, plano_snapshot: plano, status: "pendente",
    ciclo_inicio: inicio, ciclo_fim: maisUmMes(inicio),
  }).select("id").single();
  if (error || !assinatura) throw error ?? new Error("Falha ao criar assinatura");

  const config = await lerConfiguracao();
  const gateway = gatewayAtual(config);
  const { data: pagamento, error: e2 } = await db.from("pagamentos").insert({
    usuario_id: perfil.id, assinatura_id: assinatura.id, descricao: `Assinatura do plano ${plano.nome} (1º mês)`,
    valor_centavos: plano.precoMensalCentavos, metodo: "pix", gateway: gateway.nome,
  }).select("id").single();
  if (e2 || !pagamento) throw e2 ?? new Error("Falha ao criar pagamento");

  const { data: empresa } = await db.from("empresas").select("razao_social, cnpj, email_avisos").eq("dono_id", perfil.id).order("criado_em").limit(1).maybeSingle();
  const pix = await gateway.criarPix({
    pagamentoId: pagamento.id, valorCentavos: plano.precoMensalCentavos, descricao: `${config.nome_produto} - plano ${plano.nome}`,
    pagador: { nome: empresa?.razao_social ?? perfil.nome ?? "Cliente", email: empresa?.email_avisos ?? perfil.email_login, documento: empresa?.cnpj ?? null },
  });
  await db.from("pagamentos").update({ gateway_id: pix.gatewayId, pix_copia_cola: pix.copiaCola, pix_qrcode_base64: pix.qrCodeBase64, expira_em: pix.expiraEm.toISOString() }).eq("id", pagamento.id);
  return { id: pagamento.id, valorCentavos: plano.precoMensalCentavos, copiaCola: pix.copiaCola, qrCodeBase64: pix.qrCodeBase64, expiraEm: pix.expiraEm.toISOString() };
}

/** Pagamento da mensalidade confirmado: a assinatura passa a valer a partir de hoje. */
export async function ativarAssinatura(assinaturaId: string): Promise<void> {
  const inicio = hojeISO();
  await supabaseServico().from("assinaturas")
    .update({ status: "ativa", ciclo_inicio: inicio, ciclo_fim: maisUmMes(inicio), notas_usadas_ciclo: 0 })
    .eq("id", assinaturaId).eq("status", "pendente");
}
