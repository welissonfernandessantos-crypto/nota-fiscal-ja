import { ScrollView, Text, View } from "react-native";
import { formatarBRL } from "@nfj/core";
import { usePainel } from "../../src/painel";
import { cores, e } from "../../src/tema";

/** Faturamento dos últimos 12 meses: uma série, barras finas com topo arredondado e valores em lista. */
export default function Relatorios() {
  const { painel } = usePainel();
  const hoje = new Date();
  const meses = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - 11 + i, 1);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { chave, rotulo: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), total: painel?.porMes[chave] ?? 0 };
  });
  const max = Math.max(...meses.map((m) => m.total), 1);
  return (
    <ScrollView style={e.tela} contentContainerStyle={e.conteudo}>
      <View style={e.cartao}>
        <Text style={e.subtitulo}>Faturamento por mês</Text>
        <View accessibilityLabel="Gráfico de faturamento dos últimos 12 meses" style={{ flexDirection: "row", alignItems: "flex-end", height: 160, gap: 4, borderBottomWidth: 1, borderColor: cores.borda }}>
          {meses.map((m) => <View key={m.chave} style={{ flex: 1, height: `${(m.total / max) * 100}%`, minHeight: m.total ? 2 : 0, backgroundColor: cores.azul, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />)}
        </View>
        <View style={{ flexDirection: "row", gap: 4 }}>{meses.map((m) => <Text key={m.chave} style={{ flex: 1, textAlign: "center", fontSize: 9, color: cores.suave }}>{m.rotulo}</Text>)}</View>
      </View>
      <View style={e.cartao}>
        {meses.slice().reverse().map((m) => <View key={m.chave} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}><Text>{m.chave.split("-").reverse().join("/")}</Text><Text>{formatarBRL(m.total)}</Text></View>)}
      </View>
    </ScrollView>
  );
}
