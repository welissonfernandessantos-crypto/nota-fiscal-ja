import { Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";
import { cores } from "../../src/tema";

const icone = (s: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 18 }}>{s}</Text>;

export default function Abas() {
  return (
    <Tabs screenOptions={{ headerStyle: { backgroundColor: cores.azul }, headerTintColor: cores.branco, tabBarActiveTintColor: cores.azul, tabBarInactiveTintColor: cores.suave }}>
      <Tabs.Screen name="index" options={{ title: "Início", tabBarIcon: icone("⌂") }} />
      <Tabs.Screen name="emitir" options={{ title: "Emitir", tabBarIcon: icone("✎") }} />
      <Tabs.Screen name="notas" options={{ title: "Notas", tabBarIcon: icone("▤") }} />
      <Tabs.Screen name="extrato" options={{ title: "Extrato", tabBarIcon: icone("⇅") }} />
      <Tabs.Screen name="balanco" options={{ title: "Balanço", tabBarIcon: icone("▦") }} />
      <Tabs.Screen name="conta" options={{ title: "Conta", tabBarIcon: icone("◉") }} />
    </Tabs>
  );
}
