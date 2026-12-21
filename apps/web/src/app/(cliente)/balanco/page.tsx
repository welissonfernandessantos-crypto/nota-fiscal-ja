import Link from "next/link";
import { formatarBRL } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { carregarBalanco } from "@/lib/financeiro";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

// Duas séries (validadas no validador de paleta: CVD ΔE 27.7). O dourado tem contraste baixo no branco,
// por isso há legenda com texto, valores no title de cada barra e a tabela "Ver em tabela".
const COR_ENTRADA = "#2F6DB5";
const COR_SAIDA = "#C9A24A";
const PERIODOS = [1, 3, 6, 12] as const;

const rotuloMes = (m: string) => { const [a, mm] = m.split("-").map(Number) as [number, number]; return new Date(a, mm - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""); };

export default async function BalancoPagina({ searchParams }: { searchParams: Promise<{ meses?: string }> }) {
  const { atual } = await empresaAtual();
  if (!atual) return null;
  const pedido = Number((await searchParams).meses);
  const qtd = (PERIODOS as readonly number[]).includes(pedido) ? pedido : 6;
  const b = await carregarBalanco(atual.id, qtd);
  const margem = b.entradas > 0 ? Math.round((b.resultado / b.entradas) * 100) : null;
  const max = Math.max(...b.meses.flatMap((m) => [m.entradas, m.saidas]), 1);
  const saidasCat = b.porCategoria.filter((c) => c.tipo === "saida");
  const entradasCat = b.porCategoria.filter((c) => c.tipo === "entrada");

  // Maiores clientes (só aparece para quem emite nota).
  const { data: notas } = await (await supabaseDoUsuario()).from("notas").select("rascunho, valor_centavos").eq("empresa_id", atual.id).eq("status", "autorizada").gte("emitida_em", `${b.meses[0]!.mes}-01`);
  const tomadores = new Map<string, number>();
  for (const n of notas ?? []) {
    const nome = (n.rascunho as { tomador?: { nome?: string } }).tomador?.nome ?? "Sem nome";
    tomadores.set(nome, (tomadores.get(nome) ?? 0) + Number(n.valor_centavos ?? 0));
  }
  const ranking = [...tomadores.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5);

  return (
    <>
      <h1>Balanço</h1>
      <nav aria-label="Período" style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        {PERIODOS.map((p) => (
          <Link key={p} href={`/balanco?meses=${p}`} className={`botao ${p === qtd ? "botao-escuro" : "botao-secundario"}`} style={{ padding: ".45rem .9rem", fontSize: ".9rem" }} aria-current={p === qtd ? "page" : undefined}>
            {p === 1 ? "Este mês" : `${p} meses`}
          </Link>
        ))}
      </nav>

      {!b.temExtrato && (
        <Link href="/extrato" className="cartao" style={{ display: "block", textDecoration: "none", borderColor: "var(--dourado)" }}>
          <strong>Envie seu extrato bancário</strong>
          <div className="suave">Com ele você vê quanto entrou, quanto gastou e quanto sobrou, mesmo sem emitir nota. Toque para enviar.</div>
        </Link>
      )}

      <div className="grade">
        <div className="cartao"><div className="suave">Entrou</div><div className="numero">{formatarBRL(b.entradas)}</div></div>
        <div className="cartao"><div className="suave">Saiu (gastos)</div><div className="numero">{formatarBRL(b.saidas)}</div></div>
        <div className="cartao">
          <div className="suave">Resultado (sobrou)</div>
          <div className="numero" style={{ color: b.resultado < 0 ? "var(--erro)" : undefined }}>{formatarBRL(b.resultado)}</div>
          {margem != null && <div className="suave" style={{ fontSize: ".85rem" }}>{b.resultado < 0 ? "Gastou mais do que entrou" : `Sobrou ${margem}% do que entrou`}</div>}
        </div>
        {b.faturado > 0 && (
          <div className="cartao"><div className="suave">Faturado em notas</div><div className="numero">{formatarBRL(b.faturado)}</div><div className="suave" style={{ fontSize: ".85rem" }}>Notas emitidas no período</div></div>
        )}
      </div>

      {qtd > 1 && (
        <div className="cartao">
          <h3>Entradas e saídas por mês</h3>
          <div style={{ display: "flex", gap: "1rem", fontSize: ".85rem", marginBottom: ".5rem" }} aria-hidden>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: COR_ENTRADA, marginRight: 6 }} />Entradas</span>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: COR_SAIDA, marginRight: 6 }} />Saídas</span>
          </div>
          <div role="img" aria-label="Entradas e saídas por mês" style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 180, borderBottom: "1px solid var(--borda)", paddingTop: 8 }}>
            {b.meses.map((m) => (
              <div key={m.mes} title={`${rotuloMes(m.mes)}: entrou ${formatarBRL(m.entradas)}, saiu ${formatarBRL(m.saidas)}, resultado ${formatarBRL(m.resultado)}`} style={{ flex: 1, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 2, height: "100%", cursor: "default" }}>
                <div style={{ flex: 1, maxWidth: 18, height: `${(m.entradas / max) * 100}%`, minHeight: m.entradas ? 2 : 0, background: COR_ENTRADA, borderRadius: "4px 4px 0 0" }} />
                <div style={{ flex: 1, maxWidth: 18, height: `${(m.saidas / max) * 100}%`, minHeight: m.saidas ? 2 : 0, background: COR_SAIDA, borderRadius: "4px 4px 0 0" }} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {b.meses.map((m) => <div key={m.mes} className="suave" style={{ flex: 1, textAlign: "center", fontSize: ".7rem" }}>{rotuloMes(m.mes)}</div>)}
          </div>
          <details style={{ marginTop: ".75rem" }}>
            <summary className="suave">Ver em tabela</summary>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>Mês</th><th style={{ textAlign: "right" }}>Entrou</th><th style={{ textAlign: "right" }}>Saiu</th><th style={{ textAlign: "right" }}>Resultado</th>{b.faturado > 0 && <th style={{ textAlign: "right" }}>Faturado</th>}</tr></thead>
                <tbody>{b.meses.map((m) => (
                  <tr key={m.mes}>
                    <td>{m.mes.split("-").reverse().join("/")}</td>
                    <td style={{ textAlign: "right" }}>{formatarBRL(m.entradas)}</td>
                    <td style={{ textAlign: "right" }}>{formatarBRL(m.saidas)}</td>
                    <td style={{ textAlign: "right" }} className={m.resultado < 0 ? "erro" : undefined}>{formatarBRL(m.resultado)}</td>
                    {b.faturado > 0 && <td style={{ textAlign: "right" }}>{formatarBRL(m.faturado)}</td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        </div>
      )}

      <Categorias titulo="Para onde foi o dinheiro" itens={saidasCat} cor={COR_SAIDA} vazio="Nenhum gasto no período." />
      <Categorias titulo="De onde veio o dinheiro" itens={entradasCat} cor={COR_ENTRADA} vazio="Nenhuma entrada no período." />

      {ranking.length > 0 && (
        <div className="cartao">
          <h3>Maiores clientes (notas emitidas)</h3>
          <table><tbody>{ranking.map(([nome, total]) => <tr key={nome}><td>{nome}</td><td style={{ textAlign: "right" }}>{formatarBRL(total)}</td></tr>)}</tbody></table>
        </div>
      )}
      <p className="suave" style={{ fontSize: ".8rem" }}>O balanço usa as movimentações do extrato e os lançamentos feitos à mão. Corrija as categorias na aba Extrato.</p>
    </>
  );
}

function Categorias({ titulo, itens, cor, vazio }: { titulo: string; itens: { categoria: string; total: number }[]; cor: string; vazio: string }) {
  const total = itens.reduce((s, i) => s + i.total, 0);
  const max = Math.max(...itens.map((i) => i.total), 1);
  return (
    <div className="cartao">
      <h3>{titulo}</h3>
      {itens.length === 0 ? <p className="suave">{vazio}</p> : itens.map((i) => (
        <div key={i.categoria} style={{ marginBottom: ".6rem" }} title={`${i.categoria}: ${formatarBRL(i.total)}`}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: ".9rem" }}>
            <span>{i.categoria}</span>
            <span><strong>{formatarBRL(i.total)}</strong> <span className="suave">· {Math.round((i.total / total) * 100)}%</span></span>
          </div>
          <div style={{ height: 8, marginTop: 4 }}><div style={{ height: "100%", width: `${(i.total / max) * 100}%`, minWidth: 4, background: cor, borderRadius: "0 4px 4px 0" }} /></div>
        </div>
      ))}
    </div>
  );
}
