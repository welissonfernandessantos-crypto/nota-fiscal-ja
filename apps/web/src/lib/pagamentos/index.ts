import type { ConfiguracaoPlataforma } from "../configuracao";
import type { GatewayPagamento } from "./gateway";
import { gatewayMercadoPago } from "./mercadopago";
import { gatewaySimulado } from "./simulado";

export function gatewayAtual(config: ConfiguracaoPlataforma): GatewayPagamento {
  switch (config.gateway_pagamento) {
    case "simulado":
      return gatewaySimulado;
    case "mercadopago":
      return gatewayMercadoPago;
    default:
      throw new Error(`Gateway "${config.gateway_pagamento}" ainda não implementado. Use "mercadopago" ou "simulado".`);
  }
}

export { urlSite } from "./url";
export type { GatewayPagamento } from "./gateway";
