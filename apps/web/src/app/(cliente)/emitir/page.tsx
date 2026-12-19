import { empresaAtual } from "@/lib/empresas";
import { lerConfiguracao } from "@/lib/configuracao";
import { Chat } from "./Chat";

export const dynamic = "force-dynamic";

export default async function Emitir() {
  const { atual } = await empresaAtual();
  const cfg = await lerConfiguracao();
  if (!atual) return null;
  return <Chat empresaId={atual.id} pagamentoSimulado={cfg.gateway_pagamento === "simulado" && cfg.ambiente_emissao === "homologacao"} pagamentoCartao={cfg.gateway_pagamento === "mercadopago"} />;
}
