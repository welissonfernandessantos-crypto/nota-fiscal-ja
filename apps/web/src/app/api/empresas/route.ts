import { z } from "zod";
import { cnpjValido, somenteDigitos } from "@nfj/core";
import { consultarCnpj } from "@/lib/receita";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Entrada = z.object({ cnpj: z.string() });

/** Etapa 1 do cadastro: só o CNPJ. O resto vem da base pública e o cliente só confirma. */
export async function POST(req: Request) {
  try {
    const perfil = await exigirUsuarioApi();
    const cnpj = somenteDigitos(Entrada.parse(await req.json()).cnpj);
    if (!cnpjValido(cnpj)) throw new ErroHttp(422, "Esse CNPJ não parece válido. Confira os números.");
    const dados = await consultarCnpj(cnpj);
    const regime = dados?.optanteMei ? "mei" : dados?.optanteSimples ? "simples" : null;
    const sb = await supabaseDoUsuario();
    const { data, error } = await sb.from("empresas").insert({
      dono_id: perfil.id,
      cnpj,
      razao_social: dados?.razaoSocial ?? "Empresa sem nome",
      nome_fantasia: dados?.nomeFantasia,
      endereco: dados?.endereco,
      codigo_municipio: dados?.endereco?.codigoMunicipio ?? null,
      cnae_principal: dados?.cnaePrincipal,
      natureza_juridica: dados?.naturezaJuridica,
      regime,
      telefone: dados?.telefone,
      etapas_concluidas: ["cnpj"],
    }).select("*").single();
    if (error?.code === "23505") throw new ErroHttp(409, "Essa empresa já está cadastrada na sua conta.");
    if (error) throw error;
    return Response.json({ empresa: data, sugestoes: { emailAvisos: dados?.email ?? null, situacao: dados?.situacao ?? null, descricaoCnae: dados?.descricaoCnae ?? null } });
  } catch (e) {
    return respostaErro(e);
  }
}

export async function GET() {
  try {
    await exigirUsuarioApi();
    const { data } = await (await supabaseDoUsuario()).from("empresas").select("*").order("criado_em");
    return Response.json(data ?? []);
  } catch (e) {
    return respostaErro(e);
  }
}
