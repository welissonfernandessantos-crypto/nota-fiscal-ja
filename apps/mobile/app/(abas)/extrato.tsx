import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { CATEGORIAS_ENTRADA, CATEGORIAS_SAIDA, formatarBRL } from "@nfj/core";
import { Botao } from "../../src/components/Botao";
import { api } from "../../src/lib/api";
import { cores, e } from "../../src/tema";

interface Lancamento { id: string; data: string; descricao: string; valor_centavos: number; categoria: string | null; origem: string }
interface Importacao { id: string; nome_arquivo: string; banco: string | null; quantidade: number }

function mesAtual() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; }
function vizinho(mes: string, delta: number) { const [a, m] = mes.split("-").map(Number) as [number, number]; const d = new Date(a, m - 1 + delta, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; }
const nomeMes = (mes: string) => { const [a, m] = mes.split("-").map(Number) as [number, number]; return new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); };

/** Enviar extrato (OFX/CSV), lançar à mão e corrigir categorias. */
export default function Extrato() {
  const [mes, setMes] = useState(mesAtual());
  const [lista, setLista] = useState<Lancamento[]>([]);
  const [importacoes, setImportacoes] = useState<Importacao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [manual, setManual] = useState(false);
  const [tipo, setTipo] = useState<"entrada" | "saida">("saida");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [editando, setEditando] = useState<string | null>(null);

  const carregar = useCallback(async (m: string) => {
    setCarregando(true);
    try {
      const r = await api<{ lancamentos: Lancamento[]; importacoes: Importacao[] }>(`/api/extrato?mes=${m}`);
      setLista(r.lancamentos); setImportacoes(r.importacoes);
    } catch (err) { setAviso({ ok: false, texto: (err as Error).message }); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(mes); }, [mes, carregar]);

  async function enviarArquivo() {
    const doc = await DocumentPicker.getDocumentAsync({ type: ["*/*"], copyToCacheDirectory: true });
    if (doc.canceled || !doc.assets[0]) return;
    const a = doc.assets[0];
    setOcupado(true); setAviso(null);
    try {
      const fd = new FormData();
      fd.append("arquivo", { uri: a.uri, name: a.name, type: a.mimeType ?? "text/plain" } as unknown as Blob);
      const r = await api<{ importados: number; repetidos: number; periodo: { fim: string } }>("/api/extrato", { method: "POST", body: fd });
      setAviso({ ok: true, texto: r.importados > 0 ? `${r.importados} movimentações importadas.${r.repetidos ? ` ${r.repetidos} já estavam aqui.` : ""}` : "Essas movimentações já tinham sido importadas." });
      const novo = r.periodo.fim.slice(0, 7);
      if (novo !== mes) setMes(novo); else carregar(mes);
    } catch (err) { setAviso({ ok: false, texto: (err as Error).message }); } finally { setOcupado(false); }
  }

  async function salvarManual() {
    setOcupado(true); setAviso(null);
    try {
      const centavos = Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100);
      await api("/api/lancamentos", { method: "POST", body: JSON.stringify({ tipo, descricao, valorCentavos: centavos, data: new Date().toLocaleDateString("sv-SE") }) });
      setManual(false); setDescricao(""); setValor("");
      carregar(mes);
    } catch (err) { setAviso({ ok: false, texto: (err as Error).message }); } finally { setOcupado(false); }
  }

  async function trocarCategoria(id: string, categoria: string) {
    setEditando(null);
    setLista((l) => l.map((x) => (x.id === id ? { ...x, categoria } : x)));
    try { await api(`/api/lancamentos/${id}`, { method: "PATCH", body: JSON.stringify({ categoria }) }); } catch (err) { setAviso({ ok: false, texto: (err as Error).message }); carregar(mes); }
  }

  const entradas = lista.filter((l) => l.valor_centavos > 0).reduce((s, l) => s + l.valor_centavos, 0);
  const saidas = lista.filter((l) => l.valor_centavos < 0).reduce((s, l) => s - l.valor_centavos, 0);

  return (
    <ScrollView style={e.tela} contentContainerStyle={e.conteudo} refreshControl={<RefreshControl refreshing={carregando} onRefresh={() => carregar(mes)} />} keyboardShouldPersistTaps="handled">
      <View style={[e.cartao, { gap: 8 }]}>
        <Text style={e.subtitulo}>Enviar extrato</Text>
        <Text style={e.suave}>No app do banco, vá em Extrato › Exportar e escolha OFX (ou "Money") ou CSV. Pode repetir o período: nada é importado duas vezes.</Text>
        <Botao titulo="Escolher arquivo" carregando={ocupado} onPress={enviarArquivo} />
        {aviso && <Text style={aviso.ok ? { color: cores.ok } : e.erro}>{aviso.texto}</Text>}
      </View>

      {!manual ? <Botao titulo="+ Lançar entrada ou saída à mão" variante="secundario" onPress={() => setManual(true)} /> : (
        <View style={[e.cartao, { gap: 8 }]}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["entrada", "saida"] as const).map((t) => (
              <Pressable key={t} onPress={() => setTipo(t)} style={{ flex: 1, padding: 10, borderRadius: 999, borderWidth: 1, borderColor: cores.dourado, backgroundColor: tipo === t ? cores.azul : cores.branco }}>
                <Text style={{ textAlign: "center", color: tipo === t ? cores.branco : cores.azul }}>{t === "entrada" ? "Entrou dinheiro" : "Saiu dinheiro"}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={e.rotulo}>Descrição</Text>
          <TextInput style={e.entrada} value={descricao} onChangeText={setDescricao} placeholder={tipo === "entrada" ? "Ex.: serviço pago em dinheiro" : "Ex.: material"} />
          <Text style={e.rotulo}>Valor (R$), data de hoje</Text>
          <TextInput style={e.entrada} keyboardType="decimal-pad" value={valor} onChangeText={setValor} placeholder="0,00" />
          <Botao titulo="Salvar" carregando={ocupado} desativado={!descricao.trim() || !valor} onPress={salvarManual} />
          <Botao titulo="Cancelar" variante="secundario" onPress={() => setManual(false)} />
        </View>
      )}

      <View style={e.cartao}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Pressable accessibilityLabel="Mês anterior" onPress={() => setMes(vizinho(mes, -1))} style={{ padding: 8 }}><Text style={{ fontSize: 22, color: cores.azul }}>‹</Text></Pressable>
          <Text style={[e.subtitulo, { marginBottom: 0, textTransform: "capitalize" }]}>{nomeMes(mes)}</Text>
          <Pressable accessibilityLabel="Próximo mês" onPress={() => setMes(vizinho(mes, 1))} style={{ padding: 8 }}><Text style={{ fontSize: 22, color: cores.azul }}>›</Text></Pressable>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginVertical: 8 }}>
          <View><Text style={e.suave}>Entrou</Text><Text style={{ fontWeight: "700" }}>{formatarBRL(entradas)}</Text></View>
          <View><Text style={e.suave}>Saiu</Text><Text style={{ fontWeight: "700" }}>{formatarBRL(saidas)}</Text></View>
          <View><Text style={e.suave}>Sobrou</Text><Text style={{ fontWeight: "700", color: entradas - saidas < 0 ? cores.erro : cores.ok }}>{formatarBRL(entradas - saidas)}</Text></View>
        </View>
        {lista.length === 0 && !carregando && <Text style={e.suave}>Nenhuma movimentação neste mês.</Text>}
        {lista.map((l) => (
          <View key={l.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: cores.borda }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ flex: 1 }}>{l.descricao}</Text>
              <Text style={{ fontWeight: "700", color: l.valor_centavos < 0 ? cores.erro : cores.ok }}>{formatarBRL(l.valor_centavos)}</Text>
            </View>
            <Pressable onPress={() => setEditando(editando === l.id ? null : l.id)} accessibilityRole="button" accessibilityLabel="Trocar categoria">
              <Text style={[e.suave, { fontSize: 13 }]}>{l.data.split("-").reverse().join("/")} · {l.categoria ?? "Sem categoria"} ✎</Text>
            </Pressable>
            {editando === l.id && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {(l.valor_centavos > 0 ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA).map((c) => (
                  <Pressable key={c} onPress={() => trocarCategoria(l.id, c)} style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: c === l.categoria ? cores.azul : cores.borda }}>
                    <Text style={{ fontSize: 13, color: cores.azul }}>{c}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ))}
      </View>

      {importacoes.length > 0 && (
        <View style={e.cartao}>
          <Text style={e.subtitulo}>Arquivos enviados</Text>
          {importacoes.map((i) => (
            <View key={i.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 }}>
              <Text style={{ flex: 1 }}>{i.nome_arquivo}{"\n"}<Text style={e.suave}>{i.banco ? `${i.banco} · ` : ""}{i.quantidade} movimentações</Text></Text>
              <Pressable onPress={async () => { await api(`/api/extrato/${i.id}`, { method: "DELETE" }).catch(() => {}); carregar(mes); }} style={{ padding: 8 }}><Text style={{ color: cores.erro }}>Desfazer</Text></Pressable>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
