import https from "node:https";
import type { Ambiente } from "./dps";
import { gunzipBase64, gzipBase64 } from "./compactacao";

/**
 * Cliente das APIs do Sistema Nacional NFS-e (SEFIN Nacional e ADN).
 * Autenticação por TLS mútuo com o certificado A1 do próprio contribuinte.
 * As URLs vêm da configuração do administrador; estas são só os valores iniciais
 * publicados na documentação do gov.br e devem ser conferidas no primeiro teste.
 */
export const URLS_PADRAO: Record<Ambiente, { sefin: string; adn: string }> = {
  homologacao: {
    sefin: "https://sefin.producaorestrita.nfse.gov.br/SefinNacional",
    adn: "https://adn.producaorestrita.nfse.gov.br",
  },
  producao: {
    sefin: "https://sefin.nfse.gov.br/SefinNacional",
    adn: "https://adn.nfse.gov.br",
  },
};

export interface ErroSistemaNacional {
  codigo: string;
  descricao: string;
  complemento?: string;
}

export type ResultadoEmissao =
  | { ok: true; chaveAcesso: string; idDps: string; nfseXml: string; alertas: ErroSistemaNacional[] }
  | { ok: false; status: number; erros: ErroSistemaNacional[] };

export interface OpcoesCliente {
  pfx: Buffer;
  senha: string;
  ambiente: Ambiente;
  urls?: { sefin: string; adn: string };
  timeoutMs?: number;
}

interface RespostaHttp { status: number; corpo: Buffer; tipo: string }

export class ClienteSistemaNacional {
  private readonly agent: https.Agent;
  private readonly urls: { sefin: string; adn: string };
  private readonly timeoutMs: number;

  constructor(op: OpcoesCliente) {
    this.agent = new https.Agent({ pfx: op.pfx, passphrase: op.senha, keepAlive: false });
    this.urls = op.urls ?? URLS_PADRAO[op.ambiente];
    this.timeoutMs = op.timeoutMs ?? 30_000;
  }

  private requisicao(metodo: "GET" | "POST", url: string, corpo?: unknown): Promise<RespostaHttp> {
    return new Promise((resolve, reject) => {
      const dados = corpo === undefined ? undefined : Buffer.from(JSON.stringify(corpo));
      const req = https.request(
        url,
        {
          method: metodo,
          agent: this.agent,
          timeout: this.timeoutMs,
          headers: { Accept: "application/json", ...(dados ? { "Content-Type": "application/json", "Content-Length": dados.length } : {}) },
        },
        (res) => {
          const partes: Buffer[] = [];
          res.on("data", (c: Buffer) => partes.push(c));
          res.on("end", () => resolve({ status: res.statusCode ?? 0, corpo: Buffer.concat(partes), tipo: String(res.headers["content-type"] ?? "") }));
        },
      );
      req.on("timeout", () => req.destroy(new Error("Tempo esgotado ao falar com o Sistema Nacional NFS-e")));
      req.on("error", reject);
      if (dados) req.write(dados);
      req.end();
    });
  }

  /** Envia a DPS já assinada e recebe a NFS-e (processamento síncrono). */
  async emitir(dpsAssinada: string): Promise<ResultadoEmissao> {
    const r = await this.requisicao("POST", `${this.urls.sefin}/nfse`, { dpsXmlGZipB64: gzipBase64(dpsAssinada) });
    const json = lerJson(r.corpo);
    if (r.status >= 200 && r.status < 300 && json?.chaveAcesso && json?.nfseXmlGZipB64) {
      return { ok: true, chaveAcesso: json.chaveAcesso, idDps: json.idDps ?? "", nfseXml: gunzipBase64(json.nfseXmlGZipB64), alertas: normalizarErros(json.alertas) };
    }
    return { ok: false, status: r.status, erros: normalizarErros(json?.erros ?? json?.erro) };
  }

  async consultarNfse(chaveAcesso: string): Promise<string | null> {
    const r = await this.requisicao("GET", `${this.urls.sefin}/nfse/${encodeURIComponent(chaveAcesso)}`);
    const json = lerJson(r.corpo);
    return json?.nfseXmlGZipB64 ? gunzipBase64(json.nfseXmlGZipB64) : null;
  }

  /** Registra um evento (ex.: cancelamento) já assinado. */
  async registrarEvento(chaveAcesso: string, pedidoAssinado: string): Promise<{ ok: boolean; status: number; eventoXml?: string; erros: ErroSistemaNacional[] }> {
    const r = await this.requisicao("POST", `${this.urls.sefin}/nfse/${encodeURIComponent(chaveAcesso)}/eventos`, { pedidoRegistroEventoXmlGZipB64: gzipBase64(pedidoAssinado) });
    const json = lerJson(r.corpo);
    const ok = r.status >= 200 && r.status < 300 && !!json?.eventoXmlGZipB64;
    return { ok, status: r.status, eventoXml: ok ? gunzipBase64(json.eventoXmlGZipB64) : undefined, erros: normalizarErros(json?.erros ?? json?.erro) };
  }

  /** PDF do DANFSe gerado pelo próprio Sistema Nacional. */
  async baixarDanfse(chaveAcesso: string): Promise<Buffer | null> {
    const r = await this.requisicao("GET", `${this.urls.adn}/danfse/${encodeURIComponent(chaveAcesso)}`);
    return r.status === 200 && r.tipo.includes("pdf") ? r.corpo : null;
  }

  /** Alíquota e regras do município para um código de serviço (usado para sugerir a alíquota). */
  async parametrosMunicipais(codigoMunicipio: string, codigoServico: string, competencia?: string): Promise<unknown> {
    const q = competencia ? `/${encodeURIComponent(competencia)}` : "";
    const r = await this.requisicao("GET", `${this.urls.sefin}/parametros_municipais/${codigoMunicipio}/${codigoServico}${q}`);
    return lerJson(r.corpo);
  }

  async convenioMunicipio(codigoMunicipio: string): Promise<{ aderiu: boolean; bruto: unknown }> {
    const r = await this.requisicao("GET", `${this.urls.sefin}/parametros_municipais/${codigoMunicipio}/convenio`);
    const json = lerJson(r.corpo);
    return { aderiu: r.status === 200 && !!json, bruto: json };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lerJson(b: Buffer): any {
  try {
    return JSON.parse(b.toString("utf8"));
  } catch {
    return null;
  }
}

function normalizarErros(v: unknown): ErroSistemaNacional[] {
  const lista = Array.isArray(v) ? v : v ? [v] : [];
  return lista.map((e: Record<string, unknown>) => ({
    codigo: String(e.Codigo ?? e.codigo ?? ""),
    descricao: String(e.Descricao ?? e.descricao ?? ""),
    complemento: (e.Complemento ?? e.complemento) as string | undefined,
  }));
}
