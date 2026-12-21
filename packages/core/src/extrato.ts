import type { Centavos } from "./dinheiro";

/**
 * Extrato bancário: leitura de OFX (o formato "Money"/"Quicken" que todo banco brasileiro exporta)
 * e de CSV, categorização automática dos lançamentos e o resumo do fluxo de caixa.
 * Valores em centavos: positivo = entrou dinheiro, negativo = saiu.
 */

export interface LancamentoLido {
  data: string; // AAAA-MM-DD
  descricao: string;
  valorCentavos: Centavos;
  /** Identificador do banco (FITID no OFX) ou chave montada com data+valor+descrição, para não importar duas vezes. */
  chave: string;
}

export interface ExtratoLido {
  formato: "ofx" | "csv";
  banco: string | null;
  lancamentos: LancamentoLido[];
}

export class ErroExtrato extends Error {}

// ---------------------------------------------------------------------------
// Números e datas no jeito brasileiro
// ---------------------------------------------------------------------------

/** "1.234,56", "-1234.56", "R$ 1.234,56 D", "(50,00)" → centavos. */
export function lerValor(bruto: string): Centavos | null {
  let s = bruto.trim().replace(/R\$\s?/gi, "").replace(/\s/g, "");
  if (!s) return null;
  let negativo = false;
  if (/^\(.*\)$/.test(s)) { negativo = true; s = s.slice(1, -1); }
  if (/[dD]$/.test(s)) { negativo = true; s = s.slice(0, -1); } else if (/[cC]$/.test(s)) s = s.slice(0, -1);
  if (s.startsWith("-")) { negativo = !negativo; s = s.slice(1); } else if (s.startsWith("+")) s = s.slice(1);
  if (s.endsWith("-")) { negativo = !negativo; s = s.slice(0, -1); }
  if (!/^[\d.,]+$/.test(s)) return null;
  const virgulas = (s.match(/,/g) ?? []).length;
  const pontos = (s.match(/\./g) ?? []).length;
  let normal: string;
  if (virgulas && pontos) normal = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (virgulas) normal = virgulas === 1 ? s.replace(",", ".") : s.replace(/,/g, "");
  else if (pontos > 1 || /^\d{1,3}\.\d{3}$/.test(s)) normal = s.replace(/\./g, ""); // "1.234" = mil duzentos e trinta e quatro
  else normal = s;
  const n = Number(normal);
  if (!Number.isFinite(n)) return null;
  const c = Math.round(n * 100);
  return negativo ? -c : c;
}

/** "31/12/2026", "31/12/26", "2026-12-31", "20261231..." → "2026-12-31". */
export function lerData(bruto: string): string | null {
  const s = bruto.trim();
  let m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m && !s.includes("/")) return validar(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return validar(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const ano = m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!;
    return validar(ano, +m[2]!, +m[1]!);
  }
  return null;
}

function validar(a: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || a < 1990 || a > 2100) return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCDate() !== d) return null;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function limparTexto(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}

function chaveMontada(data: string, valor: number, descricao: string, ordem: number): string {
  return `${data}|${valor}|${descricao.toLowerCase().slice(0, 60)}|${ordem}`;
}

// ---------------------------------------------------------------------------
// OFX (SGML da versão 1.x ou XML da 2.x)
// ---------------------------------------------------------------------------

function campoOfx(bloco: string, nome: string): string | null {
  const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"));
  return m ? m[1]!.trim() : null;
}

export function lerOFX(texto: string): ExtratoLido {
  const blocos = texto.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0] ?? "");
  const banco = campoOfx(texto, "ORG") ?? campoOfx(texto, "BANKID");
  const repetidas = new Map<string, number>();
  const lancamentos: LancamentoLido[] = [];
  for (const b of blocos) {
    const data = lerData(campoOfx(b, "DTPOSTED") ?? "");
    const valorTxt = campoOfx(b, "TRNAMT");
    // OFX usa ponto como decimal, mas alguns bancos brasileiros mandam vírgula.
    const valor = valorTxt == null ? null : Math.round(Number(valorTxt.replace(/,/g, ".")) * 100);
    if (!data || valor == null || !Number.isFinite(valor) || valor === 0) continue;
    const descricao = limparTexto([campoOfx(b, "NAME"), campoOfx(b, "MEMO")].filter((x, i, a) => x && a.indexOf(x) === i).join(" - ")) || "Sem descrição";
    const fitid = campoOfx(b, "FITID");
    const base = chaveMontada(data, valor, descricao, 0);
    const ordem = repetidas.get(base) ?? 0;
    repetidas.set(base, ordem + 1);
    lancamentos.push({ data, descricao, valorCentavos: valor, chave: fitid ? `ofx:${fitid}|${data}|${valor}` : chaveMontada(data, valor, descricao, ordem) });
  }
  if (lancamentos.length === 0) throw new ErroExtrato("Não achamos movimentações neste arquivo OFX.");
  return { formato: "ofx", banco: banco ? limparTexto(banco) : null, lancamentos };
}

// ---------------------------------------------------------------------------
// CSV (cada banco tem um, então descobrimos as colunas pelo cabeçalho)
// ---------------------------------------------------------------------------

function separarLinha(linha: string, sep: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') { if (aspas && linha[i + 1] === '"') { atual += '"'; i++; } else aspas = !aspas; }
    else if (c === sep && !aspas) { out.push(atual); atual = ""; }
    else atual += c;
  }
  out.push(atual);
  return out.map((x) => x.trim());
}

const sem = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function lerCSV(texto: string): ExtratoLido {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length === 0) throw new ErroExtrato("O arquivo está vazio.");
  const amostra = linhas.slice(0, 20).join("\n");
  const sep = [";", "\t", ","].map((s) => [s, amostra.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const tabela = linhas.map((l) => separarLinha(l, sep));

  // Cabeçalho: primeira linha (entre as 15 primeiras) que fala de data e de valor/crédito/débito.
  let iCab = -1;
  for (let i = 0; i < Math.min(15, tabela.length); i++) {
    const t = tabela[i]!.map(sem);
    if (t.some((c) => c.startsWith("data")) && t.some((c) => /valor|credito|debito|entrada|saida|quantia|montante/.test(c))) { iCab = i; break; }
  }
  let col = { data: 0, descricao: 1, valor: 2, credito: -1, debito: -1, tipo: -1 };
  if (iCab >= 0) {
    const t = tabela[iCab]!.map(sem);
    const achar = (re: RegExp, evitar?: RegExp) => t.findIndex((c) => re.test(c) && !(evitar && evitar.test(c)));
    col = {
      data: achar(/^data/),
      // Em ordem de preferência: "Descrição" ganha de "Histórico", que ganha de "Identificador" etc.
      descricao: [/descri/, /historico/, /lancamento|memo|detalhe|estabelecimento|titulo/].map((re) => achar(re)).find((i) => i >= 0) ?? -1,
      valor: achar(/valor|quantia|montante/, /saldo/),
      credito: achar(/credito|entrada/),
      debito: achar(/debito|saida/),
      tipo: achar(/^(tipo|d\/c|c\/d|natureza)$/),
    };
    if (col.descricao < 0) col.descricao = t.findIndex((_, i) => i !== col.data && i !== col.valor && i !== col.credito && i !== col.debito);
  }

  const repetidas = new Map<string, number>();
  const lancamentos: LancamentoLido[] = [];
  for (const linha of tabela.slice(iCab + 1)) {
    const data = lerData(linha[col.data] ?? "");
    if (!data) continue;
    let valor: number | null = null;
    if (col.valor >= 0 && linha[col.valor]) valor = lerValor(linha[col.valor]!);
    if (valor == null && (col.credito >= 0 || col.debito >= 0)) {
      const c = col.credito >= 0 ? lerValor(linha[col.credito] ?? "") : null;
      const d = col.debito >= 0 ? lerValor(linha[col.debito] ?? "") : null;
      if (c) valor = Math.abs(c);
      else if (d) valor = -Math.abs(d);
    }
    if (valor == null || valor === 0) continue;
    if (col.tipo >= 0) {
      const tipo = sem(linha[col.tipo] ?? "");
      if (/^(d|debito|saida)/.test(tipo)) valor = -Math.abs(valor);
      else if (/^(c|credito|entrada)/.test(tipo)) valor = Math.abs(valor);
    }
    const descricao = limparTexto(linha[col.descricao] ?? "") || "Sem descrição";
    if (/^saldo\b/i.test(sem(descricao))) continue; // linhas de "Saldo anterior"/"Saldo do dia" não são movimento
    const base = chaveMontada(data, valor, descricao, 0);
    const ordem = repetidas.get(base) ?? 0;
    repetidas.set(base, ordem + 1);
    lancamentos.push({ data, descricao, valorCentavos: valor, chave: chaveMontada(data, valor, descricao, ordem) });
  }
  if (lancamentos.length === 0) throw new ErroExtrato("Não conseguimos ler as movimentações deste CSV. Ele precisa ter colunas de data, descrição e valor.");
  return { formato: "csv", banco: null, lancamentos };
}

/** Escolhe o leitor pelo nome e pelo conteúdo do arquivo. */
export function lerExtrato(nomeArquivo: string, texto: string): ExtratoLido {
  if (/<OFX>|OFXHEADER|<STMTTRN>/i.test(texto.slice(0, 5000)) || /\.ofx$/i.test(nomeArquivo)) return lerOFX(texto);
  if (/\.pdf$/i.test(nomeArquivo) || texto.startsWith("%PDF")) throw new ErroExtrato("PDF ainda não é aceito. No app ou site do banco, exporte o extrato em OFX (às vezes chamado de \"Money\") ou CSV/Excel.");
  return lerCSV(texto);
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export const CATEGORIAS_ENTRADA = ["Vendas e serviços", "Transferências recebidas", "Rendimentos", "Empréstimos recebidos", "Outras entradas"] as const;
export const CATEGORIAS_SAIDA = [
  "Impostos e taxas", "Pró-labore e salários", "Fornecedores e compras", "Aluguel", "Água, luz, internet e telefone",
  "Tarifas bancárias", "Transporte e combustível", "Alimentação", "Marketing", "Sistemas e assinaturas",
  "Empréstimos e juros", "Retirada do dono", "Outras saídas",
] as const;
export type Categoria = (typeof CATEGORIAS_ENTRADA)[number] | (typeof CATEGORIAS_SAIDA)[number];
export const CATEGORIAS: readonly Categoria[] = [...CATEGORIAS_ENTRADA, ...CATEGORIAS_SAIDA];

const REGRAS: [RegExp, Categoria, "entrada" | "saida" | "ambos"][] = [
  [/\b(das|darf|gps|inss|fgts|simples nacional|iss|iptu|ipva|tributo|imposto|receita federal|sefaz|prefeitura|detran)\b/, "Impostos e taxas", "saida"],
  [/\b(tarifa|taxa|cesta|pacote de servicos|anuidade|iof|manutencao de conta)\b/, "Tarifas bancárias", "saida"],
  [/\b(juros|emprestimo|financiamento|parcela credito|amortizacao)\b/, "Empréstimos e juros", "saida"],
  [/\b(emprestimo|credito pessoal|capital de giro)\b/, "Empréstimos recebidos", "entrada"],
  [/\b(salario|folha|pro.?labore|ferias|13o|rescisao|vale.?transporte)\b/, "Pró-labore e salários", "saida"],
  [/\b(aluguel|condominio|locacao)\b/, "Aluguel", "saida"],
  [/\b(energia|luz|cemig|cpfl|enel|light|copel|celesc|equatorial|neoenergia|coelba|agua|sabesp|copasa|sanepar|embasa|cedae|internet|vivo|claro|tim|oi\b|net\b|telefone|telecom)\b/, "Água, luz, internet e telefone", "saida"],
  [/\b(posto|combustivel|gasolina|shell|ipiranga|petrobras|br mania|uber|99app|99 tecnologia|pedagio|sem parar|conectcar|estacionamento)\b/, "Transporte e combustível", "saida"],
  [/\b(restaurante|lanchonete|padaria|ifood|rappi|mercado|supermercado|atacadao|assai|carrefour|pao de acucar)\b/, "Alimentação", "saida"],
  [/\b(google ads|facebook|meta|instagram|anuncio|marketing|publicidade)\b/, "Marketing", "saida"],
  [/\b(microsoft|google|apple\.com|adobe|canva|netflix|spotify|amazon prime|aws|software|assinatura)\b/, "Sistemas e assinaturas", "saida"],
  [/\b(rendimento|rend pago|juros sobre|remuneracao|cdb|poupanca)\b/, "Rendimentos", "entrada"],
  [/\b(venda|recebimento|cielo|stone|rede|getnet|pagseguro|pagbank|mercado pago|sumup|infinitepay|ton\b|boleto recebido|liquidacao cobranca)\b/, "Vendas e serviços", "entrada"],
  [/\b(pix recebido|ted recebida|doc recebido|transf(erencia)? recebida|credito em conta|pix - recebido|recebido)\b/, "Transferências recebidas", "entrada"],
  [/\b(fornecedor|compra|boleto|pagamento de titulo|pag titulo)\b/, "Fornecedores e compras", "saida"],
];

/** Palpite de categoria pela descrição. O cliente pode trocar na tela do extrato. */
export function categorizar(descricao: string, valorCentavos: Centavos): Categoria {
  const d = sem(descricao);
  const sentido = valorCentavos >= 0 ? "entrada" : "saida";
  for (const [re, cat, s] of REGRAS) if ((s === "ambos" || s === sentido) && re.test(d)) return cat;
  return sentido === "entrada" ? "Outras entradas" : "Outras saídas";
}

export function ehCategoriaDeEntrada(c: string): boolean {
  return (CATEGORIAS_ENTRADA as readonly string[]).includes(c);
}

// ---------------------------------------------------------------------------
// Balanço / fluxo de caixa
// ---------------------------------------------------------------------------

export interface LancamentoResumo {
  data: string;
  valorCentavos: Centavos;
  categoria: string | null;
}

export interface MesFluxo {
  mes: string; // AAAA-MM
  entradas: Centavos;
  saidas: Centavos; // positivo
  resultado: Centavos;
  faturado: Centavos; // notas autorizadas no mês
}

export interface Balanco {
  meses: MesFluxo[];
  entradas: Centavos;
  saidas: Centavos;
  resultado: Centavos;
  faturado: Centavos;
  porCategoria: { categoria: string; tipo: "entrada" | "saida"; total: Centavos }[];
}

/** Lista de meses "AAAA-MM" terminando em `ate` (inclusive). */
export function ultimosMeses(quantidade: number, ate = new Date()): string[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const d = new Date(ate.getFullYear(), ate.getMonth() - quantidade + 1 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
}

export function montarBalanco(meses: string[], lancamentos: LancamentoResumo[], notas: { data: string; valorCentavos: Centavos }[]): Balanco {
  const porMes = new Map(meses.map((m) => [m, { mes: m, entradas: 0, saidas: 0, resultado: 0, faturado: 0 } as MesFluxo]));
  const cats = new Map<string, { categoria: string; tipo: "entrada" | "saida"; total: number }>();
  for (const l of lancamentos) {
    const m = porMes.get(l.data.slice(0, 7));
    if (!m) continue;
    const tipo = l.valorCentavos >= 0 ? "entrada" : "saida";
    if (tipo === "entrada") m.entradas += l.valorCentavos; else m.saidas += -l.valorCentavos;
    const categoria = l.categoria || (tipo === "entrada" ? "Outras entradas" : "Outras saídas");
    const k = `${tipo}|${categoria}`;
    const c = cats.get(k) ?? { categoria, tipo, total: 0 };
    c.total += Math.abs(l.valorCentavos);
    cats.set(k, c);
  }
  for (const n of notas) {
    const m = porMes.get(n.data.slice(0, 7));
    if (m) m.faturado += n.valorCentavos;
  }
  const lista = [...porMes.values()].map((m) => ({ ...m, resultado: m.entradas - m.saidas }));
  const soma = (f: (m: MesFluxo) => number) => lista.reduce((s, m) => s + f(m), 0);
  return {
    meses: lista,
    entradas: soma((m) => m.entradas),
    saidas: soma((m) => m.saidas),
    resultado: soma((m) => m.resultado),
    faturado: soma((m) => m.faturado),
    porCategoria: [...cats.values()].sort((a, b) => b.total - a.total),
  };
}
