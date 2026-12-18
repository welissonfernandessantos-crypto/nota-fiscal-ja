import { lerConfiguracao } from "@/lib/configuracao";
import { confirmarPagamento } from "@/lib/emissao";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

/** Só existe para testes: marca um Pix simulado como pago. Bloqueado em produção. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const perfil = await exigirUsuarioApi();
    const config = await lerConfiguracao();
    if (config.gateway_pagamento !== "simulado" || config.ambiente_emissao !== "homologacao") throw new ErroHttp(403, "Pagamento simulado desativado.");
    const { id } = await params;
    const { data: pg } = await supabaseServico().from("pagamentos").select("usuario_id").eq("id", id).single();
    if (!pg || (pg.usuario_id !== perfil.id && perfil.papel !== "admin")) throw new ErroHttp(404, "Pagamento não encontrado.");
    return Response.json({ resultado: await confirmarPagamento(id) });
  } catch (e) {
    return respostaErro(e);
  }
}
