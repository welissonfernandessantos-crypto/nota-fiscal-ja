import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { cifrarCertificado, cofreLocal, decifrarCertificado } from "../src/cofre";

describe("cofre de certificados", () => {
  const cofre = cofreLocal(randomBytes(32).toString("base64"));
  it("cifra e decifra o .pfx e a senha", async () => {
    const pfx = randomBytes(2048);
    const c = await cifrarCertificado(cofre, pfx, "minha senha");
    expect(c.pfxCifrado).not.toContain(pfx.toString("base64").slice(0, 20));
    const d = await decifrarCertificado(cofre, c);
    expect(d.pfx.equals(pfx)).toBe(true);
    expect(d.senha).toBe("minha senha");
  });
  it("não decifra com outra chave mestra", async () => {
    const c = await cifrarCertificado(cofre, randomBytes(10), "x");
    await expect(decifrarCertificado(cofreLocal(randomBytes(32).toString("base64")), c)).rejects.toThrow();
  });
  it("detecta adulteração", async () => {
    const c = await cifrarCertificado(cofre, randomBytes(10), "x");
    const b = Buffer.from(c.pfxCifrado, "base64"); b[b.length - 1]! ^= 1;
    await expect(decifrarCertificado(cofre, { ...c, pfxCifrado: b.toString("base64") })).rejects.toThrow();
  });
});
