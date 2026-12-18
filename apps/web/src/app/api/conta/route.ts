import { registrarAuditoria } from "@/lib/configuracao";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

/** Exclusão de conta pelo app (exigência das lojas e da LGPD). Notas autorizadas ficam guardadas pelo prazo legal. */
export async function DELETE() {
  try {
    const perfil = await exigirUsuarioApi();
    await registrarAuditoria(perfil.id, "conta_excluida", perfil.id);
    const { error } = await supabaseServico().auth.admin.deleteUser(perfil.id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
