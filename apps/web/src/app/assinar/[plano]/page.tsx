import Link from "next/link";
import { redirect } from "next/navigation";
import { formatarBRL } from "@nfj/core";
import { Logo } from "@/components/Logo";
import { planoPorId } from "@/lib/assinaturas";
import { lerConfiguracao } from "@/lib/configuracao";
import { usuarioAtual } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";
import { PagarPlano } from "./PagarPlano";

export const dynamic = "force-dynamic";

export default async function Assinar({ params }: { params: Promise<{ plano: string }> }) {
  const { plano: planoId } = await params;
  const plano = await planoPorId(planoId);
  // Plano renomeado, desativado ou link antigo: mostra os planos em vez de "página não encontrada".
  if (!plano) redirect("/#precos");
  const u = await usuarioAtual();
  if (!u) redirect(`/entrar?proximo=${encodeURIComponent(`/assinar/${planoId}`)}`);
  const cfg = await lerConfiguracao();
  const { data: vigente } = await supabaseServico().from("assinaturas").select("plano_snapshot").eq("usuario_id", u.perfil.id).in("status", ["ativa", "tolerancia"]).limit(1).maybeSingle();

  return (
    <main className="container" style={{ maxWidth: 520, paddingTop: "2.5rem", paddingBottom: "3rem" }}>
      <Link href="/" className="marca" style={{ color: "var(--azul)" }}><Logo tamanho={40} /></Link>
      <h1 style={{ marginTop: "1rem" }}>Plano {plano.nome}</h1>
      <div className="cartao">
        <div className="numero">{formatarBRL(plano.precoMensalCentavos)}<span className="suave" style={{ fontSize: "1rem", fontWeight: 400 }}> por mês</span></div>
        <ul>
          <li>Até {plano.notasIncluidas} notas por mês</li>
          {plano.maxCnpjs > 1 && <li>Até {plano.maxCnpjs} CNPJs</li>}
          <li>Nota extra: {formatarBRL(plano.excedenteCentavos)}</li>
          <li>Renova a cada mês; você pode cancelar quando quiser</li>
        </ul>
      </div>
      {vigente ? (
        <div className="cartao">
          <p>Você já tem o plano <strong>{(vigente.plano_snapshot as { nome: string }).nome}</strong> ativo.</p>
          <Link href="/conta" className="botao botao-secundario">Ver minha conta</Link>
        </div>
      ) : (
        <PagarPlano planoId={plano.id} simulado={cfg.gateway_pagamento === "simulado" && cfg.ambiente_emissao === "homologacao"} cartao={cfg.gateway_pagamento === "mercadopago"} />
      )}
    </main>
  );
}
