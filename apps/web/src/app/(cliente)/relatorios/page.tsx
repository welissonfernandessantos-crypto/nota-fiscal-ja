import { formatarBRL } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

export default async function Relatorios() {
  const { atual } = await empresaAtual();
  if (!atual) return null;
  const agora = new Date();
  const inicio = new Date(agora.getFullYear(), agora.getMonth() - 11, 1);
  const { data } = await (await supabaseDoUsuario()).from("notas").select("rascunho, valor_centavos, emitida_em").eq("empresa_id", atual.id).eq("status", "autorizada").gte("emitida_em", inicio.toISOString());
  const meses = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(inicio.getFullYear(), inicio.getMonth() + i, 1);
    return { chave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, rotulo: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), total: 0 };
  });
  const tomadores = new Map<string, number>();
  for (const n of data ?? []) {
    const m = meses.find((x) => x.chave === String(n.emitida_em).slice(0, 7));
    if (m) m.total += Number(n.valor_centavos ?? 0);
    const nome = (n.rascunho as { tomador?: { nome?: string } }).tomador?.nome ?? "Sem nome";
    tomadores.set(nome, (tomadores.get(nome) ?? 0) + Number(n.valor_centavos ?? 0));
  }
  const max = Math.max(...meses.map((m) => m.total), 1);
  const ranking = [...tomadores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <>
      <h1>Relatórios</h1>
      <div className="cartao">
        <h3>Faturamento por mês</h3>
        {/* Uma série só: sem legenda; valor no title de cada barra (tooltip) e tabela logo abaixo. */}
        <div role="img" aria-label="Faturamento dos últimos 12 meses" style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 180, borderBottom: "1px solid var(--borda)", paddingTop: 8 }}>
          {meses.map((m) => (
            <div key={m.chave} title={`${m.rotulo}: ${formatarBRL(m.total)}`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%", cursor: "default" }}>
              <div style={{ height: `${(m.total / max) * 100}%`, minHeight: m.total ? 2 : 0, background: "var(--azul)", borderRadius: "4px 4px 0 0" }} />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {meses.map((m) => <div key={m.chave} className="suave" style={{ flex: 1, textAlign: "center", fontSize: ".7rem" }}>{m.rotulo}</div>)}
        </div>
        <details style={{ marginTop: ".75rem" }}>
          <summary className="suave">Ver em tabela</summary>
          <table><tbody>{meses.map((m) => <tr key={m.chave}><td>{m.chave.split("-").reverse().join("/")}</td><td>{formatarBRL(m.total)}</td></tr>)}</tbody></table>
        </details>
      </div>
      <div className="cartao">
        <h3>Maiores clientes (12 meses)</h3>
        {ranking.length === 0 ? <p className="suave">Ainda sem notas emitidas.</p> : (
          <table><tbody>{ranking.map(([nome, total]) => <tr key={nome}><td>{nome}</td><td style={{ textAlign: "right" }}>{formatarBRL(total)}</td></tr>)}</tbody></table>
        )}
      </div>
    </>
  );
}
