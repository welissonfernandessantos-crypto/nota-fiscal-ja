import type { ConfiguracaoPlataforma } from "../configuracao";
import type { GatewayPagamento } from "./gateway";
import { gatewaySimulado } from "./simulado";

export function gatewayAtual(config: ConfiguracaoPlataforma): GatewayPagamento {
  switch (config.gateway_pagamento) {
    case "simulado":
      return gatewaySimulado;
    default:
      // Os adaptadores de Asaas, Mercado Pago e Pagar.me entram quando o Well escolher o gateway.
      throw new Error(`Gateway "${config.gateway_pagamento}" ainda não implementado. Use "simulado" para testes.`);
  }
}

export type { GatewayPagamento } from "./gateway";
