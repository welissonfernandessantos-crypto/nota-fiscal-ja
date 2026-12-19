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

export interface Pagador {
  nome: string;
  email: string | null;
  documento: string | null;
}

export interface EventoPagamento {
  /** Id do pagamento no gateway (pode ser diferente do Pix original, ex.: pago com cartão). */
  gatewayId: string;
  /** Nosso id de pagamento, quando o gateway devolve a referência externa. */
  pagamentoId?: string;
  /** Valor efetivamente pago, para conferir com o valor cobrado. */
  valorCentavos?: number;
  metodo?: "pix" | "cartao" | "boleto";
  status: "pago" | "recusado" | "expirado" | "estornado" | "pendente";
}

export interface GatewayPagamento {
  nome: string;
  criarPix(p: { pagamentoId: string; valorCentavos: number; descricao: string; pagador: Pagador }): Promise<CobrancaPix>;
  /**
   * Página de pagamento com cartão hospedada pelo gateway (o cartão nunca passa pelo nosso servidor).
   * Devolve o endereço para onde o cliente é levado. Opcional: o simulado não tem.
   */
  criarCheckoutCartao?(p: { pagamentoId: string; valorCentavos: number; descricao: string; pagador: Pagador; urlRetorno: string }): Promise<{ url: string }>;
  /** Valida a assinatura do webhook e devolve o evento, ou null se não for confiável. */
  lerWebhook(req: Request): Promise<EventoPagamento | null>;
}
