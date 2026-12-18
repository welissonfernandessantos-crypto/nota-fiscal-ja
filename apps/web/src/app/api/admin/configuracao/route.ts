import { z } from "zod";
import { ConfiguracaoPrecosSchema } from "@nfj/core";
import { lerConfiguracao, registrarAuditoria } from "@/lib/configuracao";
import { gravarSegredo } from "@/lib/segredos";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

const Entrada = z.object({
  nome_produto: z.string().min(1).optional(),
  empresa_razao_social: z.string().optional(),
  empresa_cnpj: z.string().optional(),
  empresa_endereco: z.record(z.string(), z.unknown()).optional(),
  suporte_email: z.string().trim().pipe(z.email("use o formato nome@empresa.com.br")).optional(),
  suporte_whatsapp: z.string().optional(),
  logotipo_url: z.string().trim().pipe(z.url("use um endereço completo, começando com https://")).optional(),
  chave_pix_recebimento: z.string().optional(),
  conta_bancaria: z.record(z.string(), z.unknown()).optional(),
  gateway_pagamento: z.enum(["simulado", "asaas", "mercadopago", "pagarme"]).optional(),
  ambiente_emissao: z.enum(["homologacao", "producao"]).optional(),
  ia_modelo: z.enum(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]).optional(),
  ia_limite_mensal_usd: z.number().min(0).optional(),
  precos: ConfiguracaoPrecosSchema.optional(),
  textos_convite: z.object({ email: z.string().optional(), whatsapp: z.string().optional() }).optional(),
  links_lojas: z.object({ android: z.string().optional(), ios: z.string().optional() }).optional(),
  termos_uso: z.string().optional(),
  politica_privacidade: z.string().optional(),
  primeiro_acesso_concluido: z.boolean().optional(),
  segredos: z.object({
    anthropic_api_key: z.string().min(10).optional(),
    gateway_api_key: z.string().min(5).optional(),
    gateway_webhook_token: z.string().min(5).optional(),
    email_api_key: z.string().min(5).optional(),
  }).optional(),
});

export async function GET() {
  try {
    await exigirUsuarioApi("admin");
    const cfg = await lerConfiguracao();
    const { data: segredos } = await supabaseServico().from("segredos_plataforma").select("nome, atualizado_em");
    return Response.json({ ...cfg, segredosCadastrados: segredos ?? [] });
  } catch (e) {
    return respostaErro(e);
  }
}

export async function PUT(req: Request) {
  try {
    const admin = await exigirUsuarioApi("admin");
    const { segredos, ...campos } = Entrada.parse(await req.json());
    const db = supabaseServico();
    if (campos.precos) {
      const anterior = (await lerConfiguracao()).precos;
      await db.from("historico_precos").insert({ alterado_por: admin.id, anterior, novo: campos.precos });
    }
    if (Object.keys(campos).length) {
      const { error } = await db.from("configuracao_plataforma").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", 1);
      if (error) throw error;
    }
    for (const [nome, valor] of Object.entries(segredos ?? {})) {
      if (valor) await gravarSegredo(nome as "anthropic_api_key", valor, admin.id);
    }
    await registrarAuditoria(admin.id, "configuracao_alterada", "plataforma", { campos: Object.keys(campos), segredos: Object.keys(segredos ?? {}) });
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
