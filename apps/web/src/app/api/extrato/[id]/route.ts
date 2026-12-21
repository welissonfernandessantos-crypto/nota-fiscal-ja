import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

/** Desfaz uma importação: apaga o arquivo importado e todas as movimentações que vieram dele. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { error } = await (await supabaseDoUsuario()).from("importacoes_extrato").delete().eq("id", id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
