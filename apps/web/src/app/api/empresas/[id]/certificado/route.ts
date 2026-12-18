import { assinador } from "@/lib/assinador";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario, supabaseServico } from "@/lib/supabase/servidor";

/**
 * Recebe o .pfx e a senha e repassa direto ao serviço de assinatura, que valida,
 * cifra e guarda. O site não grava o arquivo em lugar nenhum.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { data: empresa } = await (await supabaseDoUsuario()).from("empresas").select("id, etapas_concluidas").eq("id", id).single();
    if (!empresa) throw new ErroHttp(404, "Empresa não encontrada.");
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    const senha = String(form.get("senha") ?? "");
    if (!(arquivo instanceof File)) throw new ErroHttp(400, "Envie o arquivo .pfx do certificado.");
    if (arquivo.size > 100_000) throw new ErroHttp(413, "Arquivo grande demais para um certificado A1.");
    const pfxBase64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
    const r = await assinador.enviarCertificado(id, pfxBase64, senha);
    if (r.status !== 200) throw new ErroHttp(r.status, r.json.erro ?? "Não foi possível salvar o certificado.");
    await supabaseServico().from("empresas").update({ etapas_concluidas: [...new Set([...empresa.etapas_concluidas, "certificado"])] }).eq("id", id);
    return Response.json(r.json);
  } catch (e) {
    return respostaErro(e);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { error } = await (await supabaseDoUsuario()).from("certificados").delete().eq("empresa_id", id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
