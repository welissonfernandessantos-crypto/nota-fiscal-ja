import { SignedXml } from "xml-crypto";
import type { CertificadoA1 } from "./certificado";

const C14N = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const ENVELOPED = "http://www.w3.org/2000/09/xmldsig#enveloped-signature";
const ALGORITMOS = {
  sha256: { assinatura: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256", digest: "http://www.w3.org/2001/04/xmlenc#sha256" },
  sha1: { assinatura: "http://www.w3.org/2000/09/xmldsig#rsa-sha1", digest: "http://www.w3.org/2000/09/xmldsig#sha1" },
} as const;

/**
 * Assina um elemento com Id (infDPS, infPedReg...) com XMLDSig envelopado,
 * colocando <Signature> como último filho da raiz, como o Sistema Nacional exige.
 */
export function assinarXml(xml: string, elemento: string, cert: CertificadoA1, algoritmo: keyof typeof ALGORITMOS = "sha256"): string {
  const alg = ALGORITMOS[algoritmo];
  const sig = new SignedXml({
    privateKey: cert.chavePrivadaPem,
    publicCert: cert.certificadoPem,
    canonicalizationAlgorithm: C14N,
    signatureAlgorithm: alg.assinatura,
  });
  sig.addReference({
    xpath: `//*[local-name(.)='${elemento}']`,
    transforms: [ENVELOPED, C14N],
    digestAlgorithm: alg.digest,
  });
  sig.computeSignature(xml, { location: { reference: "/*", action: "append" } });
  return sig.getSignedXml();
}
