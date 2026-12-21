import { decidirCobranca, etapasFaltandoParaEmitir, notaCompleta, RascunhoNotaSchema, type Cobranca, type EmpresaCadastro, type Plano } from "@nfj/core";
import { assinador, type ResultadoEmissao } from "./assinador";
import { ativarAssinatura } from "./assinaturas";
import { lerConfiguracao } from "./configuracao";
import { modoDemo } from "./demo";
import { gatewayAtual } from "./pagamentos";
import { ErroHttp, type Perfil } from "./sessao";
import { supabaseServico } from "./supabase/servidor";

export type RespostaEmitir =
  | { etapa: "emitida"; resultado: ResultadoEmissao }
  | { etapa: "pagamento"; pagamento: { id: string; valorCentavos: number; copiaCola: string; qrCodeBase64: string | null; expiraEm: string } }
  | { etapa: "cadastro_incompleto"; faltam: string[] };

export function empresaParaCadastro(e: Record<string, unknown>): EmpresaCadastro {
  return {
    cnpj: e.cnpj as string,
    razaoSocial: e.razao_social as string,
    endereco: e.codigo_municipio ? ({ codigoMunicipio: e.codigo_municipio } as EmpresaCadastro["endereco"]) : null,
    regime: (e.regime as EmpresaCadastro["regime"]) ?? null,
    aliquotaIss: e.aliquota_iss == null ? null : Number(e.aliquota_iss),
    certificadoValidoAte: (e.certificado_valido_ate as string) ?? null,
    etapasConcluidas: (e.etapas_concluidas as EmpresaCadastro["etapasConcluidas"]) ?? [],
    etapasPuladas: (e.etapas_puladas as EmpresaCadastro["etapasPuladas"]) ?? [],
  };
}

async function assinaturaAtiva(usuarioId: string): Promise<{ plano: Plano; notasUsadasNoCiclo: number } | null> {
  const { data } = await supabaseServico()
    .from("assinaturas").select("plano_snapshot, notas_usadas_ciclo")
    .eq("usuario_id", usuarioId).in("status", ["ativa", "tolerancia"]).order("criada_em", { ascending: false }).limit(1).maybeSingle();
  return data ? { plano: data.plano_snapshot as Plano, notasUsadasNoCiclo: data.notas_usadas_ciclo } : null;
}

/**
 * O cliente tocou em Emitir. Decide a cobrança; se for grátis (boas-vindas, plano, indicação),
 * emite na hora. Se tiver custo, gera o Pix e a nota fica aguardando o pagamento.
 * Nota rejeitada que volta corrigida reaproveita a cobrança original (não paga de novo).
 */
export async function solicitarEmissao(perfil: Perfil, notaId: string): Promise<RespostaEmitir> {
  const db = supabaseServico();
  const { data: nota } = await db.from("notas").select("*, empresas(*)").eq("id", notaId).single();
  if (!nota || nota.empresas.dono_id !== perfil.id) throw new ErroHttp(404, "Nota não encontrada.");
  if (nota.empresas.sem_cnpj) throw new ErroHttp(403, "Para emitir nota fiscal é preciso ter CNPJ.");
  if (!["rascunho", "rejeitada", "aguardando_pagamento"].includes(nota.status)) throw new ErroHttp(409, "Esta nota já foi enviada.");

  const rascunho = RascunhoNotaSchema.parse(nota.rascunho);
  if (!notaCompleta(rascunho)) throw new ErroHttp(422, "Ainda faltam dados na nota.");
  const { data: cert } = await db.from("certificados_publicos").select("valido_ate").eq("empresa_id", nota.empresa_id).maybeSingle();
  const faltam = etapasFaltandoParaEmitir(empresaParaCadastro({ ...nota.empresas, certificado_valido_ate: cert?.valido_ate }))
    .filter((f) => !(modoDemo() && f === "certificado")); // demonstração não precisa de certificado
  if (faltam.length) return { etapa: "cadastro_incompleto", faltam };

  // Reemissão após rejeição: já pago.
  if (nota.status === "rejeitada" && nota.cobranca) return { etapa: "emitida", resultado: await enviar(notaId) };

  if (nota.status === "aguardando_pagamento" && nota.pagamento_id) {
    const { data: pg } = await db.from("pagamentos").select("*").eq("id", nota.pagamento_id).single();
    if (pg?.status === "pendente" && new Date(pg.expira_em) > new Date()) {
      return { etapa: "pagamento", pagamento: { id: pg.id, valorCentavos: pg.valor_centavos, copiaCola: pg.pix_copia_cola, qrCodeBase64: pg.pix_qrcode_base64, expiraEm: pg.expira_em } };
    }
  }

  const config = await lerConfiguracao();
  const { data: p } = await db.from("perfis").select("notas_gratis_restantes, creditos_indicacao").eq("id", perfil.id).single();
  const cobranca: Cobranca = decidirCobranca(config.precos, {
    notasGratisRestantes: p?.notas_gratis_restantes ?? 0,
    creditosIndicacao: p?.creditos_indicacao ?? 0,
    assinatura: await assinaturaAtiva(perfil.id),
  }, rascunho.valorCentavos!);

  const atualizacaoNota = {
    valor_centavos: rascunho.valorCentavos,
    competencia: rascunho.competencia,
    iss_retido: rascunho.issRetido,
    aliquota_iss: nota.empresas.aliquota_iss,
    valor_iss_centavos: Math.round((rascunho.valorCentavos! * Number(nota.empresas.aliquota_iss ?? 0)) / 100),
  };

  if (cobranca.valorCentavos === 0) {
    const { data: ok } = await db.rpc("consumir_cobranca", { p_usuario: perfil.id, p_tipo: cobranca.tipo });
    if (!ok) throw new ErroHttp(409, "Seu saldo mudou. Toque em Emitir de novo.");
    await db.from("notas").update({ ...atualizacaoNota, cobranca, status: "na_fila" }).eq("id", notaId);
    return { etapa: "emitida", resultado: await enviar(notaId) };
  }

  const gateway = gatewayAtual(config);
  const { data: pagamento, error } = await db.from("pagamentos").insert({
    usuario_id: perfil.id, nota_id: notaId, descricao: `Emissão de nota fiscal (${cobranca.tipo === "avulsa" ? "avulsa" : "excedente do plano"})`,
    valor_centavos: cobranca.valorCentavos, metodo: "pix", gateway: gateway.nome,
  }).select("id").single();
  if (error || !pagamento) throw error ?? new Error("Falha ao criar pagamento");
  const pix = await gateway.criarPix({
    pagamentoId: pagamento.id, valorCentavos: cobranca.valorCentavos, descricao: "Nota Fiscal Já",
    pagador: { nome: nota.empresas.razao_social, email: nota.empresas.email_avisos, documento: nota.empresas.cnpj },
  });
  await db.from("pagamentos").update({ gateway_id: pix.gatewayId, pix_copia_cola: pix.copiaCola, pix_qrcode_base64: pix.qrCodeBase64, expira_em: pix.expiraEm.toISOString() }).eq("id", pagamento.id);
  await db.from("notas").update({ ...atualizacaoNota, cobranca, status: "aguardando_pagamento", pagamento_id: pagamento.id }).eq("id", notaId);
  return { etapa: "pagamento", pagamento: { id: pagamento.id, valorCentavos: cobranca.valorCentavos, copiaCola: pix.copiaCola, qrCodeBase64: pix.qrCodeBase64, expiraEm: pix.expiraEm.toISOString() } };
}

/** Pagamento confirmado pelo gateway (webhook) ou pelo simulador: libera e emite a nota, ou ativa o plano. */
export async function confirmarPagamento(pagamentoId: string): Promise<ResultadoEmissao | null> {
  const db = supabaseServico();
  const { data: pg } = await db.from("pagamentos").update({ status: "pago", pago_em: new Date().toISOString() })
    .eq("id", pagamentoId).eq("status", "pendente").select("*").maybeSingle();
  if (!pg) return null; // já processado (webhooks podem chegar repetidos)
  if (pg.nota_id) {
    const { data: nota } = await db.from("notas").select("cobranca").eq("id", pg.nota_id).single();
    const tipo = (nota?.cobranca as Cobranca | null)?.tipo;
    if (tipo === "excedente_plano") await db.rpc("consumir_cobranca", { p_usuario: pg.usuario_id, p_tipo: tipo });
    await db.from("notas").update({ status: "na_fila" }).eq("id", pg.nota_id);
    await db.rpc("recompensar_indicacao", { p_convidado: pg.usuario_id });
    return enviar(pg.nota_id);
  }
  if (pg.assinatura_id) await ativarAssinatura(pg.assinatura_id);
  return null;
}

async function enviar(notaId: string): Promise<ResultadoEmissao> {
  const db = supabaseServico();
  if (modoDemo()) return emitirSimulada(notaId);
  await db.from("notas").update({ status: "na_fila" }).eq("id", notaId);
  try {
    const { json } = await assinador.emitir(notaId);
    return json;
  } catch (e) {
    return { status: "na_fila", motivo: (e as Error).message };
  }
}

/** Modo demonstração: autoriza a nota sem falar com o governo. A chave começa com "DEMO" e o XML diz que não tem valor fiscal. */
async function emitirSimulada(notaId: string): Promise<ResultadoEmissao> {
  const db = supabaseServico();
  const { data: nota } = await db.from("notas").select("rascunho, empresa_id, numero_dps").eq("id", notaId).single();
  let numero = nota?.numero_dps as number | null;
  if (!numero) {
    const { data: r } = await db.rpc("reservar_numero_dps", { p_empresa: nota!.empresa_id }).single<{ serie: string; numero: number }>();
    numero = Number(r?.numero ?? 1);
  }
  const chave = `DEMO${Date.now()}${String(numero).padStart(9, "0")}`.slice(0, 50);
  const r = RascunhoNotaSchema.parse(nota!.rascunho);
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><NFSeDemonstracao aviso="SEM VALOR FISCAL - modo demonstracao"><chave>${chave}</chave><numero>${numero}</numero>` +
    `<tomador documento="${r.tomador?.documento ?? ""}">${esc(r.tomador?.nome ?? "")}</tomador><servico codigo="${r.codigoServico}">${esc(r.descricao ?? "")}</servico>` +
    `<competencia>${r.competencia}</competencia><valor>${((r.valorCentavos ?? 0) / 100).toFixed(2)}</valor></NFSeDemonstracao>`;
  await db.from("notas").update({ status: "autorizada", chave_acesso: chave, numero_dps: numero, xml_nfse: xml, emitida_em: new Date().toISOString() }).eq("id", notaId);
  if (r.tomador?.documento) {
    await db.from("contatos").upsert({ empresa_id: nota!.empresa_id, documento: r.tomador.documento, nome: r.tomador.nome }, { onConflict: "empresa_id,documento" });
  }
  return { status: "autorizada", chaveAcesso: chave };
}
