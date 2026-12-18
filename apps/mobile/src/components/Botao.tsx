import { ActivityIndicator, Pressable, Text, type ViewStyle } from "react-native";
import { cores, e } from "../tema";

export function Botao({ titulo, onPress, variante = "principal", desativado, carregando, estilo }: {
  titulo: string; onPress: () => void; variante?: "principal" | "escuro" | "secundario"; desativado?: boolean; carregando?: boolean; estilo?: ViewStyle;
}) {
  const fundo = variante === "escuro" ? e.botaoEscuro : variante === "secundario" ? e.botaoSecundario : undefined;
  const texto = variante === "escuro" ? e.botaoEscuroTexto : variante === "secundario" ? { color: cores.azul } : undefined;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={desativado || carregando} style={({ pressed }) => [e.botao, fundo, { opacity: desativado ? 0.5 : pressed ? 0.8 : 1 }, estilo]}>
      {carregando ? <ActivityIndicator color={cores.azulEscuro} /> : <Text style={[e.botaoTexto, texto]}>{titulo}</Text>}
    </Pressable>
  );
}
