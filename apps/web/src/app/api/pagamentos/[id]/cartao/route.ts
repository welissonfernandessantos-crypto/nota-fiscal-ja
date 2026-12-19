import { lerConfiguracao } from "@/lib/configuracao";
import { gatewayAtual, urlSite } from "@/lib/pagamentos";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

/** Gera a página de pagamento com cartão do gateway para um pagamento pendente e devolve o endereço. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const perfil = await exigirUsuarioApi();
    const { id } = await params;
    const db = supabaseServico();
    const { data: pg } = await db.from("pagamentos").select("id, usuario_id, status, valor_centavos, descricao, gateway").eq("id", id).maybeSingle();
    if (!pg || pg.usuario_id !== perfil.id) throw new ErroHttp(404, "Pagamento não encontrado.");
    if (pg.status !== "pendente") throw new ErroHttp(409, "Este pagamento não está mais aberto.");

    const config = await lerConfiguracao();
    const gateway = gatewayAtual(config);
    if (gateway.nome !== pg.gateway || !gateway.criarCheckoutCartao) throw new ErroHttp(400, "Pagamento com cartão indisponível no momento. Use o Pix.");

    const { data: empresa } = await db.from("empresas").select("razao_social, cnpj, email_avisos").eq("dono_id", perfil.id).order("criado_em").limit(1).maybeSingle();
    const base = urlSite() || new URL(req.url).origin;
    const { url } = await gateway.criarCheckoutCartao({
      pagamentoId: pg.id, valorCentavos: pg.valor_centavos, descricao: `${config.nome_produto} - ${pg.descricao}`,
      pagador: { nome: empresa?.razao_social ?? perfil.nome ?? "Cliente", email: empresa?.email_avisos ?? perfil.email_login, documento: empresa?.cnpj ?? null },
      urlRetorno: `${base}/pagamento/${pg.id}`,
    });
    return Response.json({ url });
  } catch (e) {
    return respostaErro(e);
  }
}
