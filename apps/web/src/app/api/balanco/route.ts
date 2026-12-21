import { empresaAtual } from "@/lib/empresas";
import { carregarBalanco } from "@/lib/financeiro";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";

/** Balanço/fluxo de caixa dos últimos ?meses=1|3|6|12 (padrão 6). Usado pelo app. */
export async function GET(req: Request) {
  try {
    await exigirUsuarioApi();
    const { atual } = await empresaAtual();
    if (!atual) throw new ErroHttp(404, "Cadastre sua empresa primeiro.");
    const pedido = Number(new URL(req.url).searchParams.get("meses"));
    const meses = [1, 3, 6, 12].includes(pedido) ? pedido : 6;
    return Response.json({ periodo: meses, ...(await carregarBalanco(atual.id, meses)) });
  } catch (e) {
    return respostaErro(e);
  }
}
