/** Todos os valores monetários do sistema são inteiros em centavos, para evitar erro de arredondamento. */
export type Centavos = number;

export function reaisParaCentavos(reais: number): Centavos {
  return Math.round(reais * 100);
}

export function centavosParaReais(c: Centavos): number {
  return c / 100;
}

export function formatarBRL(c: Centavos): string {
  return (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Valor decimal com 2 casas e ponto, como os leiautes fiscais pedem (ex.: "3000.00"). */
export function decimalFiscal(c: Centavos): string {
  const neg = c < 0;
  const abs = Math.abs(Math.round(c));
  const s = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return neg ? `-${s}` : s;
}
