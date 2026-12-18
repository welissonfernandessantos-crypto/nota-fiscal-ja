import type { GatewayPagamento } from "./gateway";

/**
 * Gateway de testes: gera um Pix de mentira e permite marcar como pago pelo próprio app.
 * Só funciona com a emissão em homologação; serve para testar o fluxo inteiro antes
 * de o administrador conectar o gateway real.
 */
export const gatewaySimulado: GatewayPagamento = {
  nome: "simulado",
  async criarPix({ pagamentoId, valorCentavos }) {
    return {
      gatewayId: `sim_${pagamentoId}`,
      copiaCola: `00020126SIMULADO-NOTA-FISCAL-JA-${pagamentoId}-${valorCentavos}6304TEST`,
      qrCodeBase64: null,
      expiraEm: new Date(Date.now() + 30 * 60_000),
    };
  },
  async lerWebhook() {
    return null;
  },
};
