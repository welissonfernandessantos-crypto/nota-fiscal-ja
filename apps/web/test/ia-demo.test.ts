import { describe, expect, it } from "vitest";
import { RASCUNHO_VAZIO, camposFaltantes, type RascunhoNota } from "@nfj/core";
import { CNPJ_EXEMPLO, lerCompetencia, lerValor, turnoDemo } from "../src/lib/ia-demo";

const conversaComOpcoes = (frases: string[]) => {
  let r: RascunhoNota = RASCUNHO_VAZIO;
  let t = turnoDemo({ mensagem: frases[0], rascunho: r, empresa, hoje });
  for (const f of frases.slice(1)) t = turnoDemo({ mensagem: f, rascunho: (r = t.rascunho), empresa, hoje });
  return t;
};

const empresa = { razaoSocial: "Minha Empresa", municipio: null, regime: "simples", aliquotaIss: 2, codigoServicoPadrao: null, contatos: [] };
const hoje = "2026-12-18";

function conversa(frases: string[], contatos = empresa.contatos) {
  let r: RascunhoNota = RASCUNHO_VAZIO;
  let ultima = "";
  for (const f of frases) {
    const t = turnoDemo({ mensagem: f, rascunho: r, empresa: { ...empresa, contatos }, hoje });
    r = t.rascunho;
    ultima = t.resposta;
  }
  return { r, ultima };
}

describe("assistente do modo demonstração", () => {
  it("entende o pedido livre do exemplo", () => {
    const { r } = conversa(["Nota pra Padaria Bom Pão, 3.000 de consultoria de dezembro"]);
    expect(r.tomador?.nome).toBe("Padaria Bom Pão");
    expect(r.valorCentavos).toBe(300000);
    expect(r.descricao).toBe("Consultoria");
    expect(r.competencia).toBe("2026-12-01");
  });
  it("conduz a conversa até a nota ficar completa", () => {
    const { r, ultima } = conversa([
      "nota de 3 mil pra Padaria Bom Pão, consultoria de dezembro",
      "Usar CNPJ de exemplo",
      "Assessoria ou consultoria de qualquer natureza (170101)",
      "Não",
    ]);
    expect(r.tomador?.documento).toBe(CNPJ_EXEMPLO);
    expect(r.issRetido).toBe(false);
    expect(camposFaltantes(r)).toEqual([]);
    expect(ultima).toContain("Emitir");
  });
  it("pergunta uma coisa de cada vez quando a frase é curta", () => {
    const { r, ultima } = conversa(["oi"]);
    expect(r.tomador).toBeNull();
    expect(ultima).toContain("Para quem é a nota");
  });
  it("aceita respostas soltas para o campo pendente", () => {
    const { r } = conversa(["Maria Souza", "529.982.247-25", "1500", "aulas de violão", "aulas de violão", "Instrução, treinamento (080201)", "mês passado", "não sei"]);
    expect(r).toMatchObject({ valorCentavos: 150000, codigoServico: "080201", competencia: "2026-11-01", issRetido: false });
    expect(r.tomador).toMatchObject({ nome: "Maria Souza", documento: "52998224725" });
    expect(camposFaltantes(r)).toEqual([]);
  });
  it("reconhece contato e repete o serviço da última nota", () => {
    const contatos = [{ nome: "Padaria Bom Pão Ltda", documento: CNPJ_EXEMPLO, ultimoServico: "Consultoria em gestão", ultimoCodigo: "170101", ultimoValorCentavos: 300000 }];
    const { r } = conversa(["nota pra padaria bom pão de 3 mil"], contatos);
    expect(r.tomador?.documento).toBe(CNPJ_EXEMPLO);
    expect(r.descricao).toBe("Consultoria em gestão");
  });
  it("procura o código na lista oficial pelo que o cliente escreve", () => {
    const t = conversaComOpcoes(["nota pra Maria Souza", "529.982.247-25", "150", "serviço de esmalteria, manicure"]);
    expect(t.respostasRapidas.some((o) => o.includes("(060101)"))).toBe(true);
    const fim = turnoDemo({ mensagem: t.respostasRapidas.find((o) => o.includes("060101"))!, rascunho: t.rascunho, empresa, hoje });
    expect(fim.rascunho.codigoServico).toBe("060101");
  });
  it("não aceita código fora da lista oficial", () => {
    const t = conversaComOpcoes(["nota pra Maria Souza", "529.982.247-25", "150", "manicure", "999999"]);
    expect(t.rascunho.codigoServico).toBeNull();
  });
  it("lê valores e meses", () => {
    expect(lerValor("R$ 1.234,56", false)).toBe(123456);
    expect(lerValor("2,5 mil", false)).toBe(250000);
    expect(lerValor("consultoria", true)).toBeNull();
    expect(lerCompetencia("serviço de março", hoje)).toBe("2026-03-01");
  });
});
