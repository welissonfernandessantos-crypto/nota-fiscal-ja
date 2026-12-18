import { Alert, Linking, ScrollView, Share, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatarCnpj } from "@nfj/core";
import { Botao } from "../../src/components/Botao";
import { api } from "../../src/lib/api";
import { supabase } from "../../src/lib/supabase";
import { usePainel } from "../../src/painel";
import { e } from "../../src/tema";

export default function Conta() {
  const router = useRouter();
  const { painel } = usePainel();

  async function convidar() {
    const r = await api<{ link: string; texto: string }>("/api/convites", { method: "POST", body: JSON.stringify({ meio: "link" }) });
    await Share.share({ message: r.texto });
  }

  function excluir() {
    Alert.alert("Excluir conta", "Seus certificados e dados de cadastro serão apagados. Não dá para desfazer.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: async () => { await api("/api/conta", { method: "DELETE" }); await supabase.auth.signOut(); } },
    ]);
  }

  return (
    <ScrollView style={e.tela} contentContainerStyle={e.conteudo}>
      {painel?.empresa && (
        <View style={e.cartao}>
          <Text style={e.subtitulo}>{painel.empresa.razao_social}</Text>
          <Text style={e.suave}>{formatarCnpj(painel.empresa.cnpj)}</Text>
          <Text style={e.suave}>Avisos: {painel.empresa.email_avisos ?? "não informado"}</Text>
          <Botao titulo="Editar cadastro" variante="secundario" onPress={() => router.push("/cadastro")} estilo={{ marginTop: 10 }} />
        </View>
      )}
      <View style={e.cartao}>
        <Text style={e.subtitulo}>Certificado digital</Text>
        <Text>{painel?.certificado ? `${painel.certificado.titular}\nVálido até ${new Date(painel.certificado.valido_ate).toLocaleDateString("pt-BR")}` : "Nenhum certificado enviado."}</Text>
      </View>
      <View style={e.cartao}>
        <Text style={e.subtitulo}>Plano e pagamentos</Text>
        <Text style={e.suave}>Para assinar um plano, use o site (sem taxa das lojas).</Text>
        <Botao titulo="Abrir no site" variante="secundario" onPress={() => Linking.openURL(`${process.env.EXPO_PUBLIC_API_URL}/conta`)} estilo={{ marginTop: 10 }} />
      </View>
      <Botao titulo="Convidar alguém" onPress={convidar} />
      <Botao titulo="Sair" variante="secundario" onPress={() => supabase.auth.signOut()} />
      <Text onPress={excluir} style={[e.erro, { textAlign: "center", marginTop: 12 }]}>Excluir minha conta</Text>
    </ScrollView>
  );
}
