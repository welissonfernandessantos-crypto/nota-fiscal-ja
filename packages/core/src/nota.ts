import { z } from "zod";
import { cnpjValido, cpfValido, somenteDigitos } from "./documentos";
import { servicoPorCodigo } from "./servicos";

/**
 * Rascunho de NFS-e montado durante a conversa. A IA só preenche estes campos;
 * quem decide se a nota está completa e calcula impostos são as regras abaixo.
 */
export const TomadorSchema = z.object({
  documento: z.string().describe("CPF ou CNPJ do tomador, só números"),
  nome: z.string(),
  email: z.string().nullable().optional(),
  codigoMunicipio: z.string().nullable().optional(),
  cep: z.string().nullable().optional(),
  logradouro: z.string().nullable().optional(),
  numero: z.string().nullable().optional(),
  bairro: z.string().nullable().optional(),
});
export type Tomador = z.infer<typeof TomadorSchema>;

export const RascunhoNotaSchema = z.object({
  tomador: TomadorSchema.nullable(),
  valorCentavos: z.number().int().nullable(),
  descricao: z.string().nullable(),
  /** Código de tributação nacional (cTribNac, 6 dígitos, item da LC 116 + subitem + desdobro). */
  codigoServico: z.string().nullable(),
  competencia: z.string().nullable().describe("AAAA-MM-DD"),
  issRetido: z.boolean().nullable(),
  codigoMunicipioPrestacao: z.string().nullable(),
});
export type RascunhoNota = z.infer<typeof RascunhoNotaSchema>;

export const RASCUNHO_VAZIO: RascunhoNota = {
  tomador: null,
  valorCentavos: null,
  descricao: null,
  codigoServico: null,
  competencia: null,
  issRetido: null,
  codigoMunicipioPrestacao: null,
};

export interface CampoFaltante {
  campo: keyof RascunhoNota | "tomador.documento" | "tomador.nome";
  pergunta: string;
  respostasRapidas?: string[];
}

/** Lista, em ordem, o que ainda falta para a nota. A IA usa esta lista para saber o que perguntar. */
export function camposFaltantes(r: RascunhoNota): CampoFaltante[] {
  const f: CampoFaltante[] = [];
  if (!r.tomador) f.push({ campo: "tomador", pergunta: "Para quem é a nota? Pode dizer o nome ou o CPF/CNPJ do cliente." });
  else {
    const doc = somenteDigitos(r.tomador.documento);
    if (!(cnpjValido(doc) || cpfValido(doc))) f.push({ campo: "tomador.documento", pergunta: `Qual o CPF ou CNPJ de ${r.tomador.nome || "seu cliente"}?` });
    if (!r.tomador.nome) f.push({ campo: "tomador.nome", pergunta: "Qual o nome ou razão social do cliente?" });
  }
  if (!r.valorCentavos || r.valorCentavos <= 0) f.push({ campo: "valorCentavos", pergunta: "Qual o valor do serviço?" });
  if (!r.descricao?.trim()) f.push({ campo: "descricao", pergunta: "Como você descreveria o serviço prestado?" });
  if (!r.codigoServico || !servicoPorCodigo(r.codigoServico)) f.push({ campo: "codigoServico", pergunta: "Qual tipo de serviço foi prestado? Vou sugerir o código certo." });
  if (!r.competencia || !/^\d{4}-\d{2}-\d{2}$/.test(r.competencia)) f.push({ campo: "competencia", pergunta: "O serviço é de qual mês?", respostasRapidas: ["Este mês", "Mês passado"] });
  if (r.issRetido === null) f.push({ campo: "issRetido", pergunta: "O cliente vai reter o ISS?", respostasRapidas: ["Não", "Sim", "Não sei"] });
  return f;
}

export function notaCompleta(r: RascunhoNota): boolean {
  return camposFaltantes(r).length === 0;
}

export interface CalculoNota {
  valorServicoCentavos: number;
  aliquotaIss: number;
  valorIssCentavos: number;
  issRetidoCentavos: number;
  valorLiquidoCentavos: number;
}

/** Impostos calculados por regra fixa, nunca pela IA. */
export function calcularNota(valorCentavos: number, aliquotaIss: number, issRetido: boolean): CalculoNota {
  const valorIss = Math.round((valorCentavos * aliquotaIss) / 100);
  const retido = issRetido ? valorIss : 0;
  return {
    valorServicoCentavos: valorCentavos,
    aliquotaIss,
    valorIssCentavos: valorIss,
    issRetidoCentavos: retido,
    valorLiquidoCentavos: valorCentavos - retido,
  };
}

/** Aplica atualizações parciais vindas da IA, descartando o que for inválido. */
export function mesclarRascunho(atual: RascunhoNota, parcial: Partial<RascunhoNota>): RascunhoNota {
  const out: RascunhoNota = { ...atual };
  for (const [k, v] of Object.entries(parcial) as [keyof RascunhoNota, unknown][]) {
    if (v === undefined || v === null) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  if (out.tomador) out.tomador = { ...out.tomador, documento: somenteDigitos(out.tomador.documento) };
  if (out.codigoServico) out.codigoServico = somenteDigitos(out.codigoServico);
  return out;
}
