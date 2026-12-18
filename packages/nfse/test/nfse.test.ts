import { describe, expect, it } from "vitest";
import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import { DOMParser } from "@xmldom/xmldom";
import { abrirPfx, assinarXml, gunzipBase64, gzipBase64, idDps, montarDps, type DadosDps } from "../src";

function pfxDeTeste(senha: string): Buffer {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date("2026-01-01");
  cert.validity.notAfter = new Date("2027-01-01");
  const attrs = [{ name: "commonName", value: "EMPRESA TESTE LTDA:11222333000181" }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], senha, { algorithm: "3des" });
  return Buffer.from(forge.asn1.toDer(p12).getBytes(), "binary");
}

const dados: DadosDps = {
  ambiente: "homologacao",
  versaoLeiaute: "1.01",
  versaoAplicativo: "NFJ-0.1.0",
  emitidaEm: new Date("2026-12-18T15:00:00Z"),
  serie: "900",
  numero: 1,
  competencia: "2026-12-01",
  codigoMunicipioEmissor: "3509502",
  prestador: { cnpj: "11.222.333/0001-81", inscricaoMunicipal: "12345", opcaoSimples: 3, regimeEspecial: 0 },
  tomador: { documento: "529.982.247-25", nome: "Padaria Bom Pão & Cia" },
  servico: { codigoMunicipioPrestacao: "3509502", codigoTributacaoNacional: "170101", descricao: "Consultoria em gestão" },
  valores: { valorServicoCentavos: 300000, tributacaoIss: 1, retencaoIss: 1 },
};

describe("DPS", () => {
  it("monta o Id com 45 caracteres", () => {
    const id = idDps(dados);
    expect(id).toBe("DPS" + "3509502" + "2" + "11222333000181" + "00900" + "000000000000001");
    expect(id.length).toBe(45); // DPS + 7 + 1 + 14 + 5 + 15
  });
  it("gera XML bem formado, com valores no formato fiscal e texto escapado", () => {
    const xml = montarDps(dados);
    expect(xml).toContain("<vServ>3000.00</vServ>");
    expect(xml).toContain("<tpAmb>2</tpAmb>");
    expect(xml).toContain("<dhEmi>2026-12-18T12:00:00-03:00</dhEmi>");
    expect(xml).toContain("Padaria Bom Pão &amp; Cia");
    expect(xml).toContain("<CPF>52998224725</CPF>");
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    expect(doc.documentElement?.localName).toBe("DPS");
  });
});

describe("certificado e assinatura", () => {
  const pfx = pfxDeTeste("senha123");
  it("abre o .pfx e lê CNPJ e validade", () => {
    const c = abrirPfx(pfx, "senha123");
    expect(c.cnpj).toBe("11222333000181");
    expect(c.validoAte.getUTCFullYear()).toBe(2027);
  });
  it("recusa senha errada", () => {
    expect(() => abrirPfx(pfx, "errada")).toThrow();
  });
  it("assina infDPS e a assinatura confere", () => {
    const c = abrirPfx(pfx, "senha123");
    const assinado = assinarXml(montarDps(dados), "infDPS", c);
    expect(assinado).toMatch(/<\/infDPS><Signature xmlns="http:\/\/www.w3.org\/2000\/09\/xmldsig#">/);
    expect(assinado).toContain(`URI="#${idDps(dados)}"`);
    const doc = new DOMParser().parseFromString(assinado, "text/xml");
    const sigNode = doc.getElementsByTagNameNS("http://www.w3.org/2000/09/xmldsig#", "Signature")[0]!;
    const v = new SignedXml({ publicCert: c.certificadoPem });
    v.loadSignature(sigNode as unknown as Node);
    expect(v.checkSignature(assinado)).toBe(true);
  });
  it("compacta e descompacta em gzip base64", () => {
    expect(gunzipBase64(gzipBase64("<a>ção</a>"))).toBe("<a>ção</a>");
  });
});
