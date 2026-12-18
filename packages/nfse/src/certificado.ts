import forge from "node-forge";

export interface CertificadoA1 {
  chavePrivadaPem: string;
  certificadoPem: string;
  /** Certificado em base64 (DER), para o KeyInfo da assinatura. */
  certificadoBase64: string;
  titular: string;
  cnpj: string | null;
  validoDe: Date;
  validoAte: Date;
}

/** Abre um .pfx/.p12 (certificado A1 ICP-Brasil) em memória. Nunca grava a chave em disco. */
export function abrirPfx(pfx: Buffer, senha: string): CertificadoA1 {
  const asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfx.toString("binary")));
  const p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, senha);
  const oidChave = forge.pki.oids.pkcs8ShroudedKeyBag as string;
  const oidCert = forge.pki.oids.certBag as string;
  const keyBags: forge.pkcs12.Bag[] = p12.getBags({ bagType: oidChave })[oidChave] ?? [];
  const certBags: forge.pkcs12.Bag[] = p12.getBags({ bagType: oidCert })[oidCert] ?? [];
  const key = keyBags[0]?.key;
  if (!key) throw new Error("O arquivo não contém chave privada. Confira se é um certificado A1 (.pfx).");
  // O certificado do titular é o que casa com a chave privada.
  const pub = forge.pki.rsa.setPublicKey((key as forge.pki.rsa.PrivateKey).n, (key as forge.pki.rsa.PrivateKey).e);
  const cert = certBags.map((b) => b.cert).find((c): c is forge.pki.Certificate => !!c && forge.pki.publicKeyToPem(c.publicKey) === forge.pki.publicKeyToPem(pub)) ?? certBags[0]?.cert;
  if (!cert) throw new Error("O arquivo não contém o certificado.");
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  const cn = String(cert.subject.getField("CN")?.value ?? "");
  const cnpj = /:(\d{14})$/.exec(cn)?.[1] ?? null; // padrão ICP-Brasil: "RAZAO SOCIAL:CNPJ"
  return {
    chavePrivadaPem: forge.pki.privateKeyToPem(key),
    certificadoPem: forge.pki.certificateToPem(cert),
    certificadoBase64: forge.util.encode64(der),
    titular: cn,
    cnpj,
    validoDe: cert.validity.notBefore,
    validoAte: cert.validity.notAfter,
  };
}
