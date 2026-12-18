import { describe, expect, it } from "vitest";
import { z } from "zod";
import { mensagemValidacao } from "../src/lib/erros-validacao";

describe("mensagemValidacao", () => {
  it("aponta o campo pelo nome da tela, em português", () => {
    const r = z.object({ suporte_email: z.string().trim().pipe(z.email("use o formato nome@empresa.com.br")) }).safeParse({ suporte_email: "well@" });
    expect(r.success).toBe(false);
    expect(mensagemValidacao(r.error!.issues)).toBe("Confira este campo. E-mail de suporte: use o formato nome@empresa.com.br.");
  });

  it("aceita e-mail com espaços nas pontas", () => {
    const r = z.object({ suporte_email: z.string().trim().pipe(z.email()) }).safeParse({ suporte_email: " contato@empresa.com.br " });
    expect(r.success).toBe(true);
  });

  it("usa mensagens padrão em português", () => {
    const r = z.object({ x: z.number() }).safeParse({ x: "a" });
    expect(mensagemValidacao(r.error!.issues)).toMatch(/^Confira este campo\. x: /);
    expect(mensagemValidacao(r.error!.issues)).not.toMatch(/Invalid/);
  });
});
