import { formatarCnpj } from "@nfj/core";
import { Convidar } from "@/components/Convidar";
import { supabaseServico } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { enviado: "Enviado", link_aberto: "Link aberto", cadastrado: "Cadastrado", primeira_nota: "1ª nota", pagante: "Pagante" };

export default async function Leads() {
  const db = supabaseServico();
  const [{ data: convites }, { data: relacionadas }] = await Promise.all([
    db.from("convites").select("id, nome, email, whatsapp, meio, status, criado_em, perfis!convites_convidado_por_fkey(nome, email_login, papel)").order("criado_em", { ascending: false }).limit(300),
    db.from("leads_empresas").select("*").order("clientes_distintos", { ascending: false }).limit(200),
  ]);
  const ranking = new Map<string, number>();
  for (const c of convites ?? []) {
    const quem = c.perfis as unknown as { nome: string | null; email_login: string | null; papel: string } | null;
    if (quem?.papel === "cliente" && ["cadastrado", "primeira_nota", "pagante"].includes(c.status)) {
      const k = quem.nome ?? quem.email_login ?? "?";
      ranking.set(k, (ranking.get(k) ?? 0) + 1);
    }
  }
  return (
    <>
      <h1>Leads</h1>
      <div className="cartao"><h3>Convidar</h3><Convidar /></div>
      <div className="cartao">
        <h3>Convites ({(convites ?? []).length})</h3>
        <table>
          <thead><tr><th>Convidado</th><th>Quem convidou</th><th>Meio</th><th>Status</th><th>Data</th></tr></thead>
          <tbody>{(convites ?? []).map((c) => {
            const quem = c.perfis as unknown as { nome: string | null; email_login: string | null; papel: string } | null;
            return <tr key={c.id}><td>{c.nome ?? "—"}<div className="suave" style={{ fontSize: ".8rem" }}>{c.email ?? c.whatsapp}</div></td><td>{quem?.papel === "admin" ? "Você" : quem?.nome ?? quem?.email_login}</td><td>{c.meio}</td><td>{STATUS[c.status]}</td><td>{new Date(c.criado_em).toLocaleDateString("pt-BR")}</td></tr>;
          })}</tbody>
        </table>
      </div>
      {ranking.size > 0 && (
        <div className="cartao"><h3>Clientes que mais indicam</h3>
          <table><tbody>{[...ranking.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, q]) => <tr key={n}><td>{n}</td><td>{q}</td></tr>)}</tbody></table>
        </div>
      )}
      <div className="cartao">
        <h3>Empresas relacionadas</h3>
        <p className="suave">Tomadores (só CNPJ) das notas emitidas pelos clientes e que ainda não usam a plataforma.</p>
        <table>
          <thead><tr><th>Empresa</th><th>Notas recebidas</th><th>De quantos clientes</th><th>Última</th></tr></thead>
          <tbody>{(relacionadas ?? []).map((r) => <tr key={r.cnpj}><td>{r.nome}<div className="suave" style={{ fontSize: ".8rem" }}>{formatarCnpj(r.cnpj)}</div></td><td>{r.notas_recebidas}</td><td>{r.clientes_distintos}</td><td>{r.ultima_nota ? new Date(r.ultima_nota).toLocaleDateString("pt-BR") : "—"}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
