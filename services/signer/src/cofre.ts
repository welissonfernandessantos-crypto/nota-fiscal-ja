import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Criptografia em envelope dos certificados A1.
 * Cada certificado tem sua própria chave de dados (AES-256-GCM), e essa chave é
 * "embrulhada" pela chave mestra. Em produção a chave mestra fica num KMS do provedor
 * de nuvem; aqui ela vem de CERT_MASTER_KEY, que só este serviço conhece.
 */
export interface Cofre {
  embrulhar(chaveDados: Buffer): Promise<string>;
  desembrulhar(embrulhada: string): Promise<Buffer>;
}

function cifrar(chave: Buffer, dados: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const cifrado = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), cifrado]).toString("base64");
}

function decifrar(chave: Buffer, b64: string): Buffer {
  const buf = Buffer.from(b64, "base64");
  const d = createDecipheriv("aes-256-gcm", chave, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
}

export function cofreLocal(chaveMestraBase64: string): Cofre {
  const mestra = Buffer.from(chaveMestraBase64, "base64");
  if (mestra.length !== 32) throw new Error("CERT_MASTER_KEY precisa ter 32 bytes em base64");
  return {
    embrulhar: async (k) => cifrar(mestra, k),
    desembrulhar: async (e) => decifrar(mestra, e),
  };
}

export interface CertificadoCifrado {
  pfxCifrado: string;
  senhaCifrada: string;
  chaveDadosEmbrulhada: string;
}

export async function cifrarCertificado(cofre: Cofre, pfx: Buffer, senha: string): Promise<CertificadoCifrado> {
  const chaveDados = randomBytes(32);
  return {
    pfxCifrado: cifrar(chaveDados, pfx),
    senhaCifrada: cifrar(chaveDados, Buffer.from(senha, "utf8")),
    chaveDadosEmbrulhada: await cofre.embrulhar(chaveDados),
  };
}

export async function decifrarCertificado(cofre: Cofre, c: CertificadoCifrado): Promise<{ pfx: Buffer; senha: string }> {
  const chaveDados = await cofre.desembrulhar(c.chaveDadosEmbrulhada);
  return { pfx: decifrar(chaveDados, c.pfxCifrado), senha: decifrar(chaveDados, c.senhaCifrada).toString("utf8") };
}
