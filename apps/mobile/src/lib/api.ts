import { supabase } from "./supabase";

/** Chama as APIs do site com o token da sessão do app. As mesmas regras de acesso valem nos dois. */
export async function api<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const r = await fetch(`${process.env.EXPO_PUBLIC_API_URL}${caminho}`, {
    ...init,
    headers: {
      ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((json as { erro?: string }).erro ?? "Algo deu errado.");
  return json as T;
}
