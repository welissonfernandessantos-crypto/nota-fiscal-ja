import { z } from "zod";
import { cnpjValido, cpfValido, somenteDigitos } from "@nfj/core";
import { consultarCnpj } from "@/lib/receita";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Entrada = z.union([
  z.object({ cnpj: z.string() }),
  z.object({ cpf: z.string(), nome: z.string().trim().min(2, "Escreva seu nome.").max(150), atividade: z.string().trim().max(150).optional() }),
]);

/** Etapa 1 do cadastro: só o CNPJ. O resto vem da base pública e o cliente só confirma. */
export async function POST(req: Request) {
  try {
    const perfil = await exigirUsuarioApi();
    const corpo = Entrada.parse(await req.json());
    if ("cpf" in corpo) return cadastrarSemCnpj(perfil.id, corpo);
    const cnpj = somenteDigitos(corpo.cnpj);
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

/**
 * Autônomo sem CNPJ: cadastro com CPF, nome e o que faz. Pula impostos, certificado e dados fiscais
 * (servem só para emitir nota). No painel ele aparece como oportunidade de abertura de empresa.
 */
async function cadastrarSemCnpj(donoId: string, c: { cpf: string; nome: string; atividade?: string }) {
  const cpf = somenteDigitos(c.cpf);
  if (!cpfValido(cpf)) throw new ErroHttp(422, "Esse CPF não parece válido. Confira os números.");
  const { data, error } = await (await supabaseDoUsuario()).from("empresas").insert({
    dono_id: donoId,
    cnpj: cpf,
    sem_cnpj: true,
    razao_social: c.nome,
    nome_fantasia: c.atividade || null,
    etapas_concluidas: ["cnpj"],
    etapas_puladas: ["regime_aliquotas", "certificado", "dados_fiscais"],
  }).select("*").single();
  if (error?.code === "23505") throw new ErroHttp(409, "Esse CPF já está cadastrado na sua conta.");
  if (error) throw error;
  return Response.json({ empresa: data, sugestoes: { emailAvisos: null, situacao: null, descricaoCnae: null } });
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
