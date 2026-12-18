import { z } from "zod";
import { RascunhoNotaSchema } from "@nfj/core";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Entrada = z.object({ notaId: z.string().uuid(), nome: z.string().min(1).max(80), diaRecorrencia: z.number().int().min(1).max(28).nullable().optional() });

/** "Salvar como modelo?" depois de emitir. */
export async function POST(req: Request) {
  try {
    await exigirUsuarioApi();
    const { notaId, nome, diaRecorrencia } = Entrada.parse(await req.json());
    const sb = await supabaseDoUsuario();
    const { data: nota } = await sb.from("notas").select("empresa_id, rascunho").eq("id", notaId).single();
    if (!nota) throw new ErroHttp(404, "Nota não encontrada.");
    const rascunho = { ...RascunhoNotaSchema.parse(nota.rascunho), competencia: null };
    const { data, error } = await sb.from("modelos").insert({ empresa_id: nota.empresa_id, nome, rascunho, dia_recorrencia: diaRecorrencia ?? null }).select("id").single();
    if (error) throw error;
    return Response.json(data);
  } catch (e) {
    return respostaErro(e);
  }
}
