"use client";
import { useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/navegador";

/** Só caminhos internos (evita redirecionar para outro site). */
function destinoSeguro(v: string | null): string {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/inicio";
}

export function BotoesLogin({ proximo }: { proximo?: string | null }) {
  const [erro, setErro] = useState<string | null>(null);
  const destino = destinoSeguro(proximo ?? null);
  async function entrar(provider: "google" | "apple") {
    setErro(null);
    const { error } = await supabaseNavegador().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?proximo=${encodeURIComponent(destino)}` },
    });
    if (error) setErro("Não foi possível abrir o login. Tente de novo.");
  }
  async function visitante() {
    setErro(null);
    const { error } = await supabaseNavegador().auth.signInAnonymously();
    if (error) return setErro("Entrada de visitante desativada. Ative \"Anonymous sign-ins\" no Supabase.");
    window.location.href = destino;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: ".75rem", marginTop: "1.5rem" }}>
      <button className="botao botao-principal" onClick={() => entrar("google")}>Entrar com Google</button>
      <button className="botao botao-escuro" onClick={() => entrar("apple")}>Entrar com Apple</button>
      {process.env.NEXT_PUBLIC_MODO_DEMO === "1" && (
        <button className="botao botao-secundario" onClick={visitante}>Entrar como visitante (demonstração)</button>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
