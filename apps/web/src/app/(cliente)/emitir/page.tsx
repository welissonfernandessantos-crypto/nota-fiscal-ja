import Link from "next/link";
import { linkWhatsapp } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { lerConfiguracao } from "@/lib/configuracao";
import { Chat } from "./Chat";

export const dynamic = "force-dynamic";

export default async function Emitir() {
  const { atual } = await empresaAtual();
  const cfg = await lerConfiguracao();
  if (!atual) return null;
  if (atual.sem_cnpj) return <SemCnpj produto={cfg.nome_produto} whatsapp={cfg.suporte_whatsapp} email={cfg.suporte_email} />;
  return <Chat empresaId={atual.id} pagamentoSimulado={cfg.gateway_pagamento === "simulado" && cfg.ambiente_emissao === "homologacao"} pagamentoCartao={cfg.gateway_pagamento === "mercadopago"} />;
}

/** Autônomo sem CNPJ: explica por que não dá para emitir e oferece ajuda para abrir a empresa. */
function SemCnpj({ produto, whatsapp, email }: { produto: string; whatsapp: string | null; email: string | null }) {
  const texto = `Olá! Uso o ${produto} e quero ajuda para abrir meu CNPJ e emitir nota fiscal.`;
  const zap = whatsapp ? linkWhatsapp(whatsapp, texto) : null;
  return (
    <div className="cartao" style={{ marginTop: "1rem" }}>
      <h1>Emitir nota fiscal</h1>
      <p>Para emitir nota fiscal é preciso ter <strong>CNPJ</strong>. Muitos clientes só contratam quem emite nota.</p>
      <p className="suave">A gente pode abrir sua empresa (MEI ou outro tipo) e te ajudar a escolher o melhor formato. Depois é só voltar aqui e emitir.</p>
      <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
        {zap && <a className="botao botao-principal" href={zap} target="_blank" rel="noreferrer">Quero abrir meu CNPJ</a>}
        {!zap && email && <a className="botao botao-principal" href={`mailto:${email}?subject=${encodeURIComponent("Quero abrir meu CNPJ")}&body=${encodeURIComponent(texto)}`}>Quero abrir meu CNPJ</a>}
        <Link className="botao botao-secundario" href="/extrato">Enviar extrato</Link>
      </div>
    </div>
  );
}
