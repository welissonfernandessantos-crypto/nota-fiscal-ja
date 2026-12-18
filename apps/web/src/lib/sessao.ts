import { redirect } from "next/navigation";
import { supabaseDoUsuario } from "./supabase/servidor";
import { mensagemValidacao } from "./erros-validacao";

export interface Perfil {
  id: string;
  nome: string | null;
  email_login: string | null;
  papel: "admin" | "cliente";
  notas_gratis_restantes: number;
  creditos_indicacao: number;
  entrou_assinando: boolean;
  bloqueado: boolean;
}

export async function usuarioAtual(): Promise<{ perfil: Perfil } | null> {
  const sb = await supabaseDoUsuario();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: perfil } = await sb.from("perfis").select("*").eq("id", data.user.id).single<Perfil>();
  if (!perfil || perfil.bloqueado) return null;
  return { perfil };
}

/** Para páginas: manda para /entrar se não houver sessão. */
export async function exigirUsuario(): Promise<Perfil> {
  const u = await usuarioAtual();
  if (!u) redirect("/entrar");
  return u.perfil;
}

export async function exigirAdmin(): Promise<Perfil> {
  const p = await exigirUsuario();
  if (p.papel !== "admin") redirect("/app");
  return p;
}

export class ErroHttp extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

/** Para rotas de API: lança 401/403 em vez de redirecionar. */
export async function exigirUsuarioApi(papel?: "admin"): Promise<Perfil> {
  const u = await usuarioAtual();
  if (!u) throw new ErroHttp(401, "Faça login para continuar.");
  if (papel === "admin" && u.perfil.papel !== "admin") throw new ErroHttp(403, "Acesso restrito ao administrador.");
  return u.perfil;
}

export function respostaErro(e: unknown): Response {
  if (e instanceof ErroHttp) return Response.json({ erro: e.message }, { status: e.status });
  if (e && typeof e === "object" && "issues" in e) {
    const issues = (e as { issues: Parameters<typeof mensagemValidacao>[0] }).issues;
    return Response.json({ erro: mensagemValidacao(issues), detalhes: issues }, { status: 400 });
  }
  console.error(e);
  return Response.json({ erro: "Algo deu errado. Tente de novo em instantes." }, { status: 500 });
}
