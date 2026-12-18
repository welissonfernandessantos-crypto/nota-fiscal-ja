import { consultarCnpj } from "@/lib/receita";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";

export async function GET(_req: Request, { params }: { params: Promise<{ cnpj: string }> }) {
  try {
    await exigirUsuarioApi();
    const { cnpj } = await params;
    const dados = await consultarCnpj(cnpj);
    if (!dados) return Response.json({ erro: "CNPJ inválido ou não encontrado." }, { status: 404 });
    return Response.json(dados);
  } catch (e) {
    return respostaErro(e);
  }
}
