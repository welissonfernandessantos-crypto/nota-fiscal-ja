/**
 * Número de celular brasileiro no formato do WhatsApp (55 + DDD + 9 dígitos), como o cliente digitar:
 * "(19) 95152-9853", "19951529853", "+55 19 95152-9853", "019 95152-9853".
 * Celular antigo de 8 dígitos (sem o 9 na frente) ganha o 9. Devolve null se não parecer um celular válido.
 */
export function whatsappBrasil(numero: string): string | null {
  let d = numero.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 10 && /^[6-9]/.test(d.slice(2))) d = `${d.slice(0, 2)}9${d.slice(2)}`;
  if (d.length !== 11 || d[2] !== "9" || !/^[1-9][1-9]/.test(d)) return null;
  return `55${d}`;
}

/** Link para abrir conversa no WhatsApp, com texto opcional. */
export function linkWhatsapp(numero: string, texto?: string): string | null {
  const n = whatsappBrasil(numero);
  if (!n) return null;
  return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}
