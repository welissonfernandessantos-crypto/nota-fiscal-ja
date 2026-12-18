import { describe, expect, it } from "vitest";
import { buscarServicos, rotuloServico, servicoPorCodigo, TOTAL_SERVICOS } from "../src";

describe("lista oficial de serviços", () => {
  it("tem a lista completa com desdobros", () => {
    expect(TOTAL_SERVICOS).toBe(335);
    expect(servicoPorCodigo("04.01.02")?.descricao).toBe("Biomedicina");
    expect(servicoPorCodigo("999999")).toBeNull();
  });
  it("acha o serviço pelas palavras do cliente", () => {
    const codigos = (t: string) => buscarServicos(t).map((s) => s.codigo);
    expect(codigos("serviço de esmalteria, manicure")[0]).toBe("060101");
    expect(codigos("advogado")).toEqual(["171401"]);
    expect(codigos("aula de inglês")).toContain("080201");
    expect(codigos("contabilidade")[0]).toBe("171901");
    expect(codigos("desenvolvimento de site")).toEqual(expect.arrayContaining(["010801", "010101"]));
    expect(codigos("xyzabc")).toEqual([]);
  });
  it("monta rótulo curto com o código", () => {
    expect(rotuloServico({ codigo: "171401", descricao: "Advocacia" })).toBe("Advocacia (171401)");
  });
});
