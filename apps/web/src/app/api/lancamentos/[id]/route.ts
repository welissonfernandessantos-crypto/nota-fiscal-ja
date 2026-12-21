import { z } from "zod";
import { CATEGORIAS } from "@nfj/core";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Mudanca = z.object({ categoria: z.enum(CATEGORIAS as [string, ...string[]]) });

/** Troca a categoria de um lançamento. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { categoria } = Mudanca.parse(await req.json());
    const { error } = await (await supabaseDoUsuario()).from("lancamentos").update({ categoria }).eq("id", id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { error } = await (await supabaseDoUsuario()).from("lancamentos").delete().eq("id", id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
