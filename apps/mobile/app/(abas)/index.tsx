import { useEffect } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatarBRL } from "@nfj/core";
import { Botao } from "../../src/components/Botao";
import { usePainel } from "../../src/painel";
import { cores, e } from "../../src/tema";

export default function Inicio() {
  const router = useRouter();
  const { painel, erro, carregando, recarregar } = usePainel();
  useEffect(() => { if (painel && !painel.empresa) router.push("/cadastro"); }, [painel, router]);

  return (
    <ScrollView style={e.tela} contentContainerStyle={e.conteudo} refreshControl={<RefreshControl refreshing={carregando} onRefresh={recarregar} />}>
      {erro && <Text style={e.erro}>{erro}</Text>}
      {painel?.empresa && (
        <>
          <Text style={e.titulo}>Olá{painel.perfil.nome ? `, ${painel.perfil.nome.split(" ")[0]}` : ""}</Text>
          {painel.progressoCadastro < 100 && (
            <View style={e.cartao}>
              <Text style={{ fontWeight: "700" }} onPress={() => router.push("/cadastro")}>Cadastro {painel.progressoCadastro}% · toque para completar</Text>
              <View style={{ height: 8, backgroundColor: cores.borda, borderRadius: 999, marginTop: 8 }}><View style={{ width: `${painel.progressoCadastro}%`, height: 8, backgroundColor: cores.dourado, borderRadius: 999 }} /></View>
            </View>
          )}
          {painel.caixaMes && (
            <Pressable style={e.cartao} onPress={() => router.push(painel.caixaMes?.temExtrato ? "/balanco" : "/extrato")} accessibilityRole="button">
              <Text style={{ fontWeight: "700" }}>Caixa do mês</Text>
              {painel.caixaMes.temExtrato ? (
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                  <View><Text style={e.suave}>Entrou</Text><Text style={{ fontWeight: "700" }}>{formatarBRL(painel.caixaMes.entradas)}</Text></View>
                  <View><Text style={e.suave}>Saiu</Text><Text style={{ fontWeight: "700" }}>{formatarBRL(painel.caixaMes.saidas)}</Text></View>
                  <View><Text style={e.suave}>Sobrou</Text><Text style={{ fontWeight: "700", color: painel.caixaMes.resultado < 0 ? cores.erro : cores.ok }}>{formatarBRL(painel.caixaMes.resultado)}</Text></View>
                </View>
              ) : <Text style={e.suave}>Envie o extrato do banco e veja quanto entrou, saiu e sobrou. Toque aqui.</Text>}
            </Pressable>
          )}
          {!painel.empresa.sem_cnpj && (<>
          <View style={e.cartao}><Text style={e.suave}>Faturamento do mês</Text><Text style={e.numero}>{formatarBRL(painel.faturamentoMes)}</Text></View>
          <View style={e.cartao}>
            <Text style={e.suave}>Faturamento do ano</Text><Text style={e.numero}>{formatarBRL(painel.faturamentoAno)}</Text>
            {painel.percentualLimite != null && <Text style={painel.percentualLimite >= 80 ? e.erro : e.suave}>{painel.percentualLimite.toFixed(0)}% do limite do {painel.empresa.regime === "mei" ? "MEI" : "Simples"}</Text>}
          </View>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={[e.cartao, { flex: 1 }]}><Text style={e.suave}>Notas no mês</Text><Text style={e.numero}>{painel.notasMes}</Text></View>
            <View style={[e.cartao, { flex: 1 }]}><Text style={e.suave}>ISS no mês</Text><Text style={e.numero}>{formatarBRL(painel.issMes)}</Text></View>
          </View>
          {painel.perfil.notas_gratis_restantes > 0 && <Text style={e.suave}>Você ainda tem {painel.perfil.notas_gratis_restantes} nota(s) grátis.</Text>}
          <Botao titulo="Emitir nota" onPress={() => router.push("/emitir")} />
          </>)}
          {painel.empresa.sem_cnpj && <Botao titulo="Enviar extrato" onPress={() => router.push("/extrato")} />}
        </>
      )}
    </ScrollView>
  );
}
