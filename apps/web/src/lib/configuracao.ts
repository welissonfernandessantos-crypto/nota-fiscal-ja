import { ConfiguracaoPrecosSchema, type ConfiguracaoPrecos } from "@nfj/core";
import { supabaseServico } from "./supabase/servidor";

export interface ConfiguracaoPlataforma {
  primeiro_acesso_concluido: boolean;
  nome_produto: string;
  empresa_razao_social: string | null;
  empresa_cnpj: string | null;
  suporte_email: string | null;
  suporte_whatsapp: string | null;
  chave_pix_recebimento: string | null;
  gateway_pagamento: "simulado" | "asaas" | "mercadopago" | "pagarme";
  ambiente_emissao: "homologacao" | "producao";
  ia_modelo: string;
  ia_limite_mensal_usd: number;
  precos: ConfiguracaoPrecos;
  textos_convite: { email?: string; whatsapp?: string };
  links_lojas: { android?: string; ios?: string };
  termos_uso: string | null;
  politica_privacidade: string | null;
}

export async function lerConfiguracao(): Promise<ConfiguracaoPlataforma> {
  const { data, error } = await supabaseServico().from("configuracao_plataforma").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("Configuração da plataforma não encontrada. Rode as migrações do banco.");
  return { ...data, precos: ConfiguracaoPrecosSchema.parse(data.precos) } as ConfiguracaoPlataforma;
}

export async function registrarAuditoria(atorId: string, acao: string, alvo?: string, detalhes?: unknown) {
  await supabaseServico().from("auditoria").insert({ ator_id: atorId, acao, alvo, detalhes });
}
