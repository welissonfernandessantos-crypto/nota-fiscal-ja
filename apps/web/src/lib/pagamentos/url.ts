/** Endereço público do site, usado no retorno do checkout e no aviso (webhook) do gateway. */
export function urlSite(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return url.replace(/\/$/, "");
}
