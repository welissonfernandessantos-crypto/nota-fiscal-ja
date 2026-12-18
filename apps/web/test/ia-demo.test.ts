import { describe, expect, it } from "vitest";
import { RASCUNHO_VAZIO, camposFaltantes, type RascunhoNota } from "@nfj/core";
import { CNPJ_EXEMPLO, lerCompetencia, lerValor, turnoDemo } from "../src/lib/ia-demo";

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
    expect(r.codigoServico).toBe("170101");
    expect(r.competencia).toBe("2026-12-01");
  });
  it("conduz a conversa até a nota ficar completa", () => {
    const { r, ultima } = conversa([
      "nota de 3 mil pra Padaria Bom Pão, consultoria de dezembro",
      "Usar CNPJ de exemplo",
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
    const { r } = conversa(["Maria Souza", "529.982.247-25", "1500", "aulas de violão", "Treinamento e cursos (080201)", "mês passado", "não sei"]);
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
  it("lê valores e meses", () => {
    expect(lerValor("R$ 1.234,56", false)).toBe(123456);
    expect(lerValor("2,5 mil", false)).toBe(250000);
    expect(lerValor("consultoria", true)).toBeNull();
    expect(lerCompetencia("serviço de março", hoje)).toBe("2026-03-01");
  });
});
