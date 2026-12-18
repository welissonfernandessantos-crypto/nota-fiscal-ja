import { useEffect, useState } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../src/lib/supabase";
import { cores } from "../src/tema";

export default function Raiz() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  const segmentos = useSegments();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => setSessao(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (sessao === undefined) return;
    const naEntrada = segmentos[0] === "entrar";
    if (!sessao && !naEntrada) router.replace("/entrar");
    if (sessao && naEntrada) router.replace("/");
  }, [sessao, segmentos, router]);

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerStyle: { backgroundColor: cores.azul }, headerTintColor: cores.branco, headerTitleStyle: { fontWeight: "700" } }}>
        <Stack.Screen name="(abas)" options={{ headerShown: false }} />
        <Stack.Screen name="entrar" options={{ headerShown: false }} />
        <Stack.Screen name="cadastro" options={{ title: "Cadastro da empresa" }} />
      </Stack>
    </>
  );
}
