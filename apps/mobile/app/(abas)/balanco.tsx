import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatarBRL, type Balanco } from "@nfj/core";
import { api } from "../../src/lib/api";
import { cores, e } from "../../src/tema";

// Mesmas cores do site (validadas para daltonismo); legenda com texto e valores em lista abaixo.
const COR_ENTRADA = "#2F6DB5";
const COR_SAIDA = cores.dourado;
const PERIODOS = [1, 3, 6, 12] as const;
const rotuloMes = (m: string) => { const [a, mm] = m.split("-").map(Number) as [number, number]; return new Date(a, mm - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""); };

/** Balanço: quanto entrou, quanto saiu, quanto sobrou e para onde foi o dinheiro. */
export default function BalancoTela() {
  const router = useRouter();
  const [qtd, setQtd] = useState<number>(6);
  const [b, setB] = useState<(Balanco & { temExtrato: boolean }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const carregar = useCallback(async (n: number) => {
    setCarregando(true);
    try { setB(await api(`/api/balanco?meses=${n}`)); setErro(null); } catch (err) { setErro((err as Error).message); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(qtd); }, [qtd, carregar]);

  const max = b ? Math.max(...b.meses.flatMap((m) => [m.entradas, m.saidas]), 1) : 1;
  const saidas = b?.porCategoria.filter((c) => c.tipo === "saida") ?? [];
  const totalSaidas = saidas.reduce((s, c) => s + c.total, 0);

  return (
    <ScrollView style={e.tela} contentContainerStyle={e.conteudo} refreshControl={<RefreshControl refreshing={carregando} onRefresh={() => carregar(qtd)} />}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {PERIODOS.map((p) => (
          <Pressable key={p} onPress={() => setQtd(p)} accessibilityRole="button" accessibilityState={{ selected: p === qtd }} style={{ flex: 1, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: cores.borda, backgroundColor: p === qtd ? cores.azul : cores.branco }}>
            <Text style={{ textAlign: "center", fontSize: 13, color: p === qtd ? cores.branco : cores.azul }}>{p === 1 ? "Este mês" : `${p} meses`}</Text>
          </Pressable>
        ))}
      </View>
      {erro && <Text style={e.erro}>{erro}</Text>}
      {b && !b.temExtrato && (
        <Pressable style={[e.cartao, { borderColor: cores.dourado }]} onPress={() => router.push("/extrato")}>
          <Text style={{ fontWeight: "700" }}>Envie seu extrato bancário</Text>
          <Text style={e.suave}>Veja quanto entrou, quanto gastou e quanto sobrou, mesmo sem emitir nota. Toque para enviar.</Text>
        </Pressable>
      )}
      {b && (<>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={[e.cartao, { flex: 1 }]}><Text style={e.suave}>Entrou</Text><Text style={[e.numero, { fontSize: 20 }]}>{formatarBRL(b.entradas)}</Text></View>
          <View style={[e.cartao, { flex: 1 }]}><Text style={e.suave}>Saiu</Text><Text style={[e.numero, { fontSize: 20 }]}>{formatarBRL(b.saidas)}</Text></View>
        </View>
        <View style={e.cartao}>
          <Text style={e.suave}>Resultado (sobrou)</Text>
          <Text style={[e.numero, b.resultado < 0 ? { color: cores.erro } : null]}>{formatarBRL(b.resultado)}</Text>
          {b.entradas > 0 && <Text style={e.suave}>{b.resultado < 0 ? "Gastou mais do que entrou" : `Sobrou ${Math.round((b.resultado / b.entradas) * 100)}% do que entrou`}</Text>}
          {b.faturado > 0 && <Text style={e.suave}>Faturado em notas: {formatarBRL(b.faturado)}</Text>}
        </View>
        {qtd > 1 && (
          <View style={e.cartao}>
            <Text style={e.subtitulo}>Entradas e saídas por mês</Text>
            <View style={{ flexDirection: "row", gap: 14, marginBottom: 6 }}>
              <Text><Text style={{ color: COR_ENTRADA }}>■</Text> Entradas</Text>
              <Text><Text style={{ color: COR_SAIDA }}>■</Text> Saídas</Text>
            </View>
            <View accessibilityLabel="Gráfico de entradas e saídas por mês" style={{ flexDirection: "row", alignItems: "flex-end", height: 150, gap: 6, borderBottomWidth: 1, borderColor: cores.borda }}>
              {b.meses.map((m) => (
                <View key={m.mes} style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 2, height: "100%" }}>
                  <View style={{ flex: 1, maxWidth: 14, height: `${(m.entradas / max) * 100}%`, minHeight: m.entradas ? 2 : 0, backgroundColor: COR_ENTRADA, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                  <View style={{ flex: 1, maxWidth: 14, height: `${(m.saidas / max) * 100}%`, minHeight: m.saidas ? 2 : 0, backgroundColor: COR_SAIDA, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                </View>
              ))}
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>{b.meses.map((m) => <Text key={m.mes} style={{ flex: 1, textAlign: "center", fontSize: 9, color: cores.suave }}>{rotuloMes(m.mes)}</Text>)}</View>
            {b.meses.slice().reverse().map((m) => (
              <View key={m.mes} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
                <Text>{m.mes.split("-").reverse().join("/")}</Text>
                <Text style={m.resultado < 0 ? e.erro : undefined}>{formatarBRL(m.resultado)}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={e.cartao}>
          <Text style={e.subtitulo}>Para onde foi o dinheiro</Text>
          {saidas.length === 0 ? <Text style={e.suave}>Nenhum gasto no período.</Text> : saidas.map((c) => (
            <View key={c.categoria} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text>{c.categoria}</Text><Text style={{ fontWeight: "700" }}>{formatarBRL(c.total)} <Text style={e.suave}>· {Math.round((c.total / totalSaidas) * 100)}%</Text></Text></View>
              <View style={{ height: 8, marginTop: 4, width: `${(c.total / (saidas[0]?.total || 1)) * 100}%`, minWidth: 4, backgroundColor: COR_SAIDA, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
            </View>
          ))}
        </View>
      </>)}
    </ScrollView>
  );
}
