/**
 * Modo demonstração (NEXT_PUBLIC_MODO_DEMO=1): permite testar o fluxo inteiro sem chave da IA,
 * sem certificado e sem gateway. A IA vira um assistente por regras (se não houver chave cadastrada),
 * a emissão devolve uma nota simulada, sem valor fiscal, e dá para entrar como visitante.
 * Nunca ligue em produção.
 */
export function modoDemo(): boolean {
  return process.env.NEXT_PUBLIC_MODO_DEMO === "1";
}
