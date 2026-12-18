import { FlatList, RefreshControl, Text, View } from "react-native";
import { formatarBRL } from "@nfj/core";
import { usePainel } from "../../src/painel";
import { cores, e } from "../../src/tema";

const STATUS: Record<string, [string, string]> = {
  autorizada: ["Emitida", cores.ok], rejeitada: ["Rejeitada", cores.erro], cancelada: ["Cancelada", cores.suave],
  aguardando_pagamento: ["Aguardando pagamento", "#8A6A1D"], na_fila: ["Na fila", "#8A6A1D"], processando: ["Enviando", "#8A6A1D"],
};

export default function Notas() {
  const { painel, carregando, recarregar } = usePainel();
  return (
    <FlatList
      style={e.tela}
      contentContainerStyle={e.conteudo}
      data={painel?.notas ?? []}
      keyExtractor={(n) => n.id}
      refreshControl={<RefreshControl refreshing={carregando} onRefresh={recarregar} />}
      ListEmptyComponent={<Text style={e.suave}>Nenhuma nota ainda.</Text>}
      renderItem={({ item }) => {
        const [rotulo, cor] = STATUS[item.status] ?? [item.status, cores.suave];
        return (
          <View style={[e.cartao, { flexDirection: "row", justifyContent: "space-between" }]}>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: "600" }}>{item.tomador ?? "—"}</Text><Text style={e.suave}>{new Date(item.data).toLocaleDateString("pt-BR")}</Text></View>
            <View style={{ alignItems: "flex-end" }}><Text style={{ fontWeight: "700" }}>{formatarBRL(item.valorCentavos ?? 0)}</Text><Text style={{ color: cor, fontSize: 12 }}>{rotulo}</Text></View>
          </View>
        );
      }}
    />
  );
}
