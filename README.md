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
| `apps/mobile` | Expo (React Native): app iOS/Android com login Google/Apple, chat de emissão, notas, relatórios e conta |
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

## Ambiente de testes

Por padrão a emissão usa a **produção restrita** do Sistema Nacional NFS-e (notas sem valor fiscal) e o gateway **simulado** (Pix de mentira com botão "Simular pagamento"). Os dois só mudam no painel, em Configurações.
