"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { SituacaoPagamento } from "@/components/AguardarPagamento";

export function StatusPagamento({ pagamentoId }: { pagamentoId: string }) {
  const [s, setS] = useState<SituacaoPagamento | null>(null);
  const [tentativas, setTentativas] = useState(0);

  const consultar = useCallback(async () => {
    const r = await fetch(`/api/pagamentos/${pagamentoId}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setS(await r.json());
    setTentativas((n) => n + 1);
  }, [pagamentoId]);

  useEffect(() => {
    consultar();
  }, [consultar]);

  useEffect(() => {
    const aguardando = !s || s.status === "pendente" || (s.status === "pago" && s.nota && ["na_fila", "processando"].includes(s.nota.status));
    if (!aguardando || tentativas > 45) return; // ~3 minutos
    const t = setTimeout(consultar, 4000);
    return () => clearTimeout(t);
  }, [s, tentativas, consultar]);

  if (!s || s.status === "pendente") {
    return (
      <div className="cartao">
        <h3>Confirmando o pagamento…</h3>
        <p className="suave">Assim que o banco confirmar, esta tela atualiza sozinha. Pode levar alguns segundos.</p>
        {tentativas > 45 && <p>Ainda não recebemos a confirmação. Se o pagamento foi aprovado, ele aparece em <Link href="/notas">Minhas notas</Link> em instantes.</p>}
      </div>
    );
  }

  if (s.status === "pago") {
    if (s.assinatura) {
      return (
        <div className="cartao">
          <h3 className="ok">Plano ativo ✓</h3>
          <p>Pagamento confirmado. Suas notas do mês já estão liberadas.</p>
          <Link href="/emitir" className="botao botao-principal">Emitir nota</Link>
        </div>
      );
    }
    const autorizada = s.nota?.status === "autorizada";
    return (
      <div className="cartao">
        <h3 className="ok">Pagamento confirmado ✓</h3>
        {autorizada ? (
          <>
            <p>Sua nota foi emitida.</p>
            <p className="suave" style={{ wordBreak: "break-all" }}>Chave de acesso: {s.nota?.chaveAcesso}</p>
            {s.nota && <a className="botao botao-secundario" href={`/api/notas/${s.nota.id}/xml`}>Baixar XML</a>}
          </>
        ) : (
          <p>Sua nota está sendo enviada. Acompanhe em Minhas notas; você também recebe um aviso por e-mail.</p>
        )}
        <Link href="/notas" className="botao botao-principal" style={{ marginLeft: ".5rem" }}>Minhas notas</Link>
      </div>
    );
  }

  return (
    <div className="cartao">
      <h3 className="erro">{s.status === "recusado" ? "Pagamento recusado" : s.status === "estornado" ? "Pagamento estornado" : "Pagamento expirado"}</h3>
      <p>Nada foi cobrado. Volte e tente de novo, com Pix ou outro cartão.</p>
      <Link href={s.assinatura ? "/#precos" : "/emitir"} className="botao botao-principal">Tentar de novo</Link>
    </div>
  );
}
