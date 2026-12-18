"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ConfiguracaoPrecos, Plano } from "@nfj/core";

const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const centavos = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100) || 0;

function CampoReais({ rotulo, valor, onChange }: { rotulo: string; valor: number; onChange: (c: number) => void }) {
  const [txt, setTxt] = useState(reais(valor));
  return <div className="campo"><label>{rotulo}</label><input inputMode="decimal" value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={() => { onChange(centavos(txt)); setTxt(reais(centavos(txt))); }} /></div>;
}

function CampoNumero({ rotulo, valor, onChange }: { rotulo: string; valor: number; onChange: (n: number) => void }) {
  return <div className="campo"><label>{rotulo}</label><input type="number" min={0} value={valor} onChange={(e) => onChange(Number(e.target.value) || 0)} /></div>;
}

export function EditorPrecos({ inicial }: { inicial: ConfiguracaoPrecos }) {
  const router = useRouter();
  const [p, setP] = useState(inicial);
  const [msg, setMsg] = useState<string | null>(null);
  const plano = (i: number, mud: Partial<Plano>) => setP({ ...p, planos: p.planos.map((pl, j) => (j === i ? { ...pl, ...mud } : pl)) });

  async function salvar() {
    setMsg(null);
    const r = await fetch("/api/admin/configuracao", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ precos: p }) });
    const j = await r.json();
    setMsg(r.ok ? "Preços salvos." : j.erro);
    if (r.ok) router.refresh();
  }

  return (
    <>
      <div className="cartao">
        <h3>Nota avulsa</h3>
        <div className="campo"><label>Tipo de taxa</label>
          <select value={p.taxaAvulsa.tipo} onChange={(e) => setP({ ...p, taxaAvulsa: e.target.value === "fixa" ? { tipo: "fixa", valorCentavos: 490 } : { tipo: "percentual", percentual: 1, minimoCentavos: 290, maximoCentavos: 1990 } })}>
            <option value="fixa">Valor fixo por nota</option>
            <option value="percentual">Percentual do valor da nota</option>
          </select>
        </div>
        {p.taxaAvulsa.tipo === "fixa" ? (
          <CampoReais key="fixa" rotulo="Valor por nota (R$)" valor={p.taxaAvulsa.valorCentavos} onChange={(c) => setP({ ...p, taxaAvulsa: { tipo: "fixa", valorCentavos: c } })} />
        ) : (
          <div className="grade">
            <div className="campo"><label>Percentual (%)</label><input type="number" step="0.1" min={0} value={p.taxaAvulsa.percentual} onChange={(e) => setP({ ...p, taxaAvulsa: { ...(p.taxaAvulsa as Extract<ConfiguracaoPrecos["taxaAvulsa"], { tipo: "percentual" }>), percentual: Number(e.target.value) } })} /></div>
            <CampoReais rotulo="Mínimo (R$)" valor={p.taxaAvulsa.minimoCentavos} onChange={(c) => setP({ ...p, taxaAvulsa: { ...(p.taxaAvulsa as Extract<ConfiguracaoPrecos["taxaAvulsa"], { tipo: "percentual" }>), minimoCentavos: c } })} />
            <CampoReais rotulo="Máximo (R$, 0 = sem máximo)" valor={p.taxaAvulsa.maximoCentavos} onChange={(c) => setP({ ...p, taxaAvulsa: { ...(p.taxaAvulsa as Extract<ConfiguracaoPrecos["taxaAvulsa"], { tipo: "percentual" }>), maximoCentavos: c } })} />
          </div>
        )}
        <CampoNumero rotulo="Notas grátis para cliente novo" valor={p.notasGratisNovoCliente} onChange={(n) => setP({ ...p, notasGratisNovoCliente: n })} />
      </div>
      <div className="cartao">
        <h3>Indicação</h3>
        <label style={{ display: "flex", gap: ".5rem", marginBottom: ".75rem" }}><input type="checkbox" checked={p.indicacao.ativa} onChange={(e) => setP({ ...p, indicacao: { ...p.indicacao, ativa: e.target.checked } })} /> Recompensar quem indica</label>
        <div className="grade">
          <CampoNumero rotulo="Notas grátis por indicação" valor={p.indicacao.notasGratisPorIndicacao} onChange={(n) => setP({ ...p, indicacao: { ...p.indicacao, notasGratisPorIndicacao: n } })} />
          <CampoNumero rotulo="Limite de indicações recompensadas por mês" valor={p.indicacao.limitePorMes} onChange={(n) => setP({ ...p, indicacao: { ...p.indicacao, limitePorMes: n } })} />
        </div>
      </div>
      {p.planos.map((pl, i) => (
        <div className="cartao" key={pl.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3>Plano {pl.nome}</h3>
            <label style={{ display: "flex", gap: ".4rem" }}><input type="checkbox" checked={pl.ativo} onChange={(e) => plano(i, { ativo: e.target.checked })} /> Ativo</label>
          </div>
          <div className="grade">
            <div className="campo"><label>Nome</label><input value={pl.nome} onChange={(e) => plano(i, { nome: e.target.value })} /></div>
            <CampoReais rotulo="Preço mensal (R$)" valor={pl.precoMensalCentavos} onChange={(c) => plano(i, { precoMensalCentavos: c })} />
            <CampoReais rotulo="Preço anual (R$)" valor={pl.precoAnualCentavos ?? 0} onChange={(c) => plano(i, { precoAnualCentavos: c || null })} />
            <CampoNumero rotulo="Notas incluídas por mês" valor={pl.notasIncluidas} onChange={(n) => plano(i, { notasIncluidas: n })} />
            <CampoNumero rotulo="CNPJs" valor={pl.maxCnpjs} onChange={(n) => plano(i, { maxCnpjs: Math.max(1, n) })} />
            <CampoNumero rotulo="Membros da equipe" valor={pl.maxMembros} onChange={(n) => plano(i, { maxMembros: n })} />
            <CampoReais rotulo="Nota excedente (R$)" valor={pl.excedenteCentavos} onChange={(c) => plano(i, { excedenteCentavos: c })} />
          </div>
          <button className="botao" style={{ background: "none", color: "var(--erro)" }} onClick={() => setP({ ...p, planos: p.planos.filter((_, j) => j !== i) })}>Remover plano</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: ".5rem", marginBottom: "2rem" }}>
        <button className="botao botao-secundario" onClick={() => setP({ ...p, planos: [...p.planos, { id: `plano-${Date.now()}`, nome: "Novo plano", precoMensalCentavos: 0, precoAnualCentavos: null, notasIncluidas: 10, maxCnpjs: 1, maxMembros: 0, excedenteCentavos: 190, recursos: [], ativo: false }] })}>Adicionar plano</button>
        <button className="botao botao-principal" onClick={salvar}>Salvar preços</button>
        {msg && <span style={{ alignSelf: "center" }}>{msg}</span>}
      </div>
    </>
  );
}
