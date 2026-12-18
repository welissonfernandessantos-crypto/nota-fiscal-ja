import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabaseDoUsuario, supabaseServico } from "@/lib/supabase/servidor";

/** Retorno do login com Google ou Apple. Liga a conta ao convite, se veio por um link. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const sb = await supabaseDoUsuario();
    const { data } = await sb.auth.exchangeCodeForSession(code);
    const user = data.user;
    const store = await cookies();
    const convite = store.get("nfj_convite")?.value;
    if (user && convite) {
      const db = supabaseServico();
      const { data: c } = await db.from("convites").update({ usuario_id: user.id, status: "cadastrado", atualizado_em: new Date().toISOString() })
        .eq("codigo", convite).is("usuario_id", null).select("id").maybeSingle();
      if (c) await db.from("perfis").update({ convite_id: c.id }).eq("id", user.id).is("convite_id", null);
      store.delete("nfj_convite");
    }
    if (user) await supabaseServico().from("perfis").update({ ultimo_acesso: new Date().toISOString() }).eq("id", user.id);
  }
  const proximo = url.searchParams.get("proximo");
  const destino = proximo && proximo.startsWith("/") && !proximo.startsWith("//") ? proximo : "/inicio";
  return NextResponse.redirect(new URL(destino, url.origin));
}
