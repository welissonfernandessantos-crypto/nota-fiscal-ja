import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { data } = await (await supabaseDoUsuario()).from("notas").select("xml_nfse, chave_acesso").eq("id", id).single();
    if (!data?.xml_nfse) throw new ErroHttp(404, "XML ainda não disponível.");
    return new Response(data.xml_nfse, {
      headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="NFSe-${data.chave_acesso}.xml"` },
    });
  } catch (e) {
    return respostaErro(e);
  }
}
