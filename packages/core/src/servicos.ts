import { LISTA_SERVICOS } from "./lista-servicos";

export interface Servico {
  codigo: string;
  descricao: string;
}

/** Palavras do dia a dia que não aparecem na lista oficial, apontando para termos que aparecem. */
const SINONIMOS: Record<string, string[]> = {
  unha: ["manicuros", "pedicuros"], esmalt: ["manicuros"], manicure: ["manicuros"], pedicure: ["pedicuros"],
  cabelo: ["cabeleireiros"], corte: ["cabeleireiros"], barba: ["barbearia"], sobrancelh: ["esteticistas"],
  estetica: ["esteticistas"], massag: ["massagem"], maquiag: ["esteticistas"],
  advogad: ["advocacia"], contador: ["contabilidade"], contabil: ["contabilidade"],
  medic: ["medicina"], dentist: ["odontologia"], psicolog: ["psicologia"], fisioterapeut: ["fisioterapia"],
  nutricionist: ["nutricao"], veterinari: ["veterinaria"], enfermeir: ["enfermagem"],
  personal: ["ginastica"], academia: ["ginastica"], danca: ["danca"], pilates: ["ginastica"],
  aula: ["instrucao", "treinamento"], professor: ["instrucao", "treinamento"], curso: ["instrucao", "treinamento"], palestra: ["instrucao", "treinamento"],
  foto: ["fotografia"], fotograf: ["fotografia"], video: ["cinematografia"], filmag: ["cinematografia"],
  pintor: ["pintura"], eletricist: ["instalacao", "montagem"], encanador: ["reparacao", "conservacao"],
  pedreiro: ["construcao", "obras"], reforma: ["reparacao", "reforma"], obra: ["obras", "construcao"],
  faxina: ["limpeza"], diarista: ["limpeza"], jardin: ["jardins"], motorista: ["transporte"], frete: ["transporte"],
  site: ["paginas", "eletronicas"], programador: ["programacao"], aplicativo: ["programas", "computadores"], app: ["programas", "computadores"],
  software: ["programas", "computacao"], ti: ["informatica"], computador: ["informatica"],
  marketing: ["publicidade", "propaganda"], anuncio: ["publicidade", "propaganda"], design: ["desenho", "programacao visual"], designer: ["desenho", "programacao visual"],
  consultor: ["consultoria"], arquitet: ["arquitetura"], engenheir: ["engenharia"], tradutor: ["traducao"],
  buffet: ["bufe"], festa: ["festas"], evento: ["eventos"], corretor: ["corretagem"], imovel: ["imoveis"],
  conserto: ["reparacao", "conserto"], mecanic: ["reparacao", "veiculos"], carro: ["veiculos"],
};

const PALAVRAS_VAZIAS = new Set(["de", "da", "do", "das", "dos", "e", "em", "no", "na", "nos", "nas", "a", "o", "as", "os", "um", "uma",
  "para", "pra", "pro", "com", "por", "que", "foi", "fiz", "feito", "servico", "servicos", "prestado", "prestados", "nota", "fiscal", "meu", "minha", "cliente"]);

function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function palavras(s: string): string[] {
  return normalizar(s).split(/[^a-z0-9]+/).filter((p) => p.length >= 2 && !PALAVRAS_VAZIAS.has(p));
}

const INDICE = LISTA_SERVICOS.map(([codigo, descricao]) => ({ codigo, descricao, palavras: [...new Set(palavras(descricao))] }));
const POR_CODIGO = new Map(LISTA_SERVICOS.map(([c, d]) => [c, d]));

/** Serviço da lista oficial pelo código de 6 dígitos, ou null se não existir. */
export function servicoPorCodigo(codigo: string): Servico | null {
  const c = codigo.replace(/\D/g, "");
  const d = POR_CODIGO.get(c);
  return d ? { codigo: c, descricao: d } : null;
}

/** Semelhança entre duas palavras: 1 quando iguais; prefixo comum de 5+ letras vale proporcionalmente (manicure ~ manicuros). */
function semelhanca(a: string, b: string): number {
  if (a === b) return 1;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i < Math.min(5, a.length, b.length)) return 0;
  const r = i / Math.max(a.length, b.length);
  return r >= 0.6 ? r : 0; // evita "manicure" ~ "manicômios"
}

const melhor = (termo: string, alvo: string[]) => Math.max(0, ...alvo.map((p) => semelhanca(termo, p)));

/**
 * Procura na lista oficial os serviços que combinam com o que o cliente escreveu
 * (ex.: "esmalteria, manicure" encontra 060101). Cada palavra do cliente conta pela melhor
 * semelhança com a descrição oficial; sinônimos do dia a dia ajudam quando a palavra não aparece na lista.
 */
export function buscarServicos(texto: string, limite = 4): Servico[] {
  const termos = palavras(texto).filter((p) => p.length >= 3).map((p) => ({
    p,
    sinonimos: [...new Set(Object.entries(SINONIMOS).filter(([k]) => p.startsWith(k)).flatMap(([, v]) => v.flatMap(palavras)))],
  }));
  if (!termos.length) return [];
  const pontuados = INDICE.map((s) => ({
    s,
    pontos: termos.reduce((total, t) => {
      const direto = melhor(t.p, s.palavras);
      const viaSinonimo = 0.9 * t.sinonimos.reduce((soma, x) => soma + melhor(x, s.palavras), 0);
      return total + Math.max(direto, viaSinonimo);
    }, 0),
  })).filter((x) => x.pontos >= 0.5);
  if (!pontuados.length) return [];
  const topo = Math.max(...pontuados.map((x) => x.pontos));
  return pontuados
    .filter((x) => x.pontos >= topo * 0.5)
    .sort((a, b) => b.pontos - a.pontos || a.s.descricao.length - b.s.descricao.length)
    .slice(0, limite)
    .map(({ s }) => ({ codigo: s.codigo, descricao: s.descricao }));
}

/** Rótulo curto para botões: descrição cortada e o código. */
export function rotuloServico(s: Servico, max = 60): string {
  const d = s.descricao.length > max ? `${s.descricao.slice(0, max).replace(/[\s,;]+\S*$/, "")}…` : s.descricao;
  return `${d} (${s.codigo})`;
}

export const TOTAL_SERVICOS = LISTA_SERVICOS.length;
