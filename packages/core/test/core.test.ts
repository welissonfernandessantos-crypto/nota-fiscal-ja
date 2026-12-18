import { describe, expect, it } from "vitest";
import {
  PRECOS_PADRAO, calcularTaxaAvulsa, decidirCobranca, sugerirPlano,
  calcularSimples, anexoPorFatorR, cnpjValido, cpfValido, decimalFiscal,
  camposFaltantes, mesclarRascunho, RASCUNHO_VAZIO, calcularNota, progressoCadastro,
} from "../src";

const plano = (id: string) => PRECOS_PADRAO.planos.find((p) => p.id === id)!;

describe("cobrança antes de emitir", () => {
  it("as 3 primeiras notas são grátis", () => {
    expect(decidirCobranca(PRECOS_PADRAO, { notasGratisRestantes: 1, creditosIndicacao: 0, assinatura: null }, 300000).tipo).toBe("gratis_boas_vindas");
  });
  it("a 4ª nota sem plano paga a taxa avulsa de R$ 4,90", () => {
    const c = decidirCobranca(PRECOS_PADRAO, { notasGratisRestantes: 0, creditosIndicacao: 0, assinatura: null }, 300000);
    expect(c).toEqual({ tipo: "avulsa", valorCentavos: 490 });
  });
  it("assinante com saldo não paga; sem saldo paga excedente de R$ 1,90", () => {
    const base = { notasGratisRestantes: 0, creditosIndicacao: 0 };
    expect(decidirCobranca(PRECOS_PADRAO, { ...base, assinatura: { plano: plano("inicial"), notasUsadasNoCiclo: 14 } }, 1000).tipo).toBe("plano");
    expect(decidirCobranca(PRECOS_PADRAO, { ...base, assinatura: { plano: plano("inicial"), notasUsadasNoCiclo: 15 } }, 1000)).toEqual({ tipo: "excedente_plano", valorCentavos: 190 });
  });
  it("créditos de indicação são usados antes do excedente", () => {
    const c = decidirCobranca(PRECOS_PADRAO, { notasGratisRestantes: 0, creditosIndicacao: 2, assinatura: { plano: plano("inicial"), notasUsadasNoCiclo: 15 } }, 1000);
    expect(c.tipo).toBe("credito_indicacao");
  });
  it("taxa percentual respeita mínimo e máximo", () => {
    const t = { tipo: "percentual" as const, percentual: 1, minimoCentavos: 290, maximoCentavos: 1990 };
    expect(calcularTaxaAvulsa(t, 10000)).toBe(290);
    expect(calcularTaxaAvulsa(t, 100000)).toBe(1000);
    expect(calcularTaxaAvulsa(t, 1000000)).toBe(1990);
  });
  it("sugere plano quando sai mais barato", () => {
    expect(sugerirPlano(PRECOS_PADRAO, 3, 100000).plano).toBeNull();
    expect(sugerirPlano(PRECOS_PADRAO, 10, 100000).plano?.id).toBe("inicial");
    expect(sugerirPlano(PRECOS_PADRAO, 50, 100000).plano?.id).toBe("profissional");
  });
});

describe("Simples Nacional", () => {
  it("1ª faixa do Anexo III: 6% efetiva e ISS 2,01%", () => {
    const r = calcularSimples("III", 10_000_000);
    expect(r.aliquotaEfetiva).toBe(6);
    expect(r.aliquotaIss).toBe(2.01);
  });
  it("2ª faixa do Anexo III", () => {
    const r = calcularSimples("III", 25_000_000); // R$ 250 mil
    expect(r.faixa).toBe(2);
    expect(r.aliquotaEfetiva).toBeCloseTo(7.456, 3);
  });
  it("ISS nunca fica abaixo de 2%", () => {
    expect(calcularSimples("V", 10_000_000).aliquotaIss).toBe(2.17);
    expect(calcularSimples("IV", 10_000_000).aliquotaIss).toBe(2.0);
  });
  it("fator R move do Anexo V para o III", () => {
    expect(anexoPorFatorR("V", 3_000_000, 10_000_000)).toBe("III");
    expect(anexoPorFatorR("V", 1_000_000, 10_000_000)).toBe("V");
  });
});

describe("documentos e valores", () => {
  it("valida CNPJ e CPF", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-82")).toBe(false);
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
  it("formata decimal fiscal", () => {
    expect(decimalFiscal(300000)).toBe("3000.00");
    expect(decimalFiscal(673)).toBe("6.73");
  });
});

describe("rascunho da nota", () => {
  it("pergunta primeiro pelo tomador", () => {
    expect(camposFaltantes(RASCUNHO_VAZIO)[0]?.campo).toBe("tomador");
  });
  it("fica completo quando todos os campos são válidos", () => {
    const r = mesclarRascunho(RASCUNHO_VAZIO, {
      tomador: { documento: "11.222.333/0001-81", nome: "Padaria Bom Pão Ltda" },
      valorCentavos: 300000, descricao: "Consultoria em gestão - dezembro", codigoServico: "17.01.01",
      competencia: "2026-12-01", issRetido: false,
    });
    expect(r.codigoServico).toBe("170101");
    expect(camposFaltantes(r)).toEqual([]);
  });
  it("calcula ISS retido", () => {
    expect(calcularNota(300000, 2, true)).toMatchObject({ valorIssCentavos: 6000, valorLiquidoCentavos: 294000 });
  });
  it("progresso do cadastro", () => {
    expect(progressoCadastro({ etapasConcluidas: ["cnpj", "email_avisos"] })).toBe(33); // 2 de 6 etapas
  });
});
