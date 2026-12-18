import { solicitarEmissao } from "@/lib/emissao";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const perfil = await exigirUsuarioApi();
    const { id } = await params;
    return Response.json(await solicitarEmissao(perfil, id));
  } catch (e) {
    return respostaErro(e);
  }
}
