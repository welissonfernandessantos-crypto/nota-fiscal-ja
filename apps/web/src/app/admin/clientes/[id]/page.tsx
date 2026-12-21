import { notFound } from "next/navigation";
import { formatarBRL, formatarDocumento } from "@nfj/core";
import { supabaseServico } from "@/lib/supabase/servidor";
import { AcoesCliente } from "./AcoesCliente";

export const dynamic = "force-dynamic";

/** Ficha do cliente: empresas, alíquotas, certificado, notas, pagamentos, avaliações e conversas (suporte). */
export default async function FichaCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseServico();
  const { data: perfil } = await db.from("perfis").select("*").eq("id", id).single();
  if (!perfil) notFound();
  const { data: empresas } = await db.from("empresas").select("*").eq("dono_id", id);
  const ids = (empresas ?? []).map((e) => e.id);
  const [{ data: certs }, { data: notas }, { data: pagamentos }, { data: avaliacoes }, { data: conversas }] = await Promise.all([
    db.from("certificados_publicos").select("*").in("empresa_id", ids),
    db.from("notas").select("id, status, valor_centavos, criada_em, erros").in("empresa_id", ids).neq("status", "rascunho").order("criada_em", { ascending: false }).limit(20),
    db.from("pagamentos").select("descricao, valor_centavos, status, criado_em").eq("usuario_id", id).order("criado_em", { ascending: false }).limit(20),
    db.from("avaliacoes").select("estrelas, texto, criada_em").eq("usuario_id", id).order("criada_em", { ascending: false }).limit(10),
    db.from("conversas").select("id, mensagens, criada_em").eq("usuario_id", id).order("criada_em", { ascending: false }).limit(5),
  ]);

  return (
    <>
      <h1>{perfil.nome ?? perfil.email_login}</h1>
      <p className="suave">{perfil.email_login} · cliente desde {new Date(perfil.criado_em).toLocaleDateString("pt-BR")} · {perfil.notas_gratis_restantes} grátis · {perfil.creditos_indicacao} créditos de indicação</p>
      <AcoesCliente id={id} bloqueado={perfil.bloqueado} anotacoes={perfil.anotacoes_internas ?? ""} empresas={(empresas ?? []).map((e) => ({ id: e.id, nome: e.razao_social, aliquota: e.aliquota_iss, status: e.aliquota_status }))} />
      {(empresas ?? []).map((e) => {
        const c = (certs ?? []).find((x) => x.empresa_id === e.id);
        return (
          <div className="cartao" key={e.id}>
            <h3>{e.razao_social}</h3>
            {e.sem_cnpj ? (<>
              <p>CPF {formatarDocumento(e.cnpj)}{e.nome_fantasia ? ` · ${e.nome_fantasia}` : ""} <span className="selo selo-alerta">Sem CNPJ · oferecer abertura de empresa</span></p>
              <p>Avisos: {e.email_avisos ?? "—"} · Tel.: {e.telefone ?? "—"}</p>
            </>) : (<>
            <p>{formatarDocumento(e.cnpj)} · {e.endereco?.municipio}/{e.endereco?.uf} · CNAE {e.cnae_principal}</p>
            <p>Regime: {e.regime ?? "—"}{e.anexo_simples ? ` (Anexo ${e.anexo_simples})` : ""} · ISS {e.aliquota_iss ?? "—"}% <span className="selo">{e.aliquota_status ?? "não informada"}</span>{e.aliquota_sugerida != null && Number(e.aliquota_sugerida) !== Number(e.aliquota_iss) ? <span className="selo selo-alerta"> sugerida {e.aliquota_sugerida}%</span> : null}</p>
            <p>Certificado: {c ? `${c.titular}, até ${new Date(c.valido_ate).toLocaleDateString("pt-BR")}` : <span className="erro">não enviado</span>}</p>
            <p>Avisos: {e.email_avisos ?? "—"} · Tel.: {e.telefone ?? "—"} · Cadastro: {e.etapas_concluidas.join(", ")}</p>
            </>)}
          </div>
        );
      })}
      <div className="cartao">
        <h3>Notas recentes</h3>
        <table><tbody>{(notas ?? []).map((n) => <tr key={n.id}><td>{new Date(n.criada_em).toLocaleDateString("pt-BR")}</td><td>{formatarBRL(Number(n.valor_centavos ?? 0))}</td><td>{n.status}</td><td className="suave">{Array.isArray(n.erros) ? (n.erros as { descricao: string }[]).map((x) => x.descricao).join("; ") : ""}</td></tr>)}</tbody></table>
      </div>
      <div className="cartao">
        <h3>Pagamentos</h3>
        <table><tbody>{(pagamentos ?? []).map((p, i) => <tr key={i}><td>{new Date(p.criado_em).toLocaleDateString("pt-BR")}</td><td>{p.descricao}</td><td>{formatarBRL(Number(p.valor_centavos))}</td><td>{p.status}</td></tr>)}</tbody></table>
      </div>
      <div className="cartao">
        <h3>Avaliações</h3>
        {(avaliacoes ?? []).map((a, i) => <p key={i}>{"★".repeat(a.estrelas)} {a.texto}</p>)}
      </div>
      <div className="cartao">
        <h3>Conversas recentes com a IA (suporte)</h3>
        {(conversas ?? []).map((c) => (
          <details key={c.id}><summary>{new Date(c.criada_em).toLocaleString("pt-BR")}</summary>
            {(c.mensagens as { papel: string; texto: string }[]).map((m, i) => <p key={i}><strong>{m.papel === "ia" ? "IA" : "Cliente"}:</strong> {m.texto}</p>)}
          </details>
        ))}
      </div>
    </>
  );
}
