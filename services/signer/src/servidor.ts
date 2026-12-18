import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { cnpjValido, somenteDigitos } from "@nfj/core";
import { abrirPfx, ClienteSistemaNacional, type Ambiente } from "@nfj/nfse";
import { cifrarCertificado, cofreLocal, decifrarCertificado } from "./cofre";
import { emitirNota } from "./emissao";

/**
 * Serviço de assinatura: o único processo que consegue abrir os certificados A1.
 * Roda separado do site, sem acesso público, e só aceita chamadas do servidor do site
 * com o token SIGNER_TOKEN.
 */
function env(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável de ambiente ${nome} não definida`);
  return v;
}

const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const cofre = cofreLocal(env("CERT_MASTER_KEY"));
const token = Buffer.from(env("SIGNER_TOKEN"));

function autorizado(req: http.IncomingMessage): boolean {
  const h = Buffer.from(String(req.headers.authorization ?? "").replace(/^Bearer /, ""));
  return h.length === token.length && timingSafeEqual(h, token);
}

async function lerCorpo(req: http.IncomingMessage, limite = 64 * 1024): Promise<unknown> {
  const partes: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    total += (c as Buffer).length;
    if (total > limite) throw new Error("Corpo da requisição grande demais");
    partes.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(partes).toString("utf8") || "{}");
}

function responder(res: http.ServerResponse, status: number, corpo: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(corpo));
}

const EnviarCertificado = z.object({ empresaId: z.string().uuid(), pfxBase64: z.string().min(10), senha: z.string() });
const Emitir = z.object({ notaId: z.string().uuid() });
const Municipio = z.object({ empresaId: z.string().uuid(), codigoMunicipio: z.string().length(7), codigoServico: z.string().optional() });

const rotas: Record<string, (corpo: unknown) => Promise<[number, unknown]>> = {
  "/certificados": async (corpo) => {
    const { empresaId, pfxBase64, senha } = EnviarCertificado.parse(corpo);
    const { data: empresa } = await db.from("empresas").select("id, cnpj").eq("id", empresaId).single();
    if (!empresa) return [404, { erro: "Empresa não encontrada" }];
    const pfx = Buffer.from(pfxBase64, "base64");
    let a1;
    try {
      a1 = abrirPfx(pfx, senha);
    } catch {
      return [422, { erro: "Não foi possível abrir o certificado. Confira o arquivo .pfx e a senha." }];
    }
    if (a1.validoAte < new Date()) return [422, { erro: "Este certificado está vencido." }];
    if (a1.cnpj && cnpjValido(a1.cnpj) && somenteDigitos(empresa.cnpj).slice(0, 8) !== a1.cnpj.slice(0, 8)) {
      return [422, { erro: "O certificado é de outro CNPJ." }];
    }
    const c = await cifrarCertificado(cofre, pfx, senha);
    const { error } = await db.from("certificados").upsert({
      empresa_id: empresaId,
      pfx_cifrado: c.pfxCifrado,
      senha_cifrada: c.senhaCifrada,
      chave_dados_embrulhada: c.chaveDadosEmbrulhada,
      titular: a1.titular,
      cnpj_certificado: a1.cnpj,
      valido_de: a1.validoDe.toISOString(),
      valido_ate: a1.validoAte.toISOString(),
      enviado_em: new Date().toISOString(),
    });
    if (error) throw error;
    return [200, { titular: a1.titular, validoAte: a1.validoAte.toISOString() }];
  },
  "/emitir": async (corpo) => {
    const { notaId } = Emitir.parse(corpo);
    return [200, await emitirNota(db, cofre, notaId)];
  },
  "/municipio": async (corpo) => {
    // Consulta adesão do município e parâmetros do serviço usando o certificado da empresa.
    const { empresaId, codigoMunicipio, codigoServico } = Municipio.parse(corpo);
    const { data: cert } = await db.from("certificados").select("*").eq("empresa_id", empresaId).single();
    if (!cert) return [409, { erro: "Certificado ainda não enviado" }];
    const { data: config } = await db.from("configuracao_plataforma").select("ambiente_emissao, urls_sistema_nacional").eq("id", 1).single();
    const { pfx, senha } = await decifrarCertificado(cofre, { pfxCifrado: cert.pfx_cifrado, senhaCifrada: cert.senha_cifrada, chaveDadosEmbrulhada: cert.chave_dados_embrulhada });
    await db.from("usos_certificado").insert({ empresa_id: empresaId, finalidade: "parametros_municipais" });
    const cli = new ClienteSistemaNacional({ pfx, senha, ambiente: config?.ambiente_emissao as Ambiente, urls: config?.urls_sistema_nacional ?? undefined });
    const convenio = await cli.convenioMunicipio(codigoMunicipio);
    const parametros = codigoServico ? await cli.parametrosMunicipais(codigoMunicipio, codigoServico) : null;
    return [200, { convenio, parametros }];
  },
};

const servidor = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/saude") return responder(res, 200, { ok: true });
  if (!autorizado(req)) return responder(res, 401, { erro: "Não autorizado" });
  const rota = req.method === "POST" ? rotas[req.url ?? ""] : undefined;
  if (!rota) return responder(res, 404, { erro: "Rota não encontrada" });
  try {
    const corpo = await lerCorpo(req, req.url === "/certificados" ? 256 * 1024 : 64 * 1024);
    const [status, json] = await rota(corpo);
    responder(res, status, json);
  } catch (e) {
    if (e instanceof z.ZodError) return responder(res, 400, { erro: "Dados inválidos", detalhes: e.issues });
    console.error("[signer]", req.url, (e as Error).message);
    responder(res, 500, { erro: "Erro interno no serviço de assinatura" });
  }
});

const porta = Number(process.env.PORT ?? 8787);
servidor.listen(porta, () => console.log(`Serviço de assinatura ouvindo na porta ${porta}`));
