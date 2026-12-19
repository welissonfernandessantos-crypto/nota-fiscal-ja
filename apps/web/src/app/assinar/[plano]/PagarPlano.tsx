"use client";
import { useCallback, useState } from "react";
import { AguardarPagamento, type SituacaoPagamento } from "@/components/AguardarPagamento";
import { formatarBRL } from "@nfj/core";

interface Pix { id: string; valorCentavos: number; copiaCola: string; qrCodeBase64: string | null; expiraEm: string }

export function PagarPlano({ planoId, simulado, cartao }: { planoId: string; simulado: boolean; cartao: boolean }) {
  const [pix, setPix] = useState<Pix | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pago, setPago] = useState(false);

  async function assinar() {
    setErro(null); setOcupado(true);
    try {
      const r = await fetch("/api/assinaturas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planoId }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro);
      setPix(j.pagamento);
    } catch (e) {
      setErro((e as Error).message || "Não foi possível gerar o Pix. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  const pagamentoMudou = useCallback((s: SituacaoPagamento) => {
    if (s.status === "pago") setPago(true);
    else { setPix(null); setErro("O pagamento não foi concluído. Tente de novo."); }
  }, []);

  async function simular() {
    if (!pix) return;
    setOcupado(true);
    const r = await fetch(`/api/pagamentos/${pix.id}/simular`, { method: "POST" });
    setOcupado(false);
    if (r.ok) setPago(true); else setErro("Não foi possível confirmar o pagamento.");
  }

  if (pago) {
    return (
      <div className="cartao">
        <h3>Plano ativo!</h3>
        <p>Pagamento confirmado. Suas notas do mês já estão liberadas.</p>
        <a href="/inicio" className="botao botao-principal">Continuar</a>
      </div>
    );
  }

  if (pix) {
    return (
      <div className="cartao">
        <h3>Pague {formatarBRL(pix.valorCentavos)} com Pix</h3>
        {pix.qrCodeBase64 && <img src={`data:image/png;base64,${pix.qrCodeBase64}`} alt="QR Code do Pix" style={{ width: 220, height: 220, display: "block", margin: "0 auto" }} />}
        <div className="campo"><label>Pix copia e cola</label><textarea readOnly rows={3} value={pix.copiaCola} onFocus={(e) => e.currentTarget.select()} /></div>
        <button className="botao botao-secundario" onClick={() => navigator.clipboard?.writeText(pix.copiaCola)}>Copiar código</button>
        <p className="suave" style={{ fontSize: ".85rem" }}>Assim que o pagamento cair, o plano é ativado sozinho.</p>
        {simulado && <button className="botao botao-principal" style={{ width: "100%" }} onClick={simular} disabled={ocupado}>{ocupado ? "Confirmando…" : "Simular pagamento (teste)"}</button>}
        {!simulado && <AguardarPagamento pagamentoId={pix.id} cartao={cartao} onMudou={pagamentoMudou} />}
        {erro && <p className="erro">{erro}</p>}
      </div>
    );
  }

  return (
    <div>
      <button className="botao botao-principal" style={{ width: "100%" }} onClick={assinar} disabled={ocupado}>{ocupado ? "Gerando Pix…" : "Assinar com Pix"}</button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
