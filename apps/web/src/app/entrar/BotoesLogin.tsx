"use client";
import { useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/navegador";

export function BotoesLogin() {
  const [erro, setErro] = useState<string | null>(null);
  async function entrar(provider: "google" | "apple") {
    setErro(null);
    const { error } = await supabaseNavegador().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setErro("Não foi possível abrir o login. Tente de novo.");
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: ".75rem", marginTop: "1.5rem" }}>
      <button className="botao botao-principal" onClick={() => entrar("google")}>Entrar com Google</button>
      <button className="botao botao-escuro" onClick={() => entrar("apple")}>Entrar com Apple</button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
