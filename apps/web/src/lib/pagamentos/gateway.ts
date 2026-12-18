/**
 * Interface comum dos gateways de pagamento. O administrador escolhe o gateway no painel
 * (Asaas, Mercado Pago ou Pagar.me) e cadastra a chave de API dele; o dinheiro cai direto
 * na conta do administrador. Cartão é sempre tokenizado pelo gateway, nunca passa pelo nosso servidor.
 */
export interface CobrancaPix {
  gatewayId: string;
  copiaCola: string;
  qrCodeBase64: string | null;
  expiraEm: Date;
}

export interface EventoPagamento {
  gatewayId: string;
  status: "pago" | "recusado" | "expirado" | "estornado";
}

export interface GatewayPagamento {
  nome: string;
  criarPix(p: { pagamentoId: string; valorCentavos: number; descricao: string; pagador: { nome: string; email: string | null; documento: string | null } }): Promise<CobrancaPix>;
  /** Valida a assinatura do webhook e devolve o evento, ou null se não for confiável. */
  lerWebhook(req: Request): Promise<EventoPagamento | null>;
}
