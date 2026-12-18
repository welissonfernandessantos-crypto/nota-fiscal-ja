import { formatarBRL, formatarCnpj, formatarCpf } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

const STATUS: Record<string, [string, string]> = {
  autorizada: ["Emitida", "selo-ok"],
  rejeitada: ["Rejeitada", "selo-erro"],
  cancelada: ["Cancelada", ""],
  aguardando_pagamento: ["Aguardando pagamento", "selo-alerta"],
  na_fila: ["Na fila", "selo-alerta"],
  processando: ["Enviando", "selo-alerta"],
  rascunho: ["Rascunho", ""],
};

export default async function Notas({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q, status } = await searchParams;
  const { atual } = await empresaAtual();
  if (!atual) return null;
  let consulta = (await supabaseDoUsuario()).from("notas").select("id, status, rascunho, valor_centavos, emitida_em, criada_em").eq("empresa_id", atual.id).neq("status", "rascunho").order("criada_em", { ascending: false }).limit(200);
  if (status) consulta = consulta.eq("status", status);
  const { data } = await consulta;
  const termo = (q ?? "").toLowerCase();
  const notas = (data ?? []).filter((n) => {
    const r = n.rascunho as { tomador?: { nome?: string; documento?: string }; descricao?: string };
    return !termo || [r.tomador?.nome, r.tomador?.documento, r.descricao].some((v) => v?.toLowerCase().includes(termo));
  });
  return (
    <>
      <h1>Notas</h1>
      <form className="cartao" style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
        <input name="q" defaultValue={q} placeholder="Buscar por cliente ou serviço" style={{ flex: 1, padding: ".6rem", borderRadius: 10, border: "1px solid var(--borda)" }} />
        <select name="status" defaultValue={status ?? ""} style={{ padding: ".6rem", borderRadius: 10, border: "1px solid var(--borda)" }}>
          <option value="">Todas</option>
          <option value="autorizada">Emitidas</option>
          <option value="rejeitada">Rejeitadas</option>
          <option value="cancelada">Canceladas</option>
          <option value="aguardando_pagamento">Aguardando pagamento</option>
        </select>
        <button className="botao botao-escuro">Filtrar</button>
      </form>
      <div className="cartao">
        {notas.length === 0 ? <p className="suave">Nenhuma nota ainda.</p> : (
          <table>
            <thead><tr><th>Data</th><th>Cliente</th><th>Valor</th><th>Status</th><th /></tr></thead>
            <tbody>
              {notas.map((n) => {
                const r = n.rascunho as { tomador?: { nome?: string; documento?: string } };
                const d = r.tomador?.documento ?? "";
                const [rotulo, classe] = STATUS[n.status] ?? [n.status, ""];
                return (
                  <tr key={n.id}>
                    <td>{new Date(n.emitida_em ?? n.criada_em).toLocaleDateString("pt-BR")}</td>
                    <td>{r.tomador?.nome}<div className="suave" style={{ fontSize: ".8rem" }}>{d.length === 14 ? formatarCnpj(d) : d.length === 11 ? formatarCpf(d) : d}</div></td>
                    <td>{formatarBRL(Number(n.valor_centavos ?? 0))}</td>
                    <td><span className={`selo ${classe}`}>{rotulo}</span></td>
                    <td>{n.status === "autorizada" && <a href={`/api/notas/${n.id}/xml`}>XML</a>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
