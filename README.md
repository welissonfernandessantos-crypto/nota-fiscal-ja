# Nota Fiscal Já

Emissão de nota fiscal de serviço (NFS-e) conversando com uma IA. App para Android e iOS, site para clientes e painel do administrador.

Nenhum dado do dono da plataforma fica no código: a primeira pessoa que entra vira administrador e configura empresa, recebimento, preços, chave da IA e textos legais pelo próprio painel.

## Como está organizado

| Pasta | O que é |
|---|---|
| `packages/core` | Regras de negócio puras: preços e cobrança, notas grátis, Simples Nacional, rascunho da nota, validação de CPF/CNPJ |
| `packages/nfse` | Sistema Nacional NFS-e: XML da DPS, abertura do certificado A1, assinatura XMLDSig, cliente da API com TLS mútuo |
| `services/signer` | Serviço de assinatura isolado. Único processo que consegue abrir os certificados (criptografia em envelope AES-256-GCM) |
| `apps/web` | Next.js: site público, área do cliente, painel admin e as APIs usadas também pelo app |
| `apps/mobile` | Expo (React Native): app iOS/Android com login Google/Apple, chat de emissão, notas, extrato bancário, balanço e conta |
| `supabase/migrations` | Banco Postgres com segurança por linha (RLS), primeiro usuário vira admin |

Mais detalhes em [docs/arquitetura.md](docs/arquitetura.md).

## Rodando localmente

Pré-requisitos: Node 22, pnpm 10 e um projeto Supabase (pode ser o plano grátis).

1. `pnpm install`
2. No Supabase: rode as migrações de `supabase/migrations` (SQL editor ou `supabase db push`), ative os provedores **Google** e **Apple** em Authentication e adicione `http://localhost:3000/auth/callback` e `notafiscalja://auth` às URLs de redirecionamento.
3. Copie `apps/web/.env.example` para `apps/web/.env.local` e preencha. Gere as chaves com `openssl rand -base64 32` (`APP_SECRETS_KEY`, `SIGNER_TOKEN`).
4. Serviço de assinatura: defina `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CERT_MASTER_KEY` (32 bytes em base64) e o mesmo `SIGNER_TOKEN`, e rode `pnpm dev:signer`.
5. `pnpm dev:web` e abra http://localhost:3000. O primeiro login vira administrador e abre o assistente de primeiro acesso.
6. App: copie `apps/mobile/.env.example` para `apps/mobile/.env` e rode `pnpm dev:mobile`.

Testes: `pnpm test`. Tipos: `pnpm typecheck`.

Supabase local (precisa de Docker): `npx supabase start` sobe o banco e o login já com as migrações aplicadas.

## Modo demonstração

Com `NEXT_PUBLIC_MODO_DEMO=1`, dá para testar o fluxo inteiro sem chave da IA, sem certificado e sem gateway:

- Um assistente por regras faz o papel da IA (se nenhuma chave da Anthropic estiver cadastrada no painel). Ele entende frases como "nota de 3 mil pra Padaria Bom Pão, consultoria de dezembro".
- A emissão devolve uma nota simulada (chave começando com `DEMO`, XML marcado "sem valor fiscal"). O certificado deixa de ser exigido.
- O Pix é simulado, com botão "Simular pagamento".
- Aparece "Entrar como visitante" no login (ative **Anonymous sign-ins** em Authentication no Supabase). O primeiro a entrar vira administrador.
- Uma faixa no topo avisa que nada tem valor fiscal. **Nunca ligue em produção.**

### Publicar um link de teste (Vercel + Supabase, planos grátis)

1. No Supabase, crie um projeto, rode as migrações de `supabase/migrations` no SQL Editor (na ordem) e ative **Anonymous sign-ins** em Authentication > Sign In / Providers.
2. Na Vercel, importe este repositório com **Root Directory** `apps/web` e as variáveis: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (em Project Settings > API do Supabase), `APP_SECRETS_KEY` (`openssl rand -base64 32`), `NEXT_PUBLIC_SITE_URL` (o endereço da Vercel) e `NEXT_PUBLIC_MODO_DEMO=1`.
3. No Supabase, em Authentication > URL Configuration, coloque o endereço da Vercel como Site URL.

## Ambiente de testes

Por padrão a emissão usa a **produção restrita** do Sistema Nacional NFS-e (notas sem valor fiscal) e o gateway **simulado** (Pix de mentira com botão "Simular pagamento"). Os dois só mudam no painel, em Configurações.

### Pagamentos reais (Mercado Pago)

1. Crie a conta do Mercado Pago com o CNPJ da empresa dona da plataforma e cadastre uma chave Pix nela.
2. Em [Suas integrações](https://www.mercadopago.com.br/developers/panel/app), crie uma aplicação ("Pagamentos online", produto "Checkout Pro", tipo de API "API de Orders").
3. Copie o **Access Token** (primeiro o de **Credenciais de teste**, para o sandbox; depois o de **Credenciais de produção**, para valer. Os dois podem começar com `APP_USR-`).
4. Em Webhooks da aplicação, cole `https://SEU-SITE/api/pagamentos/webhook/mercadopago`, marque o evento **Order (Mercado Pago)** e copie a **assinatura secreta**.
5. No painel do app, em Configurações > Recebimento, escolha "Mercado Pago" e cole o Access Token e a assinatura secreta.

Pix aparece na própria tela (QR Code e copia e cola); cartão abre a página segura do Mercado Pago, e o número do cartão nunca passa pelo nosso servidor. A confirmação chega pelo webhook e é sempre conferida direto na API do Mercado Pago antes de liberar a nota ou o plano.

## Extrato bancário e balanço

A aba **Extrato** recebe o arquivo exportado pelo banco (OFX, também chamado de "Money", ou CSV), categoriza cada movimentação sozinha e permite lançar entradas e saídas à mão. Enviar o mesmo período de novo não duplica nada. A aba **Balanço** mostra quanto entrou, quanto saiu, quanto sobrou, o gráfico por mês e para onde foi o dinheiro; quem emite nota vê também o faturado em notas e os maiores clientes.

Funciona para quem não emite nota: no cadastro, "Não tenho CNPJ (sou autônomo)" entra só com CPF e nome. Essas contas não emitem nota (a aba Emitir oferece ajuda para abrir o CNPJ) e aparecem no painel admin como oportunidade de abertura de empresa.

Banco: rode `supabase/migrations/20261220000000_extrato_balanco.sql`.
