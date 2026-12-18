import Link from "next/link";
import { avisoCertificado, formatarCnpj } from "@nfj/core";
import { ApagarCertificado, ExcluirConta, Sair } from "@/components/AcoesConta";
import { Convidar } from "@/components/Convidar";
import { empresaAtual } from "@/lib/empresas";
import { exigirUsuario } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

const REGIMES: Record<string, string> = { mei: "MEI", simples: "Simples Nacional", presumido: "Lucro Presumido", real: "Lucro Real" };

export default async function Conta() {
  const perfil = await exigirUsuario();
  const { atual: e, todas } = await empresaAtual();
  if (!e) return null;
  const sb = await supabaseDoUsuario();
  const { data: cert } = await sb.from("certificados_publicos").select("*").eq("empresa_id", e.id).maybeSingle();
  const { data: assinatura } = await sb.from("assinaturas").select("plano_snapshot, status, ciclo_fim, notas_usadas_ciclo").eq("usuario_id", perfil.id).in("status", ["ativa", "tolerancia"]).maybeSingle();
  const { count: convidados } = await sb.from("convites").select("id", { count: "exact", head: true }).eq("convidado_por", perfil.id).neq("status", "enviado").neq("status", "link_aberto");
  const aviso = cert ? avisoCertificado(cert.valido_ate) : null;

  return (
    <>
      <h1>Conta</h1>
      <div className="cartao">
        <h3>Empresa</h3>
        <p><strong>{e.razao_social}</strong><br /><span className="suave">{formatarCnpj(e.cnpj)} · {e.regime ? REGIMES[e.regime] : "regime não informado"}{e.aliquota_iss != null ? ` · ISS ${Number(e.aliquota_iss).toFixed(2)}%` : ""}</span></p>
        <p className="suave">Avisos vão para: {e.email_avisos ?? <span className="erro">e-mail de avisos não informado (usando o do login)</span>}</p>
        <Link href="/cadastro" className="botao botao-secundario">Editar cadastro</Link>
        {todas.length > 1 && <p className="suave">Você tem {todas.length} empresas nesta conta.</p>}
      </div>
      <div className="cartao">
        <h3>Certificado digital</h3>
        {cert ? (
          <>
            <p>{cert.titular}<br /><span className={aviso && aviso.dias <= 30 ? "erro" : "suave"}>Válido até {new Date(cert.valido_ate).toLocaleDateString("pt-BR")}{aviso && aviso.dias <= 30 ? ` (vence em ${aviso.dias} dias)` : ""}</span></p>
            <ApagarCertificado empresaId={e.id} />
          </>
        ) : <p>Nenhum certificado enviado. <Link href="/cadastro">Enviar agora</Link></p>}
      </div>
      <div className="cartao">
        <h3>Plano</h3>
        {assinatura ? (
          <p>{(assinatura.plano_snapshot as { nome: string }).nome} · {assinatura.notas_usadas_ciclo}/{(assinatura.plano_snapshot as { notasIncluidas: number }).notasIncluidas} notas neste ciclo · renova em {new Date(assinatura.ciclo_fim).toLocaleDateString("pt-BR")}</p>
        ) : (
          <p>Pagando por nota.{perfil.notas_gratis_restantes > 0 ? ` Restam ${perfil.notas_gratis_restantes} notas grátis.` : ""}{perfil.creditos_indicacao > 0 ? ` Você tem ${perfil.creditos_indicacao} notas ganhas por indicação.` : ""}</p>
        )}
        <p className="suave" style={{ fontSize: ".85rem" }}>Assinatura de planos: disponível quando o gateway de pagamento for conectado.</p>
      </div>
      <div className="cartao">
        <h3>Convidar</h3>
        <p className="suave">Convide outras empresas.{(convidados ?? 0) > 0 ? ` ${convidados} convidado(s) já se cadastraram.` : ""}</p>
        <Convidar />
      </div>
      <div style={{ display: "flex", gap: ".5rem", justifyContent: "space-between" }}>
        <Sair />
        <ExcluirConta />
      </div>
    </>
  );
}
