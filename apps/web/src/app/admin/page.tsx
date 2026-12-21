import Link from "next/link";
import { redirect } from "next/navigation";
import { formatarBRL, type Plano, linkWhatsapp } from "@nfj/core";
import { lerConfiguracao } from "@/lib/configuracao";
import { supabaseServico } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

export default async function VisaoGeral() {
  const cfg = await lerConfiguracao();
  if (!cfg.primeiro_acesso_concluido) redirect("/admin/primeiro-acesso");
  const db = supabaseServico();
  const agora = new Date();
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();
  const em30 = new Date(Date.now() + 30 * 86400_000).toISOString();
  const ha24h = new Date(Date.now() - 86400_000).toISOString();

  const [{ data: clientes }, { data: notasMes }, { data: pagosMes }, { data: assinaturas }, { data: empresas }, { data: certs }, { data: conversas }, { data: avaliacoes }, { data: autorizadasTodas }] = await Promise.all([
    db.from("perfis").select("id, criado_em, bloqueado").eq("papel", "cliente"),
    db.from("notas").select("status, valor_centavos").gte("criada_em", inicioMes).neq("status", "rascunho"),
    db.from("pagamentos").select("valor_centavos, nota_id, assinatura_id").eq("status", "pago").gte("pago_em", inicioMes),
    db.from("assinaturas").select("plano_snapshot, status, usuario_id").in("status", ["ativa", "tolerancia", "inadimplente"]),
    db.from("empresas").select("id, dono_id, razao_social, nome_fantasia, email_avisos, telefone, etapas_concluidas, cadastro_atualizado_em, sem_cnpj, criado_em"),
    db.from("certificados_publicos").select("empresa_id, valido_ate").lte("valido_ate", em30),
    db.from("conversas").select("custo_ia_microdolares").gte("atualizada_em", inicioMes),
    db.from("avaliacoes").select("estrelas, texto, criada_em, nota_id").gte("criada_em", new Date(Date.now() - 30 * 86400_000).toISOString()),
    db.from("notas").select("empresa_id").eq("status", "autorizada"),
  ]);
  const { data: comCertificado } = await db.from("certificados_publicos").select("empresa_id");

  const ativos = (clientes ?? []).filter((c) => !c.bloqueado).length;
  const novos = (clientes ?? []).filter((c) => c.criado_em >= inicioMes).length;
  const autorizadas = (notasMes ?? []).filter((n) => n.status === "autorizada");
  const rejeitadas = (notasMes ?? []).filter((n) => n.status === "rejeitada").length;
  const receitaAvulsa = (pagosMes ?? []).filter((p) => p.nota_id).reduce((s, p) => s + Number(p.valor_centavos), 0);
  const mrr = (assinaturas ?? []).filter((a) => a.status !== "inadimplente").reduce((s, a) => s + (a.plano_snapshot as Plano).precoMensalCentavos, 0);
  const inadimplentes = (assinaturas ?? []).filter((a) => a.status === "inadimplente").length;
  const custoIa = (conversas ?? []).reduce((s, c) => s + Number(c.custo_ia_microdolares), 0) / 1e6;
  const notasPorEmpresa = new Set((autorizadasTodas ?? []).map((n) => n.empresa_id));
  const funil = {
    cadastrou: (empresas ?? []).length,
    certificado: (comCertificado ?? []).length,
    primeiraNota: notasPorEmpresa.size,
    pagou: new Set((pagosMes ?? []).map((p) => p.nota_id)).size,
    assinante: (assinaturas ?? []).length,
  };
  const semCnpj = (empresas ?? []).filter((e) => e.sem_cnpj).sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1));
  const incompletos = (empresas ?? []).filter((e) => !e.sem_cnpj && !e.etapas_concluidas.includes("regime_aliquotas") && e.cadastro_atualizado_em < ha24h && !notasPorEmpresa.has(e.id));
  const ruins = (avaliacoes ?? []).filter((a) => a.estrelas <= 2);
  const media = (avaliacoes ?? []).length ? (avaliacoes ?? []).reduce((s, a) => s + a.estrelas, 0) / (avaliacoes ?? []).length : null;

  return (
    <>
      <h1>Visão geral</h1>
      <div className="grade">
        <Indicador titulo="Clientes ativos" valor={String(ativos)} detalhe={`${novos} novos no mês`} />
        <Indicador titulo="Receita do mês (avulsas)" valor={formatarBRL(receitaAvulsa)} detalhe={`Recorrente mensal: ${formatarBRL(mrr)}`} />
        <Indicador titulo="Notas emitidas no mês" valor={String(autorizadas.length)} detalhe={`${formatarBRL(autorizadas.reduce((s, n) => s + Number(n.valor_centavos ?? 0), 0))} emitidos · ${rejeitadas} rejeitadas`} />
        <Indicador titulo="Custo de IA no mês" valor={`US$ ${custoIa.toFixed(2)}`} detalhe={cfg.ia_limite_mensal_usd > 0 ? `limite US$ ${cfg.ia_limite_mensal_usd}` : "sem limite definido"} />
        <Indicador titulo="Satisfação (30 dias)" valor={media ? `${media.toFixed(1)} ★` : "—"} detalhe={`${(avaliacoes ?? []).length} avaliações`} />
        <Indicador titulo="Inadimplentes" valor={String(inadimplentes)} detalhe="assinaturas com renovação falhando" />
      </div>
      <div className="cartao">
        <h3>Funil</h3>
        <table><tbody>
          <tr><td>Cadastraram empresa</td><td>{funil.cadastrou}</td></tr>
          <tr><td>Enviaram certificado</td><td>{funil.certificado}</td></tr>
          <tr><td>Emitiram a primeira nota</td><td>{funil.primeiraNota}</td></tr>
          <tr><td>Pagaram no mês</td><td>{funil.pagou}</td></tr>
          <tr><td>Assinantes</td><td>{funil.assinante}</td></tr>
        </tbody></table>
      </div>
      <div className="cartao">
        <h3>Cadastros parados há mais de 24 horas ({incompletos.length})</h3>
        {incompletos.length === 0 ? <p className="suave">Nenhum.</p> : (
          <table><thead><tr><th>Empresa</th><th>Falta</th><th>Contato</th></tr></thead><tbody>
            {incompletos.map((e) => (
              <tr key={e.id}>
                <td><Link href={`/admin/clientes/${e.dono_id}`}>{e.razao_social}</Link></td>
                <td>{[!e.etapas_concluidas.includes("regime_aliquotas") && "impostos", !e.etapas_concluidas.includes("certificado") && "certificado"].filter(Boolean).join(", ")}</td>
                <td>{e.telefone && linkWhatsapp(e.telefone) && <a href={linkWhatsapp(e.telefone)!} target="_blank">WhatsApp</a>} {e.email_avisos && <a href={`mailto:${e.email_avisos}`}>E-mail</a>}</td>
              </tr>
            ))}
          </tbody></table>
        )}
      </div>
      <div className="cartao">
        <h3>Autônomos sem CNPJ: oferecer abertura de empresa ({semCnpj.length})</h3>
        {semCnpj.length === 0 ? <p className="suave">Nenhum.</p> : (<>
          <table><thead><tr><th>Nome</th><th>Atividade</th><th>Contato</th></tr></thead><tbody>
            {semCnpj.slice(0, 10).map((e) => (
              <tr key={e.id}>
                <td><Link href={`/admin/clientes/${e.dono_id}`}>{e.razao_social}</Link><div className="suave" style={{ fontSize: ".8rem" }}>desde {new Date(e.criado_em).toLocaleDateString("pt-BR")}</div></td>
                <td>{e.nome_fantasia ?? "—"}</td>
                <td>{e.telefone && linkWhatsapp(e.telefone) && <a href={linkWhatsapp(e.telefone, `Olá, ${e.razao_social.split(" ")[0]}! Vi que você usa o ${cfg.nome_produto} para acompanhar seu caixa. Quer ajuda para abrir seu CNPJ e poder emitir nota fiscal?`)!} target="_blank">WhatsApp</a>} {e.email_avisos && <a href={`mailto:${e.email_avisos}`}>E-mail</a>}</td>
              </tr>
            ))}
          </tbody></table>
          {semCnpj.length > 10 && <p><Link href="/admin/clientes?sem_cnpj=1">Ver todos</Link></p>}
        </>)}
      </div>
      <div className="cartao">
        <h3>Certificados vencendo em 30 dias ({(certs ?? []).length})</h3>
        {(certs ?? []).map((c) => <div key={c.empresa_id}>{(empresas ?? []).find((e) => e.id === c.empresa_id)?.razao_social} · {new Date(c.valido_ate).toLocaleDateString("pt-BR")}</div>)}
      </div>
      <div className="cartao">
        <h3>Avaliações de 1 ou 2 estrelas ({ruins.length})</h3>
        {ruins.map((a, i) => <p key={i}>{"★".repeat(a.estrelas)} {a.texto ?? <span className="suave">sem comentário</span>} <span className="suave">· {new Date(a.criada_em).toLocaleDateString("pt-BR")}</span></p>)}
      </div>
    </>
  );
}

function Indicador({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) {
  return <div className="cartao"><div className="suave">{titulo}</div><div className="numero">{valor}</div><div className="suave" style={{ fontSize: ".85rem" }}>{detalhe}</div></div>;
}
