import { useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import * as Clipboard from "expo-clipboard";
import { formatarBRL, linkWhatsapp, type CalculoNota, type CampoFaltante, type RascunhoNota } from "@nfj/core";
import { Botao } from "../../src/components/Botao";
import { api } from "../../src/lib/api";
import { usePainel } from "../../src/painel";
import { cores, e } from "../../src/tema";

interface Mensagem { papel: "cliente" | "ia"; texto: string }
type Resultado =
  | { etapa: "emitida"; resultado: { status: "autorizada"; chaveAcesso: string } | { status: "rejeitada"; erros: { descricao: string }[] } | { status: "na_fila"; motivo: string } }
  | { etapa: "pagamento"; pagamento: { id: string; valorCentavos: number; copiaCola: string } }
  | { etapa: "cadastro_incompleto"; faltam: string[] };

const SAUDACAO: Mensagem = { papel: "ia", texto: "Oi! Para quem é a nota e de quanto foi? Pode escrever do seu jeito." };

export default function Emitir() {
  const { painel } = usePainel();
  const [msgs, setMsgs] = useState<Mensagem[]>([SAUDACAO]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [conversaId, setConversaId] = useState<string>();
  const [notaId, setNotaId] = useState<string>();
  const [rascunho, setRascunho] = useState<RascunhoNota | null>(null);
  const [faltam, setFaltam] = useState<CampoFaltante[]>([]);
  const [calculo, setCalculo] = useState<CalculoNota | null>(null);
  const [rapidas, setRapidas] = useState<string[]>([]);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const rolagem = useRef<ScrollViewInstance>(null);

  function reiniciar() {
    setMsgs([SAUDACAO]); setConversaId(undefined); setNotaId(undefined); setRascunho(null); setFaltam([]); setCalculo(null); setResultado(null); setRapidas([]);
  }

  async function enviar(m: string) {
    if (!m.trim() || !painel?.empresa) return;
    setErro(null); setOcupado(true); setTexto(""); setRapidas([]);
    setMsgs((x) => [...x, { papel: "cliente", texto: m }]);
    try {
      const j = await api<{ conversaId: string; notaId: string; resposta: string; respostasRapidas: string[]; rascunho: RascunhoNota; faltam: CampoFaltante[]; calculo: CalculoNota | null }>("/api/chat", { method: "POST", body: JSON.stringify({ empresaId: painel.empresa.id, conversaId, mensagem: m }) });
      setConversaId(j.conversaId); setNotaId(j.notaId); setRascunho(j.rascunho); setFaltam(j.faltam); setCalculo(j.calculo); setRapidas(j.respostasRapidas);
      setMsgs((x) => [...x, { papel: "ia", texto: j.resposta }]);
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setOcupado(false);
      setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 100);
    }
  }

  async function emitir() {
    setOcupado(true); setErro(null);
    try { setResultado(await api<Resultado>(`/api/notas/${notaId}/emitir`, { method: "POST" })); } catch (err) { setErro((err as Error).message); } finally { setOcupado(false); }
  }

  if (painel?.empresa?.sem_cnpj) {
    const texto = `Olá! Uso o ${painel.suporte?.produto ?? "app"} e quero ajuda para abrir meu CNPJ e emitir nota fiscal.`;
    const zap = painel.suporte?.whatsapp ? linkWhatsapp(painel.suporte.whatsapp, texto) : null;
    const contato = zap ?? (painel.suporte?.email ? `mailto:${painel.suporte.email}?subject=${encodeURIComponent("Quero abrir meu CNPJ")}&body=${encodeURIComponent(texto)}` : null);
    return (
      <ScrollView style={e.tela} contentContainerStyle={e.conteudo}>
        <View style={[e.cartao, { gap: 10 }]}>
          <Text style={e.subtitulo}>Emitir nota fiscal</Text>
          <Text>Para emitir nota fiscal é preciso ter CNPJ. Muitos clientes só contratam quem emite nota.</Text>
          <Text style={e.suave}>A gente pode abrir sua empresa (MEI ou outro tipo) e te ajudar a escolher o melhor formato. Depois é só voltar aqui e emitir.</Text>
          {contato && <Botao titulo="Quero abrir meu CNPJ" onPress={() => Linking.openURL(contato)} />}
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView style={e.tela} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <ScrollView ref={rolagem} contentContainerStyle={e.conteudo}>
        {msgs.map((m, i) => (
          <View key={i} style={{ alignSelf: m.papel === "ia" ? "flex-start" : "flex-end", maxWidth: "85%", backgroundColor: m.papel === "ia" ? cores.branco : cores.azul, borderRadius: 16, padding: 12, borderWidth: m.papel === "ia" ? 1 : 0, borderColor: cores.borda }}>
            <Text style={{ color: m.papel === "ia" ? cores.texto : cores.branco, fontSize: 16 }}>{m.texto}</Text>
          </View>
        ))}
        {rapidas.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {rapidas.map((r) => <Pressable key={r} onPress={() => enviar(r)} style={{ borderWidth: 1, borderColor: cores.dourado, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: cores.branco }}><Text style={{ color: cores.azul }}>{r}</Text></Pressable>)}
          </View>
        )}
        {rascunho && faltam.length === 0 && !resultado && (
          <View style={e.cartao}>
            <Text style={e.subtitulo}>Resumo da nota</Text>
            <Text>Tomador: {rascunho.tomador?.nome}</Text>
            <Text>Serviço: {rascunho.descricao} ({rascunho.codigoServico})</Text>
            <Text>Competência: {rascunho.competencia?.slice(0, 7)}</Text>
            <Text style={{ fontWeight: "700" }}>Valor: {formatarBRL(rascunho.valorCentavos ?? 0)}</Text>
            {calculo && <Text>ISS {calculo.aliquotaIss}%: {formatarBRL(calculo.valorIssCentavos)}{rascunho.issRetido ? " (retido)" : ""}</Text>}
            <Botao titulo="Emitir nota" onPress={emitir} carregando={ocupado} estilo={{ marginTop: 12 }} />
          </View>
        )}
        {resultado?.etapa === "pagamento" && (
          <View style={e.cartao}>
            <Text style={e.subtitulo}>Pagamento: {formatarBRL(resultado.pagamento.valorCentavos)}</Text>
            <Text style={e.suave}>Copie o código Pix e pague no app do seu banco. A nota sai sozinha quando o pagamento cair.</Text>
            <Botao titulo="Copiar Pix copia e cola" variante="escuro" onPress={() => Clipboard.setStringAsync(resultado.pagamento.copiaCola)} estilo={{ marginTop: 12 }} />
          </View>
        )}
        {resultado?.etapa === "cadastro_incompleto" && <View style={e.cartao}><Text>Para emitir, complete o cadastro: {resultado.faltam.join(", ")}.</Text></View>}
        {resultado?.etapa === "emitida" && resultado.resultado.status === "autorizada" && (
          <View style={e.cartao}><Text style={[e.subtitulo, { color: cores.ok }]}>Nota emitida ✓</Text><Text style={e.suave}>Chave: {resultado.resultado.chaveAcesso}</Text><Botao titulo="Nova nota" onPress={reiniciar} estilo={{ marginTop: 12 }} /></View>
        )}
        {resultado?.etapa === "emitida" && resultado.resultado.status === "rejeitada" && (
          <View style={e.cartao}><Text style={[e.subtitulo, e.erro]}>A prefeitura recusou a nota</Text>{resultado.resultado.erros.map((x, i) => <Text key={i}>• {x.descricao}</Text>)}<Text>Diga no chat o que corrigir e emita de novo, sem pagar outra vez.</Text><Botao titulo="Corrigir" variante="secundario" onPress={() => setResultado(null)} estilo={{ marginTop: 12 }} /></View>
        )}
        {resultado?.etapa === "emitida" && resultado.resultado.status === "na_fila" && <View style={e.cartao}><Text>O Sistema Nacional está fora do ar. A nota será enviada assim que ele voltar.</Text></View>}
        {erro && <Text style={e.erro}>{erro}</Text>}
      </ScrollView>
      {(!resultado || resultado.etapa === "cadastro_incompleto") && (
        <View style={{ flexDirection: "row", gap: 8, padding: 12, borderTopWidth: 1, borderColor: cores.borda, backgroundColor: cores.branco }}>
          <TextInput style={[e.entrada, { flex: 1, borderRadius: 999 }]} value={texto} onChangeText={setTexto} placeholder="Escreva aqui…" editable={!ocupado} onSubmitEditing={() => enviar(texto)} returnKeyType="send" />
          <Botao titulo="Enviar" onPress={() => enviar(texto)} desativado={!texto.trim()} carregando={ocupado} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
