"use client";
import { useEffect, useState } from "react";

export interface SituacaoPagamento {
  id: string;
  status: "pendente" | "pago" | "recusado" | "expirado" | "estornado" | "credito";
  nota: { id: string; status: string; chaveAcesso: string | null } | null;
  assinatura: boolean;
}

/**
 * Fica consultando o pagamento enquanto o cliente paga e avisa quando cair.
 * Também oferece pagar com cartão na página segura do gateway.
 */
export function AguardarPagamento({ pagamentoId, cartao, onMudou }: { pagamentoId: string; cartao: boolean; onMudou: (s: SituacaoPagamento) => void }) {
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    const t = setInterval(async () => {
      const r = await fetch(`/api/pagamentos/${pagamentoId}`, { cache: "no-store" }).catch(() => null);
      if (!ativo || !r?.ok) return;
      const s = (await r.json()) as SituacaoPagamento;
      if (s.status !== "pendente") { clearInterval(t); onMudou(s); }
    }, 4000);
    return () => { ativo = false; clearInterval(t); };
  }, [pagamentoId, onMudou]);

  async function pagarComCartao() {
    setErro(null); setAbrindo(true);
    try {
      const r = await fetch(`/api/pagamentos/${pagamentoId}/cartao`, { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro);
      window.location.href = j.url;
    } catch (e) {
      setErro((e as Error).message || "Não foi possível abrir o pagamento com cartão.");
      setAbrindo(false);
    }
  }

  return (
    <div style={{ marginTop: ".75rem" }}>
      <p className="suave" style={{ fontSize: ".85rem" }}>Aguardando o pagamento… esta tela atualiza sozinha.</p>
      {cartao && (
        <button className="botao botao-secundario" style={{ width: "100%" }} onClick={pagarComCartao} disabled={abrindo}>
          {abrindo ? "Abrindo…" : "Prefiro pagar com cartão de crédito"}
        </button>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
