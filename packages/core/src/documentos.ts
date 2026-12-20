export function somenteDigitos(v: string): string {
  return v.replace(/\D/g, "");
}

function digitoVerificador(base: string, pesos: number[]): number {
  const soma = base.split("").reduce((acc, d, i) => acc + Number(d) * pesos[i]!, 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function cnpjValido(valor: string): boolean {
  const c = somenteDigitos(valor);
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const d1 = digitoVerificador(c.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = digitoVerificador(c.slice(0, 12) + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return c.endsWith(`${d1}${d2}`);
}

export function cpfValido(valor: string): boolean {
  const c = somenteDigitos(valor);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (base: string, pesoInicial: number) => {
    const soma = base.split("").reduce((acc, d, i) => acc + Number(d) * (pesoInicial - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = calc(c.slice(0, 9), 10);
  const d2 = calc(c.slice(0, 10), 11);
  return c.endsWith(`${d1}${d2}`);
}

export function formatarCnpj(valor: string): string {
  const c = somenteDigitos(valor).padStart(14, "0");
  return c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

export function formatarCpf(valor: string): string {
  const c = somenteDigitos(valor).padStart(11, "0");
  return c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

/** CNPJ ou CPF formatado conforme a quantidade de dígitos. */
export function formatarDocumento(valor: string): string {
  const d = somenteDigitos(valor);
  return d.length === 14 ? formatarCnpj(d) : d.length === 11 ? formatarCpf(d) : valor;
}
