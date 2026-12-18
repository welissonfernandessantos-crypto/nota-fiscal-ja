import { decimalFiscal, somenteDigitos } from "@nfj/core";

/**
 * Montagem do XML da DPS (Declaração de Prestação de Serviço) do Sistema Nacional NFS-e.
 * Leiaute de referência: DPS versão 1.00/1.01 (namespace http://www.sped.fazenda.gov.br/nfse).
 * O leiaute muda por notas técnicas (incluindo IBS/CBS da reforma tributária); por isso a versão
 * é parâmetro e todo XML deve ser validado contra os XSD oficiais antes de ir para produção.
 */
export const NS_NFSE = "http://www.sped.fazenda.gov.br/nfse";

export type Ambiente = "producao" | "homologacao";

export interface DadosDps {
  ambiente: Ambiente;
  versaoLeiaute: string; // ex.: "1.01"
  versaoAplicativo: string; // ex.: "NFJ-0.1.0"
  emitidaEm: Date;
  serie: string; // até 5 dígitos
  numero: number; // até 15 dígitos
  competencia: string; // AAAA-MM-DD
  codigoMunicipioEmissor: string; // IBGE 7
  prestador: {
    cnpj: string;
    inscricaoMunicipal?: string | null;
    /** opSimpNac: 1 = não optante, 2 = MEI, 3 = ME/EPP do Simples */
    opcaoSimples: 1 | 2 | 3;
    /** regEspTrib: 0 = nenhum */
    regimeEspecial: number;
    /** regApTribSN (1 = apuração pelo Simples). Só para opcaoSimples = 3. */
    regimeApuracaoSimples?: 1 | 2 | 3;
  };
  tomador: {
    documento: string;
    nome: string;
    email?: string | null;
    endereco?: { codigoMunicipio: string; cep: string; logradouro: string; numero: string; complemento?: string | null; bairro: string } | null;
  };
  servico: {
    codigoMunicipioPrestacao: string;
    codigoTributacaoNacional: string; // cTribNac, 6 dígitos
    descricao: string;
  };
  valores: {
    valorServicoCentavos: number;
    /** tribISSQN: 1 = operação tributável */
    tributacaoIss: 1 | 2 | 3 | 4;
    /** tpRetISSQN: 1 = não retido, 2 = retido pelo tomador */
    retencaoIss: 1 | 2;
    aliquotaIss?: number | null; // percentual; informado quando o município exige
    /** Percentuais aproximados de tributos (Lei 12.741). */
    percentuaisTributos?: { federal: number; estadual: number; municipal: number } | null;
  };
}

export function idDps(d: Pick<DadosDps, "codigoMunicipioEmissor" | "prestador" | "serie" | "numero">): string {
  const cnpj = somenteDigitos(d.prestador.cnpj).padStart(14, "0");
  const tipoInscricao = "2"; // 1 = CPF, 2 = CNPJ
  return `DPS${d.codigoMunicipioEmissor}${tipoInscricao}${cnpj}${d.serie.padStart(5, "0")}${String(d.numero).padStart(15, "0")}`;
}

function esc(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function tag(nome: string, valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "";
  return `<${nome}>${esc(String(valor))}</${nome}>`;
}

/** Data/hora no formato AAAA-MM-DDThh:mm:ss-03:00 (horário de Brasília). */
export function dataHoraBrasilia(d: Date): string {
  const local = new Date(d.getTime() - 3 * 3600_000);
  return local.toISOString().slice(0, 19) + "-03:00";
}

export function montarDps(d: DadosDps): string {
  const docToma = somenteDigitos(d.tomador.documento);
  const tomadorDoc = docToma.length === 14 ? tag("CNPJ", docToma) : tag("CPF", docToma);
  const endToma = d.tomador.endereco
    ? `<end><endNac>${tag("cMun", d.tomador.endereco.codigoMunicipio)}${tag("CEP", somenteDigitos(d.tomador.endereco.cep))}</endNac>` +
      `${tag("xLgr", d.tomador.endereco.logradouro)}${tag("nro", d.tomador.endereco.numero)}${tag("xCpl", d.tomador.endereco.complemento)}${tag("xBairro", d.tomador.endereco.bairro)}</end>`
    : "";
  const p = d.prestador;
  const regTrib =
    `<regTrib>${tag("opSimpNac", p.opcaoSimples)}` +
    (p.opcaoSimples === 3 ? tag("regApTribSN", p.regimeApuracaoSimples ?? 1) : "") +
    `${tag("regEspTrib", p.regimeEspecial)}</regTrib>`;
  const v = d.valores;
  const totTrib = v.percentuaisTributos
    ? `<totTrib><pTotTrib>${tag("pTotTribFed", v.percentuaisTributos.federal.toFixed(2))}${tag("pTotTribEst", v.percentuaisTributos.estadual.toFixed(2))}${tag("pTotTribMun", v.percentuaisTributos.municipal.toFixed(2))}</pTotTrib></totTrib>`
    : `<totTrib><indTotTrib>0</indTotTrib></totTrib>`;

  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<DPS xmlns="${NS_NFSE}" versao="${esc(d.versaoLeiaute)}">` +
    `<infDPS Id="${idDps(d)}">` +
    tag("tpAmb", d.ambiente === "producao" ? 1 : 2) +
    tag("dhEmi", dataHoraBrasilia(d.emitidaEm)) +
    tag("verAplic", d.versaoAplicativo) +
    tag("serie", String(Number(d.serie))) +
    tag("nDPS", String(d.numero)) +
    tag("dCompet", d.competencia) +
    tag("tpEmit", 1) +
    tag("cLocEmi", d.codigoMunicipioEmissor) +
    `<prest>${tag("CNPJ", somenteDigitos(p.cnpj))}${tag("IM", p.inscricaoMunicipal)}${regTrib}</prest>` +
    `<toma>${tomadorDoc}${tag("xNome", d.tomador.nome)}${endToma}${tag("email", d.tomador.email)}</toma>` +
    `<serv><locPrest>${tag("cLocPrestacao", d.servico.codigoMunicipioPrestacao)}</locPrest>` +
    `<cServ>${tag("cTribNac", d.servico.codigoTributacaoNacional)}${tag("xDescServ", d.servico.descricao)}</cServ></serv>` +
    `<valores><vServPrest>${tag("vServ", decimalFiscal(v.valorServicoCentavos))}</vServPrest>` +
    `<trib><tribMun>${tag("tribISSQN", v.tributacaoIss)}${tag("tpRetISSQN", v.retencaoIss)}` +
    (v.aliquotaIss != null ? tag("pAliq", v.aliquotaIss.toFixed(2)) : "") +
    `</tribMun>${totTrib}</trib></valores>` +
    `</infDPS></DPS>`
  );
}
