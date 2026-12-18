import { StyleSheet } from "react-native";

export const cores = {
  azul: "#1B3A6B",
  azulEscuro: "#12284A",
  dourado: "#C9A24A",
  branco: "#FFFFFF",
  fundo: "#F5F6F9",
  texto: "#1D2433",
  suave: "#5B6478",
  borda: "#E2E6EE",
  ok: "#1F8A4C",
  erro: "#C0392B",
};

export const e = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  conteudo: { padding: 16, gap: 12 },
  titulo: { fontSize: 24, fontWeight: "700", color: cores.azul },
  subtitulo: { fontSize: 17, fontWeight: "700", color: cores.azul, marginBottom: 6 },
  suave: { color: cores.suave },
  cartao: { backgroundColor: cores.branco, borderRadius: 14, borderWidth: 1, borderColor: cores.borda, padding: 16 },
  numero: { fontSize: 26, fontWeight: "700", color: cores.azul },
  botao: { backgroundColor: cores.dourado, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 20, alignItems: "center" },
  botaoTexto: { color: cores.azulEscuro, fontWeight: "700", fontSize: 16 },
  botaoEscuro: { backgroundColor: cores.azul },
  botaoEscuroTexto: { color: cores.branco },
  botaoSecundario: { backgroundColor: cores.branco, borderWidth: 1, borderColor: cores.borda },
  entrada: { backgroundColor: cores.branco, borderWidth: 1, borderColor: cores.borda, borderRadius: 10, padding: 12, fontSize: 16 },
  rotulo: { color: cores.suave, fontSize: 13, marginBottom: 4 },
  erro: { color: cores.erro },
});
