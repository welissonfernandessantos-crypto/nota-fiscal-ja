import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { supabaseServico } from "./supabase/servidor";

/**
 * Chaves de API cadastradas pelo administrador no painel (IA, gateway de pagamento, e-mail).
 * Ficam no banco cifradas com APP_SECRETS_KEY; nunca no código.
 */
function chave(): Buffer {
  const k = Buffer.from(process.env.APP_SECRETS_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("APP_SECRETS_KEY precisa ter 32 bytes em base64");
  return k;
}

export function cifrarSegredo(valor: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(), iv);
  const dados = Buffer.concat([c.update(valor, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), dados]).toString("base64");
}

export function decifrarSegredo(b64: string): string {
  const b = Buffer.from(b64, "base64");
  const d = createDecipheriv("aes-256-gcm", chave(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

export type NomeSegredo = "anthropic_api_key" | "gateway_api_key" | "gateway_webhook_token" | "email_api_key";

export async function lerSegredo(nome: NomeSegredo): Promise<string | null> {
  const { data } = await supabaseServico().from("segredos_plataforma").select("valor_cifrado").eq("nome", nome).maybeSingle();
  return data ? decifrarSegredo(data.valor_cifrado) : null;
}

export async function gravarSegredo(nome: NomeSegredo, valor: string, adminId: string): Promise<void> {
  await supabaseServico().from("segredos_plataforma").upsert({ nome, valor_cifrado: cifrarSegredo(valor), atualizado_em: new Date().toISOString(), atualizado_por: adminId });
}
