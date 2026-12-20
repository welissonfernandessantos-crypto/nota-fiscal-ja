import { describe, expect, it } from "vitest";
import { categorizar, ErroExtrato, lerData, lerExtrato, lerValor, montarBalanco, ultimosMeses } from "../src";

const OFX_SGML = `OFXHEADER:100
DATA:OFXSGML
VERSION:102

<OFX>
<SIGNONMSGSRSV1><SONRS><FI><ORG>Banco Teste S.A.<FID>999</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL
<BANKTRANLIST>
<DTSTART>20261201
<DTEND>20261231
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261205120000[-3:BRT]
<TRNAMT>3000.00
<FITID>A1
<MEMO>PIX RECEBIDO PADARIA BOM PAO
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261210
<TRNAMT>-76,60
<FITID>A2
<MEMO>PAGAMENTO DAS SIMPLES NACIONAL
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261211
<TRNAMT>-29.90
<FITID>A3
<NAME>TARIFA
<MEMO>CESTA DE SERVICOS
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

describe("valores e datas", () => {
  it("lê valores no formato brasileiro", () => {
    expect(lerValor("1.234,56")).toBe(123456);
    expect(lerValor("-1.234,56")).toBe(-123456);
    expect(lerValor("R$ 50,00")).toBe(5000);
    expect(lerValor("50,00 D")).toBe(-5000);
    expect(lerValor("(10,00)")).toBe(-1000);
    expect(lerValor("1234.56")).toBe(123456);
    expect(lerValor("1.234")).toBe(123400);
    expect(lerValor("1,234.56")).toBe(123456);
    expect(lerValor("abc")).toBeNull();
  });
  it("lê datas", () => {
    expect(lerData("05/12/2026")).toBe("2026-12-05");
    expect(lerData("5/12/26")).toBe("2026-12-05");
    expect(lerData("2026-12-05")).toBe("2026-12-05");
    expect(lerData("20261205120000[-3:BRT]")).toBe("2026-12-05");
    expect(lerData("31/02/2026")).toBeNull();
  });
});

describe("OFX", () => {
  it("lê movimentações, banco e FITID", () => {
    const r = lerExtrato("extrato.ofx", OFX_SGML);
    expect(r.formato).toBe("ofx");
    expect(r.banco).toBe("Banco Teste S.A.");
    expect(r.lancamentos).toHaveLength(3);
    expect(r.lancamentos[0]).toMatchObject({ data: "2026-12-05", valorCentavos: 300000, descricao: "PIX RECEBIDO PADARIA BOM PAO" });
    expect(r.lancamentos[1].valorCentavos).toBe(-7660);
    expect(r.lancamentos[2].descricao).toBe("TARIFA - CESTA DE SERVICOS");
    expect(r.lancamentos[0].chave).toContain("ofx:A1");
  });
});

describe("CSV", () => {
  it("lê CSV com ponto e vírgula e coluna de valor com sinal", () => {
    const csv = "Extrato conta corrente\nData;Descrição;Valor;Saldo\n01/12/2026;Saldo anterior;;1.000,00\n02/12/2026;PIX RECEBIDO JOAO;1.500,00;2.500,00\n03/12/2026;ALUGUEL SALA;-800,00;1.700,00\n";
    const r = lerExtrato("extrato.csv", csv);
    expect(r.lancamentos).toEqual([
      expect.objectContaining({ data: "2026-12-02", valorCentavos: 150000, descricao: "PIX RECEBIDO JOAO" }),
      expect.objectContaining({ data: "2026-12-03", valorCentavos: -80000 }),
    ]);
  });
  it("lê CSV com colunas de crédito e débito separadas", () => {
    const csv = "Data,Histórico,Crédito,Débito\n2026-12-02,\"Venda, cartão\",\"200,00\",\n2026-12-03,Posto Shell,,\"150,00\"\n";
    const r = lerExtrato("x.csv", csv);
    expect(r.lancamentos.map((l) => l.valorCentavos)).toEqual([20000, -15000]);
    expect(r.lancamentos[0].descricao).toBe("Venda, cartão");
  });
  it("dois lançamentos iguais no mesmo dia viram chaves diferentes", () => {
    const csv = "Data;Descrição;Valor\n02/12/2026;TARIFA PIX;-1,00\n02/12/2026;TARIFA PIX;-1,00\n";
    const r = lerExtrato("x.csv", csv);
    expect(new Set(r.lancamentos.map((l) => l.chave)).size).toBe(2);
  });
  it("lê CSV no formato da conta digital (vírgula, ponto decimal, sem sinal de milhar)", () => {
    const csv = "Data,Valor,Identificador,Descrição\n05/12/2026,250.00,abc-1,Transferência recebida pelo Pix - MARIA\n06/12/2026,-89.90,abc-2,Compra no débito - POSTO IPIRANGA\n";
    const r = lerExtrato("NU_123.csv", csv);
    expect(r.lancamentos.map((l) => [l.data, l.valorCentavos])).toEqual([["2026-12-05", 25000], ["2026-12-06", -8990]]);
    expect(r.lancamentos[0]!.descricao).toBe("Transferência recebida pelo Pix - MARIA");
  });
  it("lê CSV sem cabeçalho (data; descrição; valor)", () => {
    const r = lerExtrato("itau.txt", "02/12/2026;PIX TRANSF JOAO;300,00\n03/12/2026;TAR PACOTE;-45,00\n");
    expect(r.lancamentos.map((l) => l.valorCentavos)).toEqual([30000, -4500]);
  });
  it("recusa PDF com explicação", () => {
    expect(() => lerExtrato("extrato.pdf", "%PDF-1.7")).toThrow(ErroExtrato);
  });
});

describe("categorias", () => {
  it("dá palpites razoáveis", () => {
    expect(categorizar("PAGAMENTO DAS SIMPLES NACIONAL", -7660)).toBe("Impostos e taxas");
    expect(categorizar("TARIFA - CESTA DE SERVICOS", -2990)).toBe("Tarifas bancárias");
    expect(categorizar("PIX RECEBIDO PADARIA", 300000)).toBe("Transferências recebidas");
    expect(categorizar("CIELO VENDAS DEBITO", 10000)).toBe("Vendas e serviços");
    expect(categorizar("Posto Shell", -15000)).toBe("Transporte e combustível");
    expect(categorizar("Qualquer coisa", -100)).toBe("Outras saídas");
    expect(categorizar("Qualquer coisa", 100)).toBe("Outras entradas");
  });
});

describe("balanço", () => {
  it("soma entradas, saídas, resultado e faturado por mês", () => {
    const meses = ultimosMeses(2, new Date(2026, 11, 15));
    expect(meses).toEqual(["2026-11", "2026-12"]);
    const b = montarBalanco(meses, [
      { data: "2026-11-10", valorCentavos: 100000, categoria: "Vendas e serviços" },
      { data: "2026-12-05", valorCentavos: 300000, categoria: "Vendas e serviços" },
      { data: "2026-12-10", valorCentavos: -7660, categoria: "Impostos e taxas" },
      { data: "2025-01-01", valorCentavos: 999, categoria: null },
    ], [{ data: "2026-12-01T10:00:00Z", valorCentavos: 350000 }]);
    expect(b.entradas).toBe(400000);
    expect(b.saidas).toBe(7660);
    expect(b.resultado).toBe(392340);
    expect(b.faturado).toBe(350000);
    expect(b.meses[1]).toMatchObject({ entradas: 300000, saidas: 7660, faturado: 350000 });
    expect(b.porCategoria[0]).toEqual({ categoria: "Vendas e serviços", tipo: "entrada", total: 400000 });
  });
});
