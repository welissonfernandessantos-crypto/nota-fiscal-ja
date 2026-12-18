import { anexoPorFatorR, calcularSimples, type AnexoServico } from "@nfj/core";
import { assinador } from "@/lib/assinador";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario, supabaseServico } from "@/lib/supabase/servidor";

/**
 * Sugestão de alíquota de ISS. O sistema sugere, o cliente confirma.
 * Simples: calcula pela faixa do faturamento. Outros regimes: consulta os parâmetros
 * do município no Sistema Nacional (precisa do certificado).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const url = new URL(req.url);
    const { data: e } = await (await supabaseDoUsuario()).from("empresas").select("*").eq("id", id).single();
    if (!e) throw new ErroHttp(404, "Empresa não encontrada.");

    if (e.regime === "mei") {
      return Response.json({ aliquota: null, explicacao: "Como MEI, você paga o ISS no valor fixo do DAS mensal. A nota sai sem destaque de ISS." });
    }
    if (e.regime === "simples") {
      const fat = Number(url.searchParams.get("faturamento12m") ?? e.faturamento_12m_centavos ?? 0);
      const folha = Number(url.searchParams.get("folha12m") ?? 0);
      const anexo = anexoPorFatorR((url.searchParams.get("anexo") ?? e.anexo_simples ?? "III") as AnexoServico, folha, fat);
      const r = calcularSimples(anexo, fat);
      await supabaseServico().from("empresas").update({ aliquota_sugerida: r.aliquotaIss, anexo_simples: anexo, faturamento_12m_centavos: fat, aliquota_status: e.aliquota_status ?? "sugerida" }).eq("id", id);
      return Response.json({
        aliquota: r.aliquotaIss,
        simples: r,
        explicacao: r.aliquotaIss == null
          ? "Na última faixa do Simples, o ISS é pago fora do DAS. Confirme a alíquota do seu município com o contador."
          : `Pelo faturamento informado, sua empresa está na ${r.faixa}ª faixa do Anexo ${anexo} do Simples. A alíquota efetiva é ${r.aliquotaEfetiva.toFixed(2)}%, e a parte de ISS que vai na nota é ${r.aliquotaIss.toFixed(2)}%.`,
      });
    }
    if (!e.codigo_municipio || !e.codigo_servico_padrao) {
      return Response.json({ aliquota: null, explicacao: "Informe o serviço que você mais presta para eu consultar a alíquota do seu município." });
    }
    const r = await assinador.municipio(id, e.codigo_municipio, e.codigo_servico_padrao).catch(() => null);
    if (!r || r.status !== 200) {
      return Response.json({ aliquota: null, explicacao: "Envie o certificado digital para eu consultar a alíquota no Sistema Nacional, ou informe a alíquota que seu contador passou." });
    }
    const param = r.json.parametros as { aliquota?: number; Aliquota?: number } | null;
    const aliq = param?.aliquota ?? param?.Aliquota ?? null;
    return Response.json({ aliquota: aliq, municipioAderiu: r.json.convenio.aderiu, explicacao: aliq != null ? `O ISS do seu município para esse serviço é de ${aliq}%.` : "Não encontrei a alíquota desse serviço no Sistema Nacional. Confirme com seu contador." });
  } catch (e) {
    return respostaErro(e);
  }
}
