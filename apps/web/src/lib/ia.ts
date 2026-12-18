import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { camposFaltantes, formatarBRL, mesclarRascunho, type RascunhoNota, buscarServicos, rotuloServico, servicoPorCodigo } from "@nfj/core";
import { lerSegredo } from "./segredos";

/**
 * Conversa de emissão. A IA só entende o pedido e preenche campos; quem decide se a nota
 * está completa e calcula impostos são as regras do @nfj/core. A IA nunca emite nada sozinha:
 * a nota só sai quando o cliente toca em Emitir no resumo.
 */

// Preço por milhão de tokens (entrada, saída) em dólares, para controlar o limite mensal de gasto.
const PRECO_POR_MILHAO: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
};

export interface MensagemChat {
  papel: "cliente" | "ia";
  texto: string;
}

export interface ContextoEmpresa {
  razaoSocial: string;
  municipio: string | null;
  regime: string | null;
  aliquotaIss: number | null;
  codigoServicoPadrao: string | null;
  contatos: { nome: string; documento: string; ultimoServico?: string | null; ultimoCodigo?: string | null; ultimoValorCentavos?: number | null }[];
}

const SaidaSchema = z.object({
  resposta: z.string().describe("O que dizer ao cliente, em português do Brasil, curto e simpático."),
  tomadorDocumento: z.string().nullable().describe("CPF ou CNPJ do tomador, só números, se você souber"),
  tomadorNome: z.string().nullable(),
  tomadorEmail: z.string().nullable(),
  valorReais: z.number().nullable().describe("Valor do serviço em reais, ex.: 3000.5"),
  descricao: z.string().nullable().describe("Descrição do serviço que vai na nota"),
  codigoServico: z.string().nullable().describe("Código de tributação nacional com 6 dígitos (item+subitem+desdobro da LC 116), ex.: 170101"),
  competencia: z.string().nullable().describe("Data de competência AAAA-MM-DD (use o dia 01 do mês do serviço)"),
  issRetido: z.boolean().nullable(),
  respostasRapidas: z.array(z.string()).describe("Até 4 botões de resposta rápida; vazio se não fizer sentido"),
});

const SISTEMA = `Você é a assistente de emissão de notas fiscais de serviço (NFS-e) do app Nota Fiscal Já.
Seu trabalho é conversar com o dono da empresa e preencher os campos da nota, um de cada vez.

Regras:
- Entenda pedidos livres ("nota de 3 mil pra Padaria Bom Pão, consultoria de dezembro") e preencha tudo o que der de uma vez.
- Procure o tomador na lista de contatos da empresa. Se achar, use o documento e sugira repetir o serviço da última nota.
- Pergunte só o que estiver em "faltam", começando pelo primeiro item. Uma pergunta por vez.
- Quando o cliente disser "não sei", explique em linguagem simples e sugira o valor mais provável.
- Para o código de serviço, use somente códigos da lista oficial da NFS-e Nacional. Em <estado> vêm os códigos oficiais que combinam com o que o cliente escreveu: ofereça-os em respostasRapidas no formato "descrição (código)" e deixe o cliente escolher. Se nenhum combinar, peça para ele descrever o serviço com outras palavras. Nunca invente código.
- Nunca calcule impostos nem invente alíquotas: isso é feito pelo sistema.
- Não dê orientação tributária definitiva; para dúvidas além do básico, sugira falar com o contador.
- Quando nada faltar, diga que o resumo está pronto para conferir e tocar em Emitir.
- Preencha nos campos de saída apenas o que mudou nesta mensagem; deixe os outros como null.
- Responda sempre em português do Brasil, em frases curtas.`;

function blocoEstado(empresa: ContextoEmpresa, rascunho: RascunhoNota, hoje: string, mensagem: string): string {
  const faltam = camposFaltantes(rascunho).map((f) => `- ${f.campo}: ${f.pergunta}`).join("\n") || "- nada, a nota está completa";
  const contatos = empresa.contatos.slice(0, 40).map((c) =>
    `- ${c.nome} (${c.documento})${c.ultimoServico ? `; última nota: "${c.ultimoServico}", código ${c.ultimoCodigo ?? "?"}, ${c.ultimoValorCentavos ? formatarBRL(c.ultimoValorCentavos) : ""}` : ""}`,
  ).join("\n") || "- nenhum contato ainda";
  const candidatos = rascunho.codigoServico && servicoPorCodigo(rascunho.codigoServico)
    ? []
    : buscarServicos(`${mensagem} ${rascunho.descricao ?? ""}`, 6);
  const codigos = candidatos.map((s) => `- ${rotuloServico(s, 90)}`).join("\n") || "- nenhum encontrado pela descrição";
  return `<estado>
Hoje: ${hoje}
Empresa: ${empresa.razaoSocial}${empresa.municipio ? `, ${empresa.municipio}` : ""}; regime: ${empresa.regime ?? "não informado"}; serviço mais comum: ${empresa.codigoServicoPadrao ?? "não informado"}
Contatos:
${contatos}
Rascunho atual: ${JSON.stringify(rascunho)}
Faltam:
${faltam}
Códigos oficiais que combinam com a mensagem e a descrição:
${codigos}
</estado>`;
}

export interface ResultadoTurno {
  resposta: string;
  respostasRapidas: string[];
  rascunho: RascunhoNota;
  custoMicrodolares: number;
}

export async function turnoDeEmissao(p: {
  modelo: string;
  historico: MensagemChat[];
  mensagem: string;
  empresa: ContextoEmpresa;
  rascunho: RascunhoNota;
  hoje: string;
}): Promise<ResultadoTurno> {
  const apiKey = await lerSegredo("anthropic_api_key");
  if (!apiKey) throw new Error("A chave da IA ainda não foi cadastrada pelo administrador.");
  const client = new Anthropic({ apiKey });

  const messages: Anthropic.MessageParam[] = [
    ...p.historico.map((m): Anthropic.MessageParam => ({ role: m.papel === "cliente" ? "user" : "assistant", content: m.texto })),
    { role: "user", content: `${blocoEstado(p.empresa, p.rascunho, p.hoje, p.mensagem)}\n\nMensagem do cliente: ${p.mensagem}` },
  ];

  const r = await client.messages.parse({
    model: p.modelo,
    max_tokens: 2000,
    system: [{ type: "text", text: SISTEMA, cache_control: { type: "ephemeral" } }],
    messages,
    output_config: { effort: "low", format: zodOutputFormat(SaidaSchema) },
  });

  const [pin, pout] = PRECO_POR_MILHAO[p.modelo] ?? [4, 20];
  const custo = Math.round(r.usage.input_tokens * pin + r.usage.output_tokens * pout); // em micro-dólares

  if (r.stop_reason === "refusal" || !r.parsed_output) {
    return { resposta: "Desculpe, não consegui entender. Pode repetir de outro jeito?", respostasRapidas: [], rascunho: p.rascunho, custoMicrodolares: custo };
  }
  const s = r.parsed_output;
  const tomadorMudou = s.tomadorDocumento || s.tomadorNome || s.tomadorEmail;
  const rascunho = mesclarRascunho(p.rascunho, {
    tomador: tomadorMudou
      ? { ...(p.rascunho.tomador ?? { documento: "", nome: "" }), ...(s.tomadorDocumento ? { documento: s.tomadorDocumento } : {}), ...(s.tomadorNome ? { nome: s.tomadorNome } : {}), ...(s.tomadorEmail ? { email: s.tomadorEmail } : {}) }
      : undefined,
    valorCentavos: s.valorReais != null ? Math.round(s.valorReais * 100) : undefined,
    descricao: s.descricao ?? undefined,
    // Código só entra se existir na lista oficial; senão o sistema pergunta de novo.
    codigoServico: s.codigoServico && servicoPorCodigo(s.codigoServico) ? servicoPorCodigo(s.codigoServico)!.codigo : undefined,
    competencia: s.competencia ?? undefined,
    issRetido: s.issRetido ?? undefined,
  });
  return { resposta: s.resposta, respostasRapidas: s.respostasRapidas.slice(0, 4), rascunho, custoMicrodolares: custo };
}
