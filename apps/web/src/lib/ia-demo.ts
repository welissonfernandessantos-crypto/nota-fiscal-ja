import { buscarServicos, camposFaltantes, cnpjValido, cpfValido, mesclarRascunho, rotuloServico, servicoPorCodigo, somenteDigitos, type RascunhoNota } from "@nfj/core";
import type { ContextoEmpresa, ResultadoTurno } from "./ia";

/**
 * Assistente do modo demonstração: entende frases simples por regras, sem chamar a IA.
 * Serve para testar o fluxo inteiro sem chave de API. Usa as mesmas regras de campos
 * faltantes do sistema, então o resumo e a emissão funcionam igual.
 */

export const CNPJ_EXEMPLO = "11222333000181";

const SAUDACAO = /^(oi|ola|opa|bom dia|boa tarde|boa noite|tudo bem|quero|preciso|emitir|nova nota|nota)\b/;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function primeiroDia(ano: number, mes0: number): string {
  const d = new Date(Date.UTC(ano, mes0, 1));
  return d.toISOString().slice(0, 10);
}

export function lerCompetencia(texto: string, hoje: string): string | null {
  const t = semAcento(texto);
  const [ano, mes] = hoje.split("-").map(Number) as [number, number];
  if (/mes passado|ultimo mes/.test(t)) return primeiroDia(ano, mes - 2);
  if (/este mes|esse mes|mes atual|deste mes|desse mes/.test(t)) return primeiroDia(ano, mes - 1);
  for (let i = 0; i < 12; i++) {
    if (new RegExp(`\\b${semAcento(MESES[i]!)}\\b`).test(t)) {
      return primeiroDia(i + 1 > mes ? ano - 1 : ano, i); // mês que ainda não chegou = ano passado
    }
  }
  return null;
}

export function lerValor(texto: string, aceitarNumeroSolto: boolean): number | null {
  const t = semAcento(texto).replace(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}|\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g, " ");
  const mil = /(\d+(?:[.,]\d+)?)\s*(mil|k)\b/.exec(t);
  if (mil) return Math.round(Number(mil[1]!.replace(",", ".")) * 1000 * 100);
  const comMarca = /(?:r\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?))|(?:(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*reais)/.exec(t);
  // Número com separador de milhar ou centavos ("3.000", "1500,00") já é claramente um valor.
  const formatado = /(?:^|\s)(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{2})(?=\s|$|,)/.exec(t)?.[1];
  const bruto = comMarca ? comMarca[1] ?? comMarca[2] : formatado ? formatado : aceitarNumeroSolto ? /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/.exec(t)?.[1] : undefined;
  if (!bruto) return null;
  const n = Number(bruto.replace(/\./g, "").replace(",", "."));
  return n > 0 ? Math.round(n * 100) : null;
}

export function lerDocumento(texto: string): string | null {
  if (/exemplo/i.test(texto)) return CNPJ_EXEMPLO;
  for (const m of texto.match(/\d[\d./-]{9,17}\d/g) ?? []) {
    const d = somenteDigitos(m);
    if ((d.length === 14 && cnpjValido(d)) || (d.length === 11 && cpfValido(d))) return d;
  }
  return null;
}

function lerTomador(texto: string): string | null {
  const m = /\b(?:pra|para|pro|ao|a)\s+(?:a\s+|o\s+)?([A-Za-zÀ-ú][^,\d]*?)(?=\s*(?:,|$|\bde\s+\d|\bno valor|\breferente|\bpor\b|\br\$))/i.exec(texto);
  const nome = m?.[1]?.trim();
  if (!nome || nome.length < 2 || /^(nota|ela|ele|mim|voce|você)$/i.test(nome)) return null;
  return nome.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}


function lerDescricao(texto: string): string | null {
  const partes = texto.split(",").map((p) => p.trim()).filter(Boolean);
  for (const p of partes.slice(1)) {
    const sem = p.replace(/^(r\$\s*)?[\d.,]+(\s*(mil|reais))?\s*(de|em)?\s+/i, "").replace(/\b(de|do|da)\s+(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/i, "").trim();
    if (sem && !/^\d/.test(sem) && !/^r\$/i.test(sem)) return sem.charAt(0).toUpperCase() + sem.slice(1);
  }
  return null;
}

export function turnoDemo(p: { mensagem: string; rascunho: RascunhoNota; empresa: ContextoEmpresa; hoje: string }): ResultadoTurno {
  const msg = p.mensagem.trim();
  const t = semAcento(msg);
  const pendente = camposFaltantes(p.rascunho)[0]?.campo;
  const parcial: Partial<RascunhoNota> = {};
  const notas: string[] = [];

  // Tomador: nome, documento ou contato já conhecido.
  const doc = lerDocumento(msg);
  let nome = lerTomador(msg) ?? ((pendente === "tomador" || pendente === "tomador.nome") && !doc && /[a-zà-ú]{2}/i.test(msg) && !SAUDACAO.test(semAcento(msg)) ? msg : null);
  const contato = p.empresa.contatos.find((c) => (nome && semAcento(c.nome).includes(semAcento(nome))) || (doc && c.documento === doc));
  if (contato) {
    nome = contato.nome;
    notas.push(`Encontrei ${contato.nome} nos seus contatos.`);
    if (contato.ultimoCodigo && !p.rascunho.codigoServico) {
      parcial.codigoServico = contato.ultimoCodigo;
      if (contato.ultimoServico && !p.rascunho.descricao) parcial.descricao = contato.ultimoServico;
    }
  }
  if (nome || doc || contato) {
    parcial.tomador = { ...(p.rascunho.tomador ?? { documento: "", nome: "" }), ...(nome ? { nome } : {}), ...((contato?.documento ?? doc) ? { documento: contato?.documento ?? doc! } : {}) };
  }

  const valor = lerValor(msg, pendente === "valorCentavos");
  if (valor) parcial.valorCentavos = valor;

  const competencia = lerCompetencia(msg, p.hoje);
  if (competencia) parcial.competencia = competencia;

  // Código do serviço: só códigos da lista oficial (digitados ou tocados nas opções).
  const codigoDigitado = /\b(\d{2})\.?(\d{2})\.?(\d{2})\b/.exec(msg);
  const codigoValido = codigoDigitado ? servicoPorCodigo(codigoDigitado.slice(1).join("")) : null;
  if (pendente === "codigoServico" && codigoValido && !doc) parcial.codigoServico = codigoValido.codigo;

  const descricao = pendente === "descricao" ? msg : lerDescricao(msg);
  if (descricao && !p.rascunho.descricao) parcial.descricao = descricao;
  else if (pendente === "descricao") parcial.descricao = msg;

  if (pendente === "issRetido") {
    if (/^sim\b|retem|retido|vai reter/.test(t) && !/nao/.test(t)) parcial.issRetido = true;
    else if (/nao sei/.test(t)) { parcial.issRetido = false; notas.push("Sem problema: na maioria dos casos o ISS não é retido. Só é retido quando o cliente é uma empresa obrigada por lei a reter, e ele costuma avisar."); }
    else if (/^nao\b|nao vai/.test(t)) parcial.issRetido = false;
  }

  const rascunho = mesclarRascunho(p.rascunho, parcial);
  const faltam = camposFaltantes(rascunho);
  let respostasRapidas: string[] = faltam[0]?.respostasRapidas ?? [];
  let pergunta = faltam[0]?.pergunta ?? "Pronto! Confira o resumo abaixo e toque em Emitir.";
  if (faltam[0]?.campo === "tomador.documento") respostasRapidas = ["Usar CNPJ de exemplo"];
  let entendeu = Object.keys(parcial).length > 0;
  if (faltam[0]?.campo === "codigoServico") {
    // Procura na lista oficial pelo que o cliente acabou de escrever ou pela descrição da nota.
    const textoBusca = pendente === "codigoServico" && !codigoValido ? msg : rascunho.descricao ?? "";
    const achados = buscarServicos(textoBusca);
    if (achados.length) {
      entendeu = true;
      pergunta = achados.length === 1
        ? "Na lista oficial de serviços, o que combina é este. Toque para confirmar ou descreva de outro jeito."
        : "Na lista oficial de serviços, estes são os que mais combinam. Toque no certo ou descreva de outro jeito.";
      respostasRapidas = achados.map((s) => rotuloServico(s));
    } else {
      pergunta = pendente === "codigoServico"
        ? "Não achei esse serviço na lista oficial. Descreva com outras palavras (ex.: manicure, consultoria, aula de inglês) ou digite o código de 6 dígitos."
        : "Que tipo de serviço foi? Descreva com suas palavras (ex.: manicure, consultoria, aula de inglês) que eu procuro o código na lista oficial.";
      if (pendente === "codigoServico") entendeu = true;
    }
  }
  if (!entendeu && faltam.length) notas.push("Não entendi bem.");
  return { resposta: [...notas, pergunta].join(" "), respostasRapidas, rascunho, custoMicrodolares: 0 };
}
