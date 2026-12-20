import Link from "next/link";
import { formatarDocumento } from "@nfj/core";
import { supabaseServico } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; sem_cnpj?: string }> }) {
  const { q, sem_cnpj } = await searchParams;
  const db = supabaseServico();
  const [{ data: perfis }, { data: empresas }, { data: notas }, { data: assinaturas }] = await Promise.all([
    db.from("perfis").select("id, nome, email_login, criado_em, bloqueado, ultimo_acesso").eq("papel", "cliente").order("criado_em", { ascending: false }).limit(500),
    db.from("empresas").select("dono_id, cnpj, razao_social, nome_fantasia, endereco, cnae_principal, sem_cnpj"),
    db.from("notas").select("empresas(dono_id), emitida_em").eq("status", "autorizada").order("emitida_em", { ascending: false }).limit(2000),
    db.from("assinaturas").select("usuario_id, plano_snapshot, status").in("status", ["ativa", "tolerancia", "inadimplente"]),
  ]);
  const ultimaNota = new Map<string, string>();
  for (const n of notas ?? []) {
    const dono = (n.empresas as unknown as { dono_id: string }).dono_id;
    if (!ultimaNota.has(dono)) ultimaNota.set(dono, n.emitida_em);
  }
  const termo = (q ?? "").toLowerCase();
  const linhas = (perfis ?? []).map((p) => ({
    ...p,
    empresas: (empresas ?? []).filter((e) => e.dono_id === p.id),
    plano: (assinaturas ?? []).find((a) => a.usuario_id === p.id),
  })).filter((p) => !termo || [p.nome, p.email_login, ...p.empresas.flatMap((e) => [e.razao_social, e.cnpj, e.endereco?.municipio])].some((v) => v?.toLowerCase().includes(termo)))
    .filter((p) => !sem_cnpj || p.empresas.some((e) => e.sem_cnpj));

  return (
    <>
      <h1>Clientes ({linhas.length})</h1>
      <p>{sem_cnpj ? <a href="/admin/clientes">Ver todos</a> : <a href="/admin/clientes?sem_cnpj=1">Só autônomos sem CNPJ (oportunidade de abertura de empresa)</a>}</p>
      <form className="cartao" style={{ display: "flex", gap: ".5rem" }}>
        <input name="q" defaultValue={q} placeholder="Buscar por nome, e-mail, CNPJ ou cidade" style={{ flex: 1, padding: ".6rem", borderRadius: 10, border: "1px solid var(--borda)" }} />
        <button className="botao botao-escuro">Buscar</button>
      </form>
      <div className="cartao">
        <table>
          <thead><tr><th>Cliente</th><th>Empresas</th><th>Plano</th><th>Última nota</th><th>Desde</th></tr></thead>
          <tbody>
            {linhas.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/admin/clientes/${p.id}`}>{p.nome ?? p.email_login}</Link>{p.bloqueado && <span className="selo selo-erro"> bloqueado</span>}<div className="suave" style={{ fontSize: ".8rem" }}>{p.email_login}</div></td>
                <td>{p.empresas.map((e) => <div key={e.cnpj}>{e.razao_social} <span className="suave">{e.sem_cnpj ? "CPF " : ""}{formatarDocumento(e.cnpj)}</span>{e.sem_cnpj && <span className="selo selo-alerta" style={{ marginLeft: ".3rem" }}>sem CNPJ</span>}</div>)}</td>
                <td>{p.plano ? `${(p.plano.plano_snapshot as { nome: string }).nome}${p.plano.status !== "ativa" ? ` (${p.plano.status})` : ""}` : "Avulso"}</td>
                <td>{ultimaNota.get(p.id) ? new Date(ultimaNota.get(p.id)!).toLocaleDateString("pt-BR") : "—"}</td>
                <td>{new Date(p.criado_em).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
