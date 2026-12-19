import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

/** Situação de um pagamento, consultada pela tela enquanto o cliente paga (Pix ou cartão). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const perfil = await exigirUsuarioApi();
    const { id } = await params;
    const db = supabaseServico();
    const { data: pg } = await db.from("pagamentos").select("id, usuario_id, status, valor_centavos, nota_id, assinatura_id, expira_em").eq("id", id).maybeSingle();
    if (!pg || (pg.usuario_id !== perfil.id && perfil.papel !== "admin")) throw new ErroHttp(404, "Pagamento não encontrado.");
    const { data: nota } = pg.nota_id
      ? await db.from("notas").select("id, status, chave_acesso").eq("id", pg.nota_id).maybeSingle()
      : { data: null };
    return Response.json({
      id: pg.id, status: pg.status, valorCentavos: pg.valor_centavos, expiraEm: pg.expira_em,
      nota: nota ? { id: nota.id, status: nota.status, chaveAcesso: nota.chave_acesso } : null,
      assinatura: Boolean(pg.assinatura_id),
    });
  } catch (e) {
    return respostaErro(e);
  }
}
