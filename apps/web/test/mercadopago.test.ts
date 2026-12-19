import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { assinaturaValida } from "../src/lib/pagamentos/mercadopago";

const segredo = "segredo-de-teste";
const assinar = (manifesto: string) => createHmac("sha256", segredo).update(manifesto).digest("hex");

describe("webhook do Mercado Pago", () => {
  it("aceita assinatura correta", () => {
    const v1 = assinar("id:123456;request-id:req-1;ts:1704908010;");
    expect(assinaturaValida(segredo, `ts=1704908010,v1=${v1}`, "req-1", "123456")).toBe(true);
  });

  it("usa o id em minúsculas quando é alfanumérico", () => {
    const v1 = assinar("id:abc123;request-id:req-1;ts:1;");
    expect(assinaturaValida(segredo, `ts=1,v1=${v1}`, "req-1", "ABC123")).toBe(true);
  });

  it("recusa assinatura de outro pagamento, sem cabeçalho ou com segredo errado", () => {
    const v1 = assinar("id:123456;request-id:req-1;ts:1;");
    expect(assinaturaValida(segredo, `ts=1,v1=${v1}`, "req-1", "999")).toBe(false);
    expect(assinaturaValida(segredo, null, "req-1", "123456")).toBe(false);
    expect(assinaturaValida("outro", `ts=1,v1=${v1}`, "req-1", "123456")).toBe(false);
    expect(assinaturaValida(segredo, "ts=1,v1=zz", "req-1", "123456")).toBe(false);
  });
});
