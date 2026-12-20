import { cookies } from "next/headers";
import { supabaseDoUsuario } from "./supabase/servidor";

export interface EmpresaLinha {
  id: string;
  cnpj: string;
  razao_social: string;
  nome_fantasia: string | null;
  endereco: { municipio?: string; uf?: string; codigoMunicipio?: string } | null;
  codigo_municipio: string | null;
  regime: "mei" | "simples" | "presumido" | "real" | null;
  anexo_simples: "III" | "IV" | "V" | null;
  faturamento_12m_centavos: number | null;
  aliquota_iss: number | null;
  aliquota_sugerida: number | null;
  aliquota_status: string | null;
  codigo_servico_padrao: string | null;
  inscricao_municipal: string | null;
  email_avisos: string | null;
  telefone: string | null;
  serie_dps: string;
  proximo_numero_dps: number;
  etapas_concluidas: string[];
  etapas_puladas: string[];
  /** Autônomo cadastrado só com CPF: usa extrato e balanço, não emite nota. */
  sem_cnpj: boolean;
}

/** Empresa em uso. Quem tem mais de um CNPJ troca pela aba Conta (cookie nfj_empresa). */
export async function empresaAtual(): Promise<{ atual: EmpresaLinha | null; todas: EmpresaLinha[] }> {
  const sb = await supabaseDoUsuario();
  const { data } = await sb.from("empresas").select("*").order("criado_em");
  const todas = (data ?? []) as EmpresaLinha[];
  const escolhida = (await cookies()).get("nfj_empresa")?.value;
  return { atual: todas.find((e) => e.id === escolhida) ?? todas[0] ?? null, todas };
}
