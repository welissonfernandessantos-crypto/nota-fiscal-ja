import { z } from "zod";

export const RegimeSchema = z.enum(["mei", "simples", "presumido", "real"]);
export type Regime = z.infer<typeof RegimeSchema>;

export const EnderecoSchema = z.object({
  cep: z.string(),
  logradouro: z.string(),
  numero: z.string(),
  complemento: z.string().optional(),
  bairro: z.string(),
  codigoMunicipio: z.string().length(7), // IBGE
  municipio: z.string(),
  uf: z.string().length(2),
});
export type Endereco = z.infer<typeof EnderecoSchema>;

/**
 * Etapas do cadastro guiado. Só "cnpj" é obrigatória para entrar; as outras podem ser feitas depois.
 * O certificado fica por último e é opcional no cadastro: só é pedido na hora de emitir uma nota real.
 * A forma de pagamento não é etapa do cadastro: a cobrança aparece só no fim da emissão, antes de emitir.
 */
export const ETAPAS_CADASTRO = ["cnpj", "regime_aliquotas", "email_avisos", "telefone", "dados_fiscais", "certificado"] as const;
export type EtapaCadastro = (typeof ETAPAS_CADASTRO)[number];

export interface EmpresaCadastro {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string | null;
  endereco?: Endereco | null;
  cnaePrincipal?: string | null;
  regime?: Regime | null;
  anexoSimples?: "III" | "IV" | "V" | null;
  faturamento12mCentavos?: number | null;
  aliquotaIss?: number | null;
  aliquotaStatus?: "sugerida" | "confirmada" | "conferida_contador" | "corrigida_admin" | null;
  inscricaoMunicipal?: string | null;
  emailAvisos?: string | null;
  telefone?: string | null;
  certificadoValidoAte?: string | null; // ISO
  serieDps?: string | null;
  proximoNumeroDps?: number | null;
  etapasConcluidas: EtapaCadastro[];
  etapasPuladas: EtapaCadastro[];
}

/** Etapas que valem para quem entrou só com CPF (não emite nota, então não precisa de impostos nem certificado). */
export const ETAPAS_CADASTRO_SEM_CNPJ: readonly EtapaCadastro[] = ["cnpj", "email_avisos", "telefone"];

export function progressoCadastro(e: Pick<EmpresaCadastro, "etapasConcluidas"> & { semCnpj?: boolean }): number {
  const etapas: readonly string[] = e.semCnpj ? ETAPAS_CADASTRO_SEM_CNPJ : ETAPAS_CADASTRO;
  const feitas = new Set(e.etapasConcluidas.filter((x) => etapas.includes(x))).size;
  return Math.round((feitas / etapas.length) * 100);
}

/** Etapas que faltam para conseguir emitir uma NFS-e (a IA pede só estas na hora de emitir). */
export function etapasFaltandoParaEmitir(e: EmpresaCadastro): EtapaCadastro[] {
  const faltam: EtapaCadastro[] = [];
  if (!e.regime || e.aliquotaIss == null) faltam.push("regime_aliquotas");
  if (!e.certificadoValidoAte || new Date(e.certificadoValidoAte) < new Date()) faltam.push("certificado");
  if (!e.endereco?.codigoMunicipio) faltam.push("cnpj");
  return faltam;
}

/** Dias até o certificado vencer e se é hora de avisar (30, 15 e 5 dias antes). */
export function avisoCertificado(validoAte: string, hoje = new Date()): { dias: number; avisar: boolean } {
  const dias = Math.ceil((new Date(validoAte).getTime() - hoje.getTime()) / 86_400_000);
  return { dias, avisar: [30, 15, 5].includes(dias) || dias <= 0 };
}
