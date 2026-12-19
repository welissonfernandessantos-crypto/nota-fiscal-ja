/** Texto padrão do convite. {nome} vira a saudação com o nome do convidado e {link} o link inteligente. */
export const TEXTO_CONVITE_PADRAO =
  "Olá{nome}! Estou usando o {produto} para emitir nota fiscal de um jeito fácil, só conversando com um assistente. " +
  "Baixe o aplicativo ou use direto pelo site, as 3 primeiras notas são grátis: {link}";

/**
 * Monta a mensagem pronta do convite. Usa o texto do painel quando houver; se ele estiver vazio,
 * usa o padrão. O link sempre vai na mensagem, mesmo que o texto do painel esqueça o {link}.
 */
export function textoConvite(opcoes: { modelo?: string | null; produto: string; link: string; nome?: string | null }): string {
  const modelo = opcoes.modelo?.trim() || TEXTO_CONVITE_PADRAO;
  const nome = opcoes.nome?.trim().split(/\s+/)[0];
  let texto = modelo
    .replaceAll("{produto}", opcoes.produto)
    .replaceAll("{nome}", nome ? `, ${nome}` : "");
  texto = texto.includes("{link}") ? texto.replaceAll("{link}", opcoes.link) : `${texto.trimEnd()} ${opcoes.link}`;
  return texto;
}
