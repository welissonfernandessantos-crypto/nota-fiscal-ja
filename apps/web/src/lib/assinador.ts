/** Chamadas ao serviço isolado de assinatura (services/signer). */
async function chamar<T>(rota: string, corpo: unknown): Promise<{ status: number; json: T }> {
  const url = process.env.SIGNER_URL;
  const token = process.env.SIGNER_TOKEN;
  if (!url || !token) throw new Error("SIGNER_URL e SIGNER_TOKEN não configurados");
  const r = await fetch(`${url}${rota}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(corpo),
    cache: "no-store",
  });
  return { status: r.status, json: (await r.json()) as T };
}

export type ResultadoEmissao =
  | { status: "autorizada"; chaveAcesso: string }
  | { status: "rejeitada"; erros: { codigo: string; descricao: string }[] }
  | { status: "na_fila"; motivo: string };

export const assinador = {
  enviarCertificado: (empresaId: string, pfxBase64: string, senha: string) =>
    chamar<{ titular?: string; validoAte?: string; erro?: string }>("/certificados", { empresaId, pfxBase64, senha }),
  emitir: (notaId: string) => chamar<ResultadoEmissao>("/emitir", { notaId }),
  municipio: (empresaId: string, codigoMunicipio: string, codigoServico?: string) =>
    chamar<{ convenio: { aderiu: boolean }; parametros: unknown }>("/municipio", { empresaId, codigoMunicipio, codigoServico }),
};
