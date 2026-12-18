import { z } from "zod";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Entrada = z.object({ estrelas: z.number().int().min(1).max(5), texto: z.string().max(2000).optional() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const perfil = await exigirUsuarioApi();
    const { id } = await params;
    const { estrelas, texto } = Entrada.parse(await req.json());
    const { error } = await (await supabaseDoUsuario()).from("avaliacoes").insert({ nota_id: id, usuario_id: perfil.id, estrelas, texto: texto || null });
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
