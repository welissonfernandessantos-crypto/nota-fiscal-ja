import { categorizar, ErroExtrato, lerExtrato } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { decodificarArquivo, listarLancamentos, mesValido } from "@/lib/financeiro";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

/** Lançamentos do mês (?mes=AAAA-MM) e últimas importações. Usado pelo app. */
export async function GET(req: Request) {
  try {
    await exigirUsuarioApi();
    const { atual } = await empresaAtual();
    if (!atual) throw new ErroHttp(404, "Cadastre sua empresa primeiro.");
    const mes = mesValido(new URL(req.url).searchParams.get("mes"));
    return Response.json({ mes, ...(await listarLancamentos(atual.id, mes)) });
  } catch (e) {
    return respostaErro(e);
  }
}

/** Recebe o arquivo do extrato (OFX ou CSV), lê, categoriza e grava sem repetir o que já foi importado. */
export async function POST(req: Request) {
  try {
    const perfil = await exigirUsuarioApi();
    const { atual } = await empresaAtual();
    if (!atual) throw new ErroHttp(404, "Cadastre sua empresa primeiro.");
    const form = await req.formData();
    const arquivo = form.get("arquivo");
    if (!(arquivo instanceof File)) throw new ErroHttp(400, "Escolha o arquivo do extrato.");
    if (arquivo.size > 5_000_000) throw new ErroHttp(413, "Arquivo grande demais (máximo 5 MB). Exporte um período menor.");
    let lido;
    try {
      lido = lerExtrato(arquivo.name, decodificarArquivo(await arquivo.arrayBuffer()));
    } catch (e) {
      if (e instanceof ErroExtrato) throw new ErroHttp(400, e.message);
      throw e;
    }
    const datas = lido.lancamentos.map((l) => l.data).sort();
    const sb = await supabaseDoUsuario();
    const { data: imp, error: e1 } = await sb.from("importacoes_extrato").insert({
      empresa_id: atual.id, nome_arquivo: arquivo.name.slice(0, 200), formato: lido.formato, banco: lido.banco,
      periodo_inicio: datas[0], periodo_fim: datas[datas.length - 1], criado_por: perfil.id,
    }).select("id").single();
    if (e1) throw e1;
    const linhas = lido.lancamentos.map((l) => ({
      empresa_id: atual.id, importacao_id: imp.id, origem: "extrato", data: l.data, descricao: l.descricao.slice(0, 300),
      valor_centavos: l.valorCentavos, categoria: categorizar(l.descricao, l.valorCentavos), chave: l.chave,
    }));
    const { data: gravados, error: e2 } = await sb.from("lancamentos").upsert(linhas, { onConflict: "empresa_id,chave", ignoreDuplicates: true }).select("id");
    if (e2) throw e2;
    const importados = gravados?.length ?? 0;
    if (importados === 0) await sb.from("importacoes_extrato").delete().eq("id", imp.id);
    else await sb.from("importacoes_extrato").update({ quantidade: importados }).eq("id", imp.id);
    return Response.json({
      importados,
      repetidos: linhas.length - importados,
      periodo: { inicio: datas[0], fim: datas[datas.length - 1] },
      banco: lido.banco,
    });
  } catch (e) {
    return respostaErro(e);
  }
}
