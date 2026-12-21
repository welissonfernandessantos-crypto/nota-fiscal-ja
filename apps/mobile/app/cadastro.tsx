import { useEffect, useState } from "react";
import { ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { ETAPAS_CADASTRO, ETAPAS_CADASTRO_SEM_CNPJ, type EtapaCadastro } from "@nfj/core";
import { Botao } from "../src/components/Botao";
import { api } from "../src/lib/api";
import { supabase } from "../src/lib/supabase";
import { e } from "../src/tema";

interface Empresa { id: string; razao_social: string; regime: string | null; etapas_concluidas: string[]; etapas_puladas: string[]; sem_cnpj?: boolean; email_avisos: string | null; endereco: { municipio?: string } | null }

const TITULOS: Record<EtapaCadastro, string> = {
  cnpj: "Sua empresa", regime_aliquotas: "Impostos", email_avisos: "E-mail de avisos", telefone: "Telefone ou WhatsApp",
  certificado: "Certificado digital (opcional agora)", dados_fiscais: "Dados fiscais",
};

/** Cadastro guiado no app: uma etapa por vez, com "Fazer depois" em tudo que não é obrigatório. */
export default function Cadastro() {
  const router = useRouter();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [emailLogin, setEmailLogin] = useState<string | null>(null);
  const [sugestaoEmail, setSugestaoEmail] = useState("");
  const [valor, setValor] = useState("");
  const [extra, setExtra] = useState("");
  const [contador, setContador] = useState(false);
  const [explicacao, setExplicacao] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [semCnpj, setSemCnpj] = useState(false);
  const [nome, setNome] = useState("");
  const [atividade, setAtividade] = useState("");

  useEffect(() => {
    api<Empresa[]>("/api/empresas").then((l) => setEmpresa(l[0] ?? null)).catch(() => {});
    supabase.auth.getUser().then(({ data }) => setEmailLogin(data.user?.email ?? null));
  }, []);

  const listaEtapas: readonly EtapaCadastro[] = empresa?.sem_cnpj ? ETAPAS_CADASTRO_SEM_CNPJ : ETAPAS_CADASTRO;
  const pendentes = listaEtapas.filter((x) => !empresa?.etapas_concluidas.includes(x) && !empresa?.etapas_puladas.includes(x));
  const etapa: EtapaCadastro | null = !empresa ? "cnpj" : pendentes[0] ?? null;
  useEffect(() => { setValor(etapa === "email_avisos" ? sugestaoEmail : ""); setExtra(""); setExplicacao(null); }, [etapa, sugestaoEmail]);

  async function rodar(fn: () => Promise<void>) {
    setErro(null); setOcupado(true);
    try { await fn(); } catch (err) { setErro((err as Error).message); } finally { setOcupado(false); }
  }
  const patch = (corpo: Record<string, unknown>) => rodar(async () => setEmpresa(await api<Empresa>(`/api/empresas/${empresa!.id}`, { method: "PATCH", body: JSON.stringify(corpo) })));

  if (!etapa) {
    return (
      <View style={[e.tela, e.conteudo, { justifyContent: "center" }]}>
        <Text style={e.titulo}>Tudo pronto!</Text>
        {empresa?.sem_cnpj ? (<>
          <Text style={e.suave}>Envie o extrato da sua conta e veja quanto entrou, quanto saiu e quanto sobrou no mês.</Text>
          <Botao titulo="Enviar meu extrato" onPress={() => router.replace("/extrato")} />
        </>) : (<>
          <Text style={e.suave}>O que ficou para depois eu peço na hora de emitir.</Text>
          <Botao titulo="Emitir minha primeira nota" onPress={() => router.replace("/emitir")} />
        </>)}
      </View>
    );
  }

  return (
    <ScrollView style={e.tela} contentContainerStyle={e.conteudo} keyboardShouldPersistTaps="handled">
      <Text style={e.suave}>Etapa {listaEtapas.indexOf(etapa) + 1} de {listaEtapas.length}</Text>
      <View style={[e.cartao, { gap: 10 }]}>
        <Text style={e.subtitulo}>{TITULOS[etapa]}</Text>

        {etapa === "cnpj" && semCnpj && (<>
          <Text style={e.suave}>Sem problema. Com o CPF você já usa o extrato e o balanço. Para emitir nota é preciso CNPJ, e a gente pode te ajudar a abrir.</Text>
          <Text style={e.rotulo}>CPF</Text>
          <TextInput style={e.entrada} keyboardType="number-pad" value={valor} onChangeText={setValor} placeholder="000.000.000-00" />
          <Text style={e.rotulo}>Seu nome</Text>
          <TextInput style={e.entrada} value={nome} onChangeText={setNome} autoComplete="name" />
          <Text style={e.rotulo}>O que você faz? (opcional)</Text>
          <TextInput style={e.entrada} value={atividade} onChangeText={setAtividade} placeholder="Ex.: manicure, eletricista" />
          <Botao titulo="Continuar" carregando={ocupado} desativado={valor.replace(/\D/g, "").length !== 11 || nome.trim().length < 2} onPress={() => rodar(async () => {
            const r = await api<{ empresa: Empresa }>("/api/empresas", { method: "POST", body: JSON.stringify({ cpf: valor, nome, ...(atividade ? { atividade } : {}) }) });
            setEmpresa(r.empresa);
          })} />
          <Botao titulo="Tenho CNPJ" variante="secundario" onPress={() => { setSemCnpj(false); setValor(""); }} />
        </>)}

        {etapa === "cnpj" && !semCnpj && (<>
          <Text style={e.suave}>Só o número. Eu busco o resto na base da Receita.</Text>
          <TextInput style={e.entrada} keyboardType="number-pad" value={valor} onChangeText={setValor} placeholder="00.000.000/0000-00" />
          <Botao titulo="Continuar" carregando={ocupado} desativado={valor.replace(/\D/g, "").length !== 14} onPress={() => rodar(async () => {
            const r = await api<{ empresa: Empresa; sugestoes: { emailAvisos: string | null } }>("/api/empresas", { method: "POST", body: JSON.stringify({ cnpj: valor }) });
            setEmpresa(r.empresa); setSugestaoEmail(r.sugestoes.emailAvisos ?? "");
          })} />
          <Botao titulo="Não tenho CNPJ (sou autônomo)" variante="secundario" onPress={() => { setSemCnpj(true); setValor(""); }} />
        </>)}

        {etapa === "regime_aliquotas" && empresa && (<>
          <Text style={e.suave}>{empresa.razao_social}{empresa.endereco?.municipio ? ` · ${empresa.endereco.municipio}` : ""}. Regime encontrado: {empresa.regime ?? "não identificado"}.</Text>
          {empresa.regime === "simples" && !explicacao && (<>
            <Text style={e.rotulo}>Faturamento dos últimos 12 meses (R$)</Text>
            <TextInput style={e.entrada} keyboardType="decimal-pad" value={extra} onChangeText={setExtra} placeholder="150.000,00" />
          </>)}
          {!explicacao ? (
            <Botao titulo="Calcular minha alíquota" variante="escuro" carregando={ocupado} onPress={() => rodar(async () => {
              const fat = Math.round(Number(extra.replace(/\./g, "").replace(",", ".")) * 100) || 0;
              const r = await api<{ aliquota: number | null; explicacao: string }>(`/api/empresas/${empresa.id}/aliquota?faturamento12m=${fat}`);
              setExplicacao(r.explicacao); setValor(r.aliquota != null ? String(r.aliquota).replace(".", ",") : "");
            })} />
          ) : (<>
            <Text>{explicacao}</Text>
            <Text style={e.rotulo}>Alíquota de ISS (%) — confirme ou corrija</Text>
            <TextInput style={e.entrada} keyboardType="decimal-pad" value={valor} onChangeText={setValor} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Switch value={contador} onValueChange={setContador} /><Text>Conferido pelo meu contador</Text></View>
            <Botao titulo="Confirmar" carregando={ocupado} desativado={empresa.regime !== "mei" && !valor} onPress={() => patch({ aliquota_iss: empresa.regime === "mei" ? 0 : Number(valor.replace(",", ".")), aliquota_status: contador ? "conferida_contador" : "confirmada", concluir: "regime_aliquotas" })} />
          </>)}
        </>)}

        {etapa === "email_avisos" && (<>
          <Text style={e.suave}>Para onde vão confirmações de nota, recibos e alertas.</Text>
          <TextInput style={e.entrada} keyboardType="email-address" autoCapitalize="none" value={valor} onChangeText={setValor} />
          <Botao titulo="Salvar" carregando={ocupado} desativado={!valor} onPress={() => patch({ email_avisos: valor, concluir: "email_avisos" })} />
          {emailLogin && <Botao titulo={`Usar o mesmo do login`} variante="secundario" onPress={() => patch({ email_avisos: emailLogin, concluir: "email_avisos" })} />}
        </>)}

        {etapa === "telefone" && (<>
          <TextInput style={e.entrada} keyboardType="phone-pad" value={valor} onChangeText={setValor} placeholder="(11) 90000-0000" />
          <Botao titulo="Salvar" carregando={ocupado} desativado={!valor} onPress={() => patch({ telefone: valor, concluir: "telefone" })} />
        </>)}

        {etapa === "certificado" && empresa && (<>
          <Text>Não precisa ser agora. O certificado só é pedido na hora de emitir a primeira nota real, porque o governo exige que cada nota enviada por sistema seja assinada com ele.</Text>
          <Text style={e.suave}>Se quiser enviar já: escolha o arquivo .pfx (A1) e digite a senha. Ele fica guardado criptografado e só é aberto para assinar suas notas.</Text>
          <Text style={e.rotulo}>Senha do certificado</Text>
          <TextInput style={e.entrada} secureTextEntry value={valor} onChangeText={setValor} />
          <Botao titulo="Escolher arquivo e enviar" carregando={ocupado} desativado={!valor} onPress={() => rodar(async () => {
            const doc = await DocumentPicker.getDocumentAsync({ type: ["application/x-pkcs12", "*/*"], copyToCacheDirectory: true });
            if (doc.canceled || !doc.assets[0]) return;
            const a = doc.assets[0];
            const fd = new FormData();
            fd.append("arquivo", { uri: a.uri, name: a.name, type: "application/x-pkcs12" } as unknown as Blob);
            fd.append("senha", valor);
            await api(`/api/empresas/${empresa.id}/certificado`, { method: "POST", body: fd });
            setEmpresa({ ...empresa, etapas_concluidas: [...empresa.etapas_concluidas, "certificado"] });
          })} />
        </>)}

        {etapa === "dados_fiscais" && (<>
          <Text style={e.rotulo}>Inscrição municipal</Text>
          <TextInput style={e.entrada} value={valor} onChangeText={setValor} />
          <Botao titulo="Salvar" carregando={ocupado} onPress={() => patch({ ...(valor ? { inscricao_municipal: valor } : {}), concluir: "dados_fiscais" })} />
        </>)}

        {erro && <Text style={e.erro}>{erro}</Text>}
        {etapa !== "cnpj" && <Text onPress={() => patch({ pular: etapa })} style={[e.suave, { textAlign: "center", padding: 8 }]}>Fazer depois</Text>}
      </View>
    </ScrollView>
  );
}
