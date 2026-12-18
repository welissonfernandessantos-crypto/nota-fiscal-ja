"use client";
import { supabaseNavegador } from "@/lib/supabase/navegador";

export function Sair() {
  return <button className="botao botao-secundario" onClick={async () => { await supabaseNavegador().auth.signOut(); window.location.href = "/"; }}>Sair</button>;
}

export function ExcluirConta() {
  async function excluir() {
    if (!confirm("Excluir sua conta? Seus certificados e dados de cadastro serão apagados. Esta ação não pode ser desfeita.")) return;
    const r = await fetch("/api/conta", { method: "DELETE" });
    if (r.ok) { await supabaseNavegador().auth.signOut(); window.location.href = "/"; }
  }
  return <button className="botao" style={{ background: "none", color: "var(--erro)" }} onClick={excluir}>Excluir minha conta</button>;
}

export function ApagarCertificado({ empresaId }: { empresaId: string }) {
  return <button className="botao botao-secundario" onClick={async () => {
    if (!confirm("Apagar o certificado? Você não poderá emitir até enviar outro.")) return;
    await fetch(`/api/empresas/${empresaId}/certificado`, { method: "DELETE" });
    window.location.reload();
  }}>Apagar certificado</button>;
}
