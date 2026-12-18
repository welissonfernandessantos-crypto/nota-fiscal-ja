import type { SupabaseClient } from "@supabase/supabase-js";
import { RascunhoNotaSchema, somenteDigitos } from "@nfj/core";
import { ClienteSistemaNacional, abrirPfx, assinarXml, montarDps, type Ambiente, type DadosDps } from "@nfj/nfse";
import { decifrarCertificado, type Cofre } from "./cofre";

export const VERSAO_APLICATIVO = "NFJ-0.1.0";

export type ResultadoEmissaoNota =
  | { status: "autorizada"; chaveAcesso: string }
  | { status: "rejeitada"; erros: { codigo: string; descricao: string }[] }
  | { status: "na_fila"; motivo: string };

const OPCAO_SIMPLES: Record<string, 1 | 2 | 3> = { mei: 2, simples: 3, presumido: 1, real: 1 };

/** Assina e envia uma nota já paga ao Sistema Nacional, e grava o resultado. */
export async function emitirNota(db: SupabaseClient, cofre: Cofre, notaId: string): Promise<ResultadoEmissaoNota> {
  const { data: nota, error } = await db.from("notas").select("*, empresas(*)").eq("id", notaId).single();
  if (error || !nota) throw new Error("Nota não encontrada");
  if (!["na_fila", "processando"].includes(nota.status)) throw new Error(`Nota em status ${nota.status} não pode ser emitida`);
  const empresa = nota.empresas;
  const { data: config } = await db.from("configuracao_plataforma").select("ambiente_emissao, versao_leiaute_dps, urls_sistema_nacional").eq("id", 1).single();
  const { data: cert } = await db.from("certificados").select("*").eq("empresa_id", empresa.id).single();
  if (!cert) return rejeitar(db, notaId, [{ codigo: "NFJ-CERT", descricao: "A empresa ainda não enviou o certificado digital A1." }]);
  if (new Date(cert.valido_ate) < new Date()) return rejeitar(db, notaId, [{ codigo: "NFJ-CERT", descricao: "O certificado digital está vencido." }]);

  // Mantém o mesmo número em reenvios da mesma nota.
  let serie: string = nota.serie_dps;
  let numero: number = nota.numero_dps;
  if (!numero) {
    const { data: r, error: e } = await db.rpc("reservar_numero_dps", { p_empresa: empresa.id }).single<{ serie: string; numero: number }>();
    if (e || !r) throw new Error("Não foi possível reservar o número da DPS");
    serie = r.serie;
    numero = Number(r.numero);
  }
  await db.from("notas").update({ status: "processando", serie_dps: serie, numero_dps: numero, tentativas: (nota.tentativas ?? 0) + 1 }).eq("id", notaId);

  const rascunho = RascunhoNotaSchema.parse(nota.rascunho);
  const ambiente = config?.ambiente_emissao as Ambiente;
  const dados: DadosDps = {
    ambiente,
    versaoLeiaute: config?.versao_leiaute_dps ?? "1.01",
    versaoAplicativo: VERSAO_APLICATIVO,
    emitidaEm: new Date(),
    serie,
    numero,
    competencia: rascunho.competencia!,
    codigoMunicipioEmissor: empresa.codigo_municipio,
    prestador: {
      cnpj: empresa.cnpj,
      inscricaoMunicipal: empresa.inscricao_municipal,
      opcaoSimples: OPCAO_SIMPLES[empresa.regime] ?? 1,
      regimeEspecial: 0,
    },
    tomador: {
      documento: rascunho.tomador!.documento,
      nome: rascunho.tomador!.nome,
      email: rascunho.tomador!.email,
      endereco: rascunho.tomador?.codigoMunicipio && rascunho.tomador.cep && rascunho.tomador.logradouro
        ? { codigoMunicipio: rascunho.tomador.codigoMunicipio, cep: rascunho.tomador.cep, logradouro: rascunho.tomador.logradouro, numero: rascunho.tomador.numero ?? "S/N", bairro: rascunho.tomador.bairro ?? "" }
        : null,
    },
    servico: {
      codigoMunicipioPrestacao: rascunho.codigoMunicipioPrestacao ?? empresa.codigo_municipio,
      codigoTributacaoNacional: rascunho.codigoServico!,
      descricao: rascunho.descricao!,
    },
    valores: {
      valorServicoCentavos: rascunho.valorCentavos!,
      tributacaoIss: 1,
      retencaoIss: rascunho.issRetido ? 2 : 1,
      aliquotaIss: empresa.regime === "simples" ? Number(empresa.aliquota_iss) : null,
    },
  };

  const { pfx, senha } = await decifrarCertificado(cofre, { pfxCifrado: cert.pfx_cifrado, senhaCifrada: cert.senha_cifrada, chaveDadosEmbrulhada: cert.chave_dados_embrulhada });
  await db.from("usos_certificado").insert({ empresa_id: empresa.id, finalidade: "emitir_nfse", nota_id: notaId });
  const a1 = abrirPfx(pfx, senha);
  const assinado = assinarXml(montarDps(dados), "infDPS", a1);
  const cliente = new ClienteSistemaNacional({ pfx, senha, ambiente, urls: config?.urls_sistema_nacional ?? undefined });

  let resultado;
  try {
    resultado = await cliente.emitir(assinado);
  } catch (e) {
    // Sistema fora do ar: a nota volta para a fila e é reenviada depois, sem nova cobrança.
    await db.from("notas").update({ status: "na_fila" }).eq("id", notaId);
    return { status: "na_fila", motivo: (e as Error).message };
  }
  if (!resultado.ok) {
    if (resultado.status >= 500 || resultado.status === 0) {
      await db.from("notas").update({ status: "na_fila" }).eq("id", notaId);
      return { status: "na_fila", motivo: `Sistema Nacional respondeu ${resultado.status}` };
    }
    return rejeitar(db, notaId, resultado.erros);
  }

  await db.from("notas").update({
    status: "autorizada",
    chave_acesso: resultado.chaveAcesso,
    id_dps: resultado.idDps,
    xml_nfse: resultado.nfseXml,
    erros: resultado.alertas.length ? resultado.alertas : null,
    emitida_em: new Date().toISOString(),
  }).eq("id", notaId);

  await db.from("contatos").upsert(
    { empresa_id: empresa.id, documento: somenteDigitos(rascunho.tomador!.documento), nome: rascunho.tomador!.nome, email: rascunho.tomador!.email ?? null },
    { onConflict: "empresa_id,documento" },
  );
  return { status: "autorizada", chaveAcesso: resultado.chaveAcesso };
}

async function rejeitar(db: SupabaseClient, notaId: string, erros: { codigo: string; descricao: string }[]): Promise<ResultadoEmissaoNota> {
  await db.from("notas").update({ status: "rejeitada", erros }).eq("id", notaId);
  return { status: "rejeitada", erros };
}
