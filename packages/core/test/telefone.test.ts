import { describe, expect, it } from "vitest";
import { linkWhatsapp, whatsappBrasil } from "../src";

describe("número de WhatsApp", () => {
  it("mantém o 9 do celular e põe o 55 do Brasil", () => {
    expect(whatsappBrasil("(19) 95152-9853")).toBe("5519951529853");
    expect(whatsappBrasil("19951529853")).toBe("5519951529853");
    expect(whatsappBrasil("+55 19 95152-9853")).toBe("5519951529853");
    expect(whatsappBrasil("019 95152-9853")).toBe("5519951529853");
  });
  it("completa celular antigo sem o 9", () => {
    expect(whatsappBrasil("19 5152-9853")).toBeNull(); // começa com 5: fixo, não celular
    expect(whatsappBrasil("11 8765-4321")).toBe("5511987654321");
  });
  it("recusa número incompleto", () => {
    expect(whatsappBrasil("9853")).toBeNull();
    expect(linkWhatsapp("123")).toBeNull();
  });
  it("monta o link com texto", () => {
    expect(linkWhatsapp("19 95152-9853", "Oi")).toBe("https://wa.me/5519951529853?text=Oi");
  });
});
