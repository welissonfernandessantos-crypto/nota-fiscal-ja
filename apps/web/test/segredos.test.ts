import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { cifrarSegredo, decifrarSegredo } from "../src/lib/segredos";

describe("segredos da plataforma", () => {
  beforeAll(() => { process.env.APP_SECRETS_KEY = randomBytes(32).toString("base64"); });
  it("cifra e decifra chaves de API", () => {
    const c = cifrarSegredo("sk-ant-teste");
    expect(c).not.toContain("sk-ant");
    expect(decifrarSegredo(c)).toBe("sk-ant-teste");
  });
  it("recusa chave mestra com tamanho errado", () => {
    process.env.APP_SECRETS_KEY = "curta";
    expect(() => cifrarSegredo("x")).toThrow();
  });
});
