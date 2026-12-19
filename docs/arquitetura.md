# Arquitetura

## Fluxo de uma nota

1. O cliente conversa no chat (`/api/chat`). A IA (modelo configurado no painel; padrão Claude Haiku 5.5, o mais barato) só preenche campos do rascunho com saída estruturada. Quem decide o que falta e calcula impostos é `@nfj/core`.
2. Com o rascunho completo, o cliente confere o resumo e toca em Emitir (`/api/notas/:id/emitir`).
3. `decidirCobranca` escolhe, nesta ordem: notas grátis de boas-vindas, saldo do plano, créditos de indicação, excedente do plano, taxa avulsa. O consumo é atômico no banco (`consumir_cobranca`).
4. Se houver valor, gera um Pix no gateway configurado e a nota fica em `aguardando_pagamento`. O webhook do gateway (ou o simulador) confirma e libera.
5. O site chama o serviço de assinatura (`services/signer`), que reserva o número da DPS, decifra o certificado em memória, monta e assina o XML e envia ao Sistema Nacional com TLS mútuo.
6. Resultado: `autorizada` (guarda chave e XML), `rejeitada` (a IA explica; reemissão não paga de novo) ou `na_fila` (órgão fora do ar).

## Segurança

- Certificados A1: cada um cifrado com uma chave própria (AES-256-GCM), embrulhada pela chave mestra do serviço de assinatura. Em produção, a chave mestra deve ir para um KMS do provedor de nuvem (a interface `Cofre` já separa isso). O painel e o site nunca leem o certificado; o cliente pode apagá-lo.
- Chaves de API (IA, gateway): cifradas no banco com `APP_SECRETS_KEY`, cadastradas pelo painel.
- RLS em todas as tabelas: cliente vê só o que é dele; admin vê tudo; mudanças de status e saldo passam só pelo servidor.
- Toda ação do administrador vai para a tabela `auditoria`.

## O que ainda falta (próximas etapas)

- Validar o XML da DPS contra os XSD oficiais vigentes e emitir a primeira nota real na produção restrita com um certificado A1 de teste.
- Cancelamento e substituição de nota (evento no Sistema Nacional) e DANFSe em PDF.
- Renovação automática dos planos (hoje cada mês é cobrado por Pix ou cartão avulso; falta cobrar a renovação e o cartão recorrente do Mercado Pago). Adaptadores Asaas e Pagar.me, se um dia forem necessários.
- Envio de e-mails (confirmações, alertas, convites) e lembretes automáticos (cadastro parado, certificado vencendo, notas recorrentes).
- Fila de reenvio automático para notas `na_fila`.
- Verificação em duas etapas obrigatória para administradores.
- NF-e e NFC-e (fase 2).
