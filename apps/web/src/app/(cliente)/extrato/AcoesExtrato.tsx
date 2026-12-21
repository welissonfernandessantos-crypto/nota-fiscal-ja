"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIAS_ENTRADA, CATEGORIAS_SAIDA } from "@nfj/core";

async function chamar(url: string, init: RequestInit) {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro ?? "Algo deu errado. Tente de novo.");
  return j;
}

export function EnviarExtrato() {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  async function enviar(arquivo: File) {
    setOcupado(true); setMsg(null);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      const r = await chamar("/api/extrato", { method: "POST", body: fd });
      const periodo = `${r.periodo.inicio.split("-").reverse().join("/")} a ${r.periodo.fim.split("-").reverse().join("/")}`;
      setMsg({ ok: true, texto: r.importados > 0
        ? `${r.importados} movimentações importadas (${periodo}).${r.repetidos ? ` ${r.repetidos} já estavam aqui e foram ignoradas.` : ""}`
        : `Todas as ${r.repetidos} movimentações deste arquivo já tinham sido importadas.` });
      router.push(`/extrato?mes=${r.periodo.fim.slice(0, 7)}`);
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, texto: (e as Error).message });
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <div className="cartao">
      <h3>Enviar extrato</h3>
      <p className="suave" style={{ fontSize: ".9rem" }}>No app ou site do banco, procure <strong>Extrato › Exportar</strong> e escolha <strong>OFX</strong> (às vezes chamado de &quot;Money&quot;) ou <strong>CSV</strong>. Pode enviar o mesmo período de novo: o que já foi importado não se repete.</p>
      <input ref={entrada} type="file" accept=".ofx,.csv,.txt,text/csv,application/x-ofx" hidden onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])} />
      <button className="botao botao-principal" disabled={ocupado} onClick={() => entrada.current?.click()}>{ocupado ? "Lendo o extrato…" : "Escolher arquivo"}</button>
      {msg && <p className={msg.ok ? "ok" : "erro"} role="status">{msg.texto}</p>}
    </div>
  );
}

export function LancamentoManual() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<"entrada" | "saida">("saida");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const hoje = new Date().toLocaleDateString("sv-SE");

  if (!aberto) return <button className="botao botao-secundario" style={{ marginBottom: "1rem" }} onClick={() => setAberto(true)}>+ Lançar entrada ou saída à mão</button>;
  const categorias = tipo === "entrada" ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA;
  return (
    <form className="cartao" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const valor = Math.round(Number(String(f.get("valor")).replace(/\./g, "").replace(",", ".")) * 100);
      setOcupado(true); setErro(null);
      try {
        await chamar("/api/lancamentos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          tipo, data: f.get("data"), descricao: f.get("descricao"), valorCentavos: valor, categoria: f.get("categoria") || undefined,
        }) });
        setAberto(false);
        router.refresh();
      } catch (er) { setErro((er as Error).message); } finally { setOcupado(false); }
    }}>
      <h3>Novo lançamento</h3>
      <div className="respostas-rapidas" style={{ marginBottom: ".9rem" }}>
        {(["entrada", "saida"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTipo(t)} style={tipo === t ? { background: "var(--azul)", color: "var(--branco)" } : undefined}>{t === "entrada" ? "Entrou dinheiro" : "Saiu dinheiro"}</button>
        ))}
      </div>
      <div className="campo"><label htmlFor="l-desc">Descrição</label><input id="l-desc" name="descricao" required maxLength={300} placeholder={tipo === "entrada" ? "Ex.: serviço pago em dinheiro" : "Ex.: material de limpeza"} /></div>
      <div className="grade">
        <div className="campo"><label htmlFor="l-valor">Valor (R$)</label><input id="l-valor" name="valor" required inputMode="decimal" placeholder="0,00" /></div>
        <div className="campo"><label htmlFor="l-data">Data</label><input id="l-data" name="data" type="date" required defaultValue={hoje} /></div>
        <div className="campo"><label htmlFor="l-cat">Categoria</label><select id="l-cat" name="categoria" defaultValue=""><option value="">Escolher sozinho</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <div style={{ display: "flex", gap: ".5rem" }}>
        <button className="botao botao-principal" disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="botao botao-secundario" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}

export function LinhaLancamento({ l }: { l: { id: string; descricao: string; valor_centavos: number; categoria: string | null; origem: string; dataBR: string; valorBR: string } }) {
  const router = useRouter();
  const [categoria, setCategoria] = useState(l.categoria ?? "");
  const [erro, setErro] = useState(false);
  const opcoes = l.valor_centavos > 0 ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA;
  return (
    <tr>
      <td style={{ whiteSpace: "nowrap" }}>{l.dataBR}</td>
      <td>{l.descricao}{l.origem === "manual" && <span className="selo" style={{ marginLeft: ".4rem" }}>à mão</span>}</td>
      <td>
        <select aria-label="Categoria" value={categoria} style={{ border: `1px solid ${erro ? "var(--erro)" : "var(--borda)"}`, borderRadius: 8, padding: ".3rem", maxWidth: 190 }} onChange={async (e) => {
          const nova = e.target.value; const antiga = categoria;
          setCategoria(nova); setErro(false);
          try { await chamar(`/api/lancamentos/${l.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoria: nova }) }); router.refresh(); }
          catch { setCategoria(antiga); setErro(true); }
        }}>
          {!opcoes.includes(categoria as never) && <option value={categoria}>{categoria || "Sem categoria"}</option>}
          {opcoes.map((c) => <option key={c}>{c}</option>)}
        </select>
      </td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap", color: l.valor_centavos < 0 ? "var(--erro)" : "var(--ok)" }}>{l.valorBR}</td>
      <td><button className="botao" style={{ background: "none", color: "var(--texto-suave)", padding: ".3rem" }} aria-label={`Apagar ${l.descricao}`} onClick={async () => {
        try { await chamar(`/api/lancamentos/${l.id}`, { method: "DELETE" }); router.refresh(); } catch { setErro(true); }
      }}>✕</button></td>
    </tr>
  );
}

export function DesfazerImportacao({ id }: { id: string }) {
  const router = useRouter();
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  if (!confirmar) return <button className="botao botao-secundario" style={{ padding: ".4rem .8rem", fontSize: ".85rem" }} onClick={() => setConfirmar(true)}>Desfazer</button>;
  return (
    <span style={{ display: "inline-flex", gap: ".4rem", alignItems: "center", fontSize: ".85rem" }}>
      Apagar as movimentações deste arquivo?
      <button className="botao botao-escuro" style={{ padding: ".4rem .8rem", fontSize: ".85rem" }} disabled={ocupado} onClick={async () => {
        setOcupado(true);
        try { await chamar(`/api/extrato/${id}`, { method: "DELETE" }); router.refresh(); } finally { setOcupado(false); setConfirmar(false); }
      }}>Sim</button>
      <button className="botao botao-secundario" style={{ padding: ".4rem .8rem", fontSize: ".85rem" }} onClick={() => setConfirmar(false)}>Não</button>
    </span>
  );
}
