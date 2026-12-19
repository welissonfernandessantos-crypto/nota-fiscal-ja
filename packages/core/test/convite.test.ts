import { describe, expect, it } from "vitest";
import { textoConvite } from "../src";

const link = "https://nota-fiscal-ja.vercel.app/c/abc";

describe("textoConvite", () => {
  it("usa o texto padrão com o link quando o painel está vazio", () => {
    const t = textoConvite({ modelo: "", produto: "Nota Fiscal Já", link, nome: "Maria Silva" });
    expect(t).toContain("Olá, Maria!");
    expect(t).toContain("Nota Fiscal Já");
    expect(t).toContain("aplicativo");
    expect(t.endsWith(link)).toBe(true);
  });
  it("sem nome, fica só Olá!", () => {
    expect(textoConvite({ produto: "X", link })).toMatch(/^Olá! /);
  });
  it("coloca o link mesmo se o texto do painel não tiver {link}", () => {
    expect(textoConvite({ modelo: "Conheça o app", produto: "X", link })).toBe(`Conheça o app ${link}`);
  });
  it("respeita o {link} do texto do painel", () => {
    expect(textoConvite({ modelo: "Veja {link} agora", produto: "X", link })).toBe(`Veja ${link} agora`);
  });
});
