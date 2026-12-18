import { useState } from "react";
import { Platform, Text, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Botao } from "../src/components/Botao";
import { supabase } from "../src/lib/supabase";
import { cores, e } from "../src/tema";

WebBrowser.maybeCompleteAuthSession();

export default function Entrar() {
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function google() {
    setErro(null);
    setCarregando(true);
    try {
      const redirectTo = Linking.createURL("auth");
      const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo, skipBrowserRedirect: true } });
      if (error || !data.url) throw error ?? new Error();
      const r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (r.type === "success") {
        const code = new URL(r.url).searchParams.get("code");
        if (code) await supabase.auth.exchangeCodeForSession(code);
      }
    } catch {
      setErro("Não foi possível entrar com o Google. Tente de novo.");
    } finally {
      setCarregando(false);
    }
  }

  async function apple() {
    setErro(null);
    try {
      const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      if (!cred.identityToken) throw new Error();
      const { error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: cred.identityToken });
      if (error) throw error;
    } catch (err) {
      if ((err as { code?: string }).code !== "ERR_REQUEST_CANCELED") setErro("Não foi possível entrar com a Apple.");
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: cores.azul, justifyContent: "center", padding: 24, gap: 14 }}>
      <Text style={{ color: cores.branco, fontSize: 30, fontWeight: "800", textAlign: "center" }}>Nota Fiscal Já</Text>
      <Text style={{ color: cores.branco, opacity: 0.85, textAlign: "center", marginBottom: 24 }}>Emita nota fiscal conversando.</Text>
      <Botao titulo="Entrar com Google" onPress={google} carregando={carregando} />
      {Platform.OS === "ios" && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={999}
          style={{ height: 50 }}
          onPress={apple}
        />
      )}
      {erro && <Text style={[e.erro, { textAlign: "center", color: "#FFD3CC" }]}>{erro}</Text>}
    </View>
  );
}
