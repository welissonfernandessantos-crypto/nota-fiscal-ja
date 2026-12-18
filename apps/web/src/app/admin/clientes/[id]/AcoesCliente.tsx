"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props { id: string; bloqueado: boolean; anotacoes: string; empresas: { id: string; nome: string; aliquota: number | null; status: string | null }[] }

export function AcoesCliente({ id, bloqueado, anotacoes, empresas }: Props) {
  const router = useRouter();
  const [notas, setNotas] = useState(anotacoes);
  const [msg, setMsg] = useState<string | null>(null);
  async function acao(corpo: Record<string, unknown>) {
    const r = await fetch(`/api/admin/clientes/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json();
    setMsg(r.ok ? "Feito." : j.erro);
    router.refresh();
  }
  return (
    <div className="cartao">
      <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
        <button className="botao botao-secundario" onClick={() => acao({ acao: bloqueado ? "liberar" : "bloquear" })}>{bloqueado ? "Liberar conta" : "Bloquear conta"}</button>
        <button className="botao botao-secundario" onClick={() => { const n = Number(prompt("Quantas notas grátis dar?")); if (n > 0) acao({ acao: "creditar", notas: n }); }}>Dar notas grátis</button>
        {empresas.map((e) => (
          <button key={e.id} className="botao botao-secundario" onClick={() => { const v = prompt(`Alíquota de ISS correta para ${e.nome} (%)`, String(e.aliquota ?? "")); if (v) acao({ acao: "corrigir_aliquota", empresaId: e.id, aliquota: Number(v.replace(",", ".")) }); }}>Revisar alíquota: {e.nome}</button>
        ))}
      </div>
      <div className="campo" style={{ marginTop: "1rem" }}><label>Anotações internas</label><textarea rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} onBlur={() => acao({ acao: "anotar", texto: notas })} /></div>
      {msg && <p className="suave">{msg}</p>}
    </div>
  );
}
