import { z } from "zod";
import { ETAPAS_CADASTRO } from "@nfj/core";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Etapa = z.enum(ETAPAS_CADASTRO);
const Entrada = z.object({
  regime: z.enum(["mei", "simples", "presumido", "real"]).optional(),
  anexo_simples: z.enum(["III", "IV", "V"]).optional(),
  faturamento_12m_centavos: z.number().int().nonnegative().optional(),
  aliquota_iss: z.number().min(0).max(5).optional(),
  aliquota_status: z.enum(["confirmada", "conferida_contador"]).optional(),
  codigo_servico_padrao: z.string().regex(/^\d{6}$/).optional(),
  inscricao_municipal: z.string().max(30).optional(),
  email_avisos: z.string().email().optional(),
  emails_copia: z.array(z.string().email()).max(5).optional(),
  telefone: z.string().max(20).optional(),
  serie_dps: z.string().regex(/^\d{1,5}$/).optional(),
  proximo_numero_dps: z.number().int().positive().optional(),
  concluir: Etapa.optional(),
  pular: Etapa.optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { concluir, pular, ...campos } = Entrada.parse(await req.json());
    const sb = await supabaseDoUsuario();
    const { data: atual } = await sb.from("empresas").select("etapas_concluidas, etapas_puladas").eq("id", id).single();
    if (!atual) throw new ErroHttp(404, "Empresa não encontrada.");
    const concluidas = new Set<string>(atual.etapas_concluidas);
    const puladas = new Set<string>(atual.etapas_puladas);
    if (concluir) { concluidas.add(concluir); puladas.delete(concluir); }
    if (pular && !concluidas.has(pular)) puladas.add(pular);
    const { data, error } = await sb.from("empresas").update({
      ...campos,
      etapas_concluidas: [...concluidas],
      etapas_puladas: [...puladas],
      cadastro_atualizado_em: new Date().toISOString(),
    }).eq("id", id).select("*").single();
    if (error) throw error;
    return Response.json(data);
  } catch (e) {
    return respostaErro(e);
  }
}
