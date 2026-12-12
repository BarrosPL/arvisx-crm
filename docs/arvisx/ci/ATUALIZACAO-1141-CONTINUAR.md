# Atualização DeskcommCRM → ArvisX: onde parou (12/12/2026, tarde)

## 12/12: CI do PR #44 verde (estado ao parar)
Sem merge, sem deploy, PR segue rascunho. Verde em `bb4e30dbd`: ci 48981979700 e e2e 48981979601.
Depois, em commits separados, `e0fb1897d` e o seguinte: o cartão único do Vix (ids dos runs no relato ao coordenador).

Corrigido (causa e correção):
- Teto de 31 ferramentas por agente estourou no merge (reter 44, organizar 34). Ferramentas compartilhadas
  voltaram aos pacotes do Deskcomm, leituras só do ArvisX viraram `manual: true`, propostas foram para
  `vender` e o opt-out para `escalar`. Medido: atender 31, vender 28, reter 31, escalar 27, organizar 30,
  evoluir 5. **Decisão de produto para o Lucas conferir.**
- Telas novas da 1.145 nos planos (13/27/45 = 85) e rotas de API novas no mapa do plano.
- Filtro de entrada arma o teto de respostas (#5938); `p_ator` no 4517; `not.in` no banco em memória.
- Rondônia como nome próprio, white-label reselado, confirmação sem empresa pela ponte.
- CHANGELOG: o texto do ArvisX foi para `docs/arvisx/CHANGELOG-ARVISX.md` (tela de novidades tem teto de 30000 bytes).
- Migration 9840 (políticas do assistente com `(select auth.uid())`) e invariantes ajustados.
- Invariante das leituras do Vix: `agendaAuthority` do Amigo usa `createAdminClient()`; o teste aponta o
  admin para o PostgREST efêmero (antes esperava `fetch failed` e estourava 30 s).
- Editor de follow-up e automação: `--altura-do-editor` não descontava `--folha-vao` (18 px). A página
  rolava, e o screenshot de página inteira redimensionava a janela e fechava o popover do gatilho.
- Baseline: comentário do CHECK de provider encurtado (o teste do Zernio procura `'zernio'` a 300 chars).
- e2e: rótulos do ArvisX (preço em R$, rodapé "Guia de uso", menu "Folha suave"); painel do Vix com as
  boas-vindas marcadas como vistas; alvo do canvas com `ratio: 0.999` (subpixel do zoom do React Flow).
- Layout de /app: primeiro caso do teste do convite com 60 s (importação fria passou dos 15 s no CI).

Cartão do assistente (decisão do Lucas): Configurações › Empresa tem um cartão só, "Vix", com a chave
"Ajudar nos editores de follow-up e automação" (rota `/api/v1/settings/assistente-do-crm`, a mesma do
cartão do Deskcomm, que saiu da tela e ficou no código). A chave só aparece com o `studio` instalado.
Limite: o cartão do Vix só existe com o Vix ligado na instalação; sem ele, a chave dos editores não aparece.

Falta: merge e deploy (com o coordenador).

## 11/12/2026, noite

**Estado atual:** a branch `upstream/sync-deskcomm-1141` traz agora o Deskcomm até a **1.145** (main de 11/12), e não
só a 1.141. Ela foi enviada ao GitHub e está no **PR rascunho #44** (BarrosPL/arvisx-crm). Nada foi para a `main` nem
para produção.

## Feito em 11/12
- Merge com a `main` do ArvisX (120dd2dd2): a devolução ao automático fica liberada para qualquer pessoa da equipe
  (decisão do dono em 11/12).
- Migration 9838: `fn_conversation_assign` de 8 argumentos com a regra do setor. A 9837 criava uma sobrecarga
  de 7 argumentos, e as chamadas ficavam ambíguas.
- Migration 9839: `fn_lead_sector_owners()` e a regra do setor de volta nas policies de leitura do negócio. A 9313
  do upstream tinha trocado essas policies por `fn_lead_scope()`.
  - Limite conhecido: `fn_cadencias_provisionar()` recria as policies das cadências sem a regra do setor se o
    módulo for provisionado depois.
- Merge da 1.145 (dc120cd86): 23 conflitos.
  - Os dois cartões de assistente ficam em Configurações › Empresa: o do ArvisX foi para `_assistente-vix.tsx`.
  - Anexos com um teto só (`MAX_MEDIA_BYTES`).
  - Silêncio da IA: o fluxo novo do upstream com a janela da organização.
  - Passagem entre colegas mais o aviso de passagem pendente do upstream.
  - LGPD: comentários, assistente e clique Meta juntos.
  - Traduções: a união das duas versões, sem nenhum valor conflitante.
  - CHANGELOG: o "Não lançado" do ArvisX fica acima das versões 1.142 a 1.145.
  - README: fica o do ArvisX.
- As 14 migrations novas do upstream (9636 a 9689) foram acrescentadas à `migracoes-pos-baseline.txt` (306 linhas).
  Nenhuma delas redefine função de migration 98xx do ArvisX.
- Conferência do baseline: em nenhuma função a versão nova do upstream ou a do ArvisX ficou escondida por outra
  definição posterior (script `ultdef.py`, comparando a última definição).
- Comentários do Instagram: o upstream criou `channel_comments` (canal Zernio) e o ArvisX tem `social_comments`
  (Meta direto). São tabelas e caminhos diferentes.
- `tsc` zerado (precisa de `NODE_OPTIONS=--max-old-space-size=12288`). Os testes dos arquivos com conflito estão
  verdes: 55 arquivos, mais 74 de schemas e automações.
- `peso-das-ferramentas` medido: 54177 = 53548 + 272 + 357 (as duas ferramentas da hotelaria).

## Falta
1. CI do PR #44 verde. As falhas do CI se comparam com a lista de 09/12 abaixo e com a base do comentário do PR #10.
2. `pnpm lint` e `pnpm test:db` locais (rodando no fim da noite de 11/12; logs em `%TEMP%/sync/lint.log` e `db3.log`).
3. `pnpm build` e conferência visual.
4. Tirar o PR do rascunho, fazer o merge na `main` e o redeploy do `crm` no Easypanel (`createDotEnv: true`).
   Depois, ler o log do `init` (backup e as migrations) e fazer o teste de fumaça (`/api/v1/health`, `/` 200,
   `/app` 307).

---

## Registro de 09/12/2026

Branch local `upstream/sync-deskcomm-1141` (worktree `C:/Users/lcsin/Desktop/arvisx-sync`), commit de merge
com pais `4c882e9ac` (main ArvisX) e `f2516d191` (deskcomm/main). **Sem push.** Nada foi para a `main` nem para produção.
O dono autorizou concluir e fazer o deploy se tudo estiver ok.

## Feito
- Merge completo de `deskcomm/main` (1.141). 194 arquivos em conflito resolvidos: marca, cobrança, onboarding e
  Vix do ArvisX vencem; correções, contratos de API e schema do upstream vencem; o resto combina os dois lados.
- Migrations: 205 do upstream acrescentadas a `deploy/arvisx/crm/migracoes-pos-baseline.txt` (288 linhas).
  - 9342 e 9471 ganharam `meta_social` nas constraints de provider. Sem isso o `init.sh` parava na 9342 em
    produção, e isso foi provado: a constraint original é violada pelas linhas `meta_social`.
  - 9832 (nova): regrava `fn_channel_sessions_ligacao_ao_provedor_e_do_servidor` (9328 + 9800) e chama
    `fn_aplicar_travas_de_suporte()` (`contact_identities` e `catalog_feed_sources` ficavam sem `support_write_*`).
  - 9313, 9332, 9343 e 9434 do upstream com timestamp +1 s (colidiam com 9803, 9807, 9805 e 9809).
  - Cenário A (baseline da main ArvisX + linha `meta_social` + as 206 novas): aplica tudo; schema igual ao de
    instalação nova, salvo comentários e as policies `org_suspensa` extras em `ai_router_decisions`.
  - Cenário B (baseline mesclado + as 288): aplica tudo; schema idêntico ao baseline puro.
  - 27 testes de migration/baseline passam (rodar com `--testTimeout=180000`; com a máquina carregada eles estouram os 15 s).
- Typecheck: 0 erros às 14h26. **Reconferir**: houve correções de teste depois disso.

## Falta
1. `NODE_OPTIONS=--max-old-space-size=12288 npx tsc -p tsconfig.typecheck.json --noEmit` (precisa de 12 GB de heap).
2. `npx vitest run` e corrigir só as falhas causadas pelo merge. Às 13h45 eram 68 arquivos (lista abaixo); boa
   parte também falha na `main` ArvisX ou no upstream (ambiente Windows). Use as listas abaixo para separar.
   Pendências conhecidas que os agentes reportaram:
   - `i18n-dos-emails`: textos ArvisX dos e-mails sem entrada es/en no dicionário.
   - `mcp-tarefas` e `escrita-por-token-mcp-4516`: adaptar ao shape do ArvisX (`crm_complete_task`).
   - `peso-das-ferramentas`: os tetos são estimativa; medir.
   - `signUp-contratacao`: o schema agora exige `aceite_termos`.
3. `pnpm lint` e `pnpm build`.
4. Conferência visual (login, menu, kanban, Inbox, agenda, contatos, configurações).
5. Merge na `main`, push (o CI publica `ghcr.io/barrospl/*:main`) e redeploy do serviço `crm` no Easypanel.
   Depois do redeploy, ler o log do `init` (backup e as 206 migrations) e rodar o teste de fumaça.
   Conferir `WAHA_NOWEB_WA_VERSION` no `.env` (vazio = `auto-web`).

## Falhas de teste: medição de 13h45 (pós-merge, antes das últimas correções)
```
app/actions/auth/signUp-contratacao.test.ts
app/api/v1/admin/cobranca/planos/[id]/route.test.ts
app/api/v1/contacts/[id]/personal/route-efeitos.test.ts
app/app/connections/page.test.tsx
app/app/kanban/page.test.tsx
components/auth/SignupForm-contratacao.test.tsx
components/connections/RedesSociaisClient.webhook.test.tsx
curso/licoes-apontam-para-a-tela.test.ts
lib/agent-engine/agent/traco-do-turno.test.ts
lib/agent-engine/edge/llm/run-model-call.test.ts
lib/auth/provision-contratacao.test.ts
lib/auth/schemas.test.ts
lib/email/templates/i18n-dos-emails.test.ts
lib/followup/agent-followup-gate-roteador.test.ts
lib/mcp/tools/agendamento-amigo.test.ts
lib/mcp/tools/agendamento-sala.test.ts
lib/mcp/tools/conversations-historico-autor.test.ts
lib/schemas/cobranca-plano.test.ts
tests/unit/a-ferramenta-que-consulta-e-marca.test.ts
tests/unit/agenda-recusa-ensina-o-que-existe.test.ts
tests/unit/as-extensoes-do-setup-dizem-o-mesmo.test.ts
tests/unit/auditoria-colunas-traduzidas.test.tsx
tests/unit/canal-do-robo-desconectar-com-receptor-http.test.ts
tests/unit/canal-zernio-vocabulario.test.ts
tests/unit/contador-de-tarefas.test.tsx
tests/unit/contraste-dos-tokens-de-base.test.ts
tests/unit/convite-nao-cai-no-onboarding.test.tsx
tests/unit/convivencia-humano-e-ia.test.ts
tests/unit/defasagem-dos-readmes.test.ts
tests/unit/e2e-contexto-proprio-espera-a-revelacao.test.ts
tests/unit/encerramento-seguro.test.ts
tests/unit/entrar-com-google-some-com-provedor-desligado.test.tsx
tests/unit/filtro-de-entrada-avisa-falso-positivo.test.ts
tests/unit/i18n-espanhol-cobre-a-tela.test.ts
tests/unit/instalador-senha-do-primeiro-acesso.test.ts
tests/unit/llm-calls-grava-passos-e-composicao.test.ts
tests/unit/mcp-agendamento-tools.test.ts
tests/unit/mcp-consulta-de-proposta.test.ts
tests/unit/mcp-contatos-duplicados.test.ts
tests/unit/mcp-escrita-de-agenda-tem-horario-local.test.ts
tests/unit/mcp-eventos-do-negocio.test.ts
tests/unit/mcp-fechar-conversa.test.ts
tests/unit/mcp-historico-com-autoria.test.ts
tests/unit/mcp-read-governance.test.ts
tests/unit/mensagem-por-token-nomeia-a-integracao.test.ts
tests/unit/menu-classes-estaveis.test.tsx
tests/unit/modulo-contrato-congelado.test.ts
tests/unit/modulo-quadro-so-pela-ponte.test.ts
tests/unit/onboarding-frases-do-novo-tenant.test.tsx
tests/unit/pacote-reserva-vaga-da-critica.test.ts
tests/unit/passagem-explicita-sobrevive-ao-classificador.test.ts
tests/unit/peso-das-ferramentas.test.ts
tests/unit/planos-comparativo.test.tsx
tests/unit/planos-distribuicao-das-telas.test.ts
tests/unit/ponte-nao-monta-apenas-humano.test.ts
tests/unit/resposta-a-mao-carimba-request-id.test.ts
tests/unit/rota-de-erro-passa-pelo-fail.test.ts
tests/unit/sem-upstream-em-codigo-de-execucao.test.ts
tests/unit/sentry-tunel-alcancavel.test.ts
tests/unit/superficie-de-agente-no-catalogo.test.ts
tests/unit/superficie-do-cliente-admin-no-mcp.test.ts
tests/unit/telas-do-plano-cercas.test.ts
tests/unit/teto-do-atender-bate-com-a-recusa-da-spec.test.ts
tests/unit/texto-inteiro-nos-tres-caminhos.test.ts
tests/unit/token-por-area/leads.test.ts
tests/unit/token-por-area/propostas.test.ts
tests/unit/tool-read-nao-muta.test.ts
tests/unit/traco-do-turno-recusa-sem-efeito.test.ts
tests/unit/voz-em-canal-sem-nota-de-voz.test.tsx```

## Falham também na `main` ArvisX (pré-existentes no Windows)
```
curso/espanhol-demonstracao.test.ts
curso/exportacao.test.ts
curso/idioma.test.ts
curso/licoes.test.ts
curso/manifesto-jornadas.test.ts
curso/receitas-jornadas.test.ts
lib/theme.test.tsx
tests/unit/acesso-revogado-nao-espera-o-cache.test.ts
tests/unit/admin-rotas-respondem-mfa-required.test.ts
tests/unit/agent-version-columns-drift.test.ts
tests/unit/ai-agents.test.ts
tests/unit/assistente-provedor-cerca.test.ts
tests/unit/atualizacao-confere-regras-de-isolamento.test.ts
tests/unit/casca-do-app-ordem-dos-erros.test.tsx
tests/unit/casca-do-app-sem-idas-em-fila.test.tsx
tests/unit/casca-pede-verificacao-a-quem-tem-fator.test.tsx
tests/unit/chip-contraste-da-etiqueta.test.ts
tests/unit/confianca-do-handoff-nao-e-similaridade.test.ts
tests/unit/convite-caminhos-de-acesso.test.tsx
tests/unit/drain-loop-carrega-deps-sob-tsx.test.ts
tests/unit/e2e-apt-troca-espelho.test.ts
tests/unit/e2e-parte-4-fala-com-os-servicos-do-runner.test.ts
tests/unit/e2e-preparo-tenta-de-novo.test.ts
tests/unit/e2e-supabase-start-tenta-de-novo.test.ts
tests/unit/escrita-em-organizations-usa-cliente-admin.test.ts
tests/unit/executor-proprio-so-roda-o-que-e-nosso.test.ts
tests/unit/fachada-segue-o-idioma-do-visitante.test.tsx
tests/unit/faixa-de-conexao-caida-vem-do-seam.test.tsx
tests/unit/faixa-respeita-os-canais-do-atendente.test.tsx
tests/unit/followups-de-demonstracao-sao-possiveis.test.ts
tests/unit/funil-arquivado-abre-em-leitura-quadro.test.tsx
tests/unit/funil-arquivado-quadro-em-leitura.test.tsx
tests/unit/guarda-da-release-confere-identidade.test.ts
tests/unit/guarda-da-release-reconhece-o-corte.test.ts
tests/unit/imagens-ok-so-aceita-pulo-declarado.test.ts
tests/unit/inbox-recolher-painel-do-contato.test.tsx
tests/unit/jev-nunca-cala-bloqueia-nem-responde.test.ts
tests/unit/lang-das-telas-fora-do-app.test.tsx
tests/unit/layout-app-suspensao-antes-do-onboarding.test.tsx
tests/unit/lgpd-export-endereco.test.ts
tests/unit/lgpd-pacote-do-titular-paridade.test.ts
tests/unit/lgpd-pdf-campos-personalizados.test.ts
tests/unit/lgpd-pdf-cpf-mascarado.test.ts
tests/unit/lgpd-pdf-meet.test.ts
tests/unit/lgpd-pdf-propostas.test.ts
tests/unit/lgpd-pdf-replies.test.ts
tests/unit/lgpd-pdf-transcricao.test.ts
tests/unit/lgpd-runner-junta-o-filho.test.ts
tests/unit/marca-na-fachada-de-acesso.test.tsx
tests/unit/namespace-das-imagens.test.ts
tests/unit/nome-da-agenda-nunca-vai-ao-cliente.test.ts
tests/unit/painel-nao-promete-o-que-nao-cumpre.test.ts
tests/unit/populacao-do-proximo-nnnn.test.ts
tests/unit/rascunho-superado-nao-e-regravado.test.ts
tests/unit/release-chega-na-lp.test.ts
tests/unit/rotulo-do-contato.test.ts
tests/unit/sem-identificador-de-producao.test.ts
tests/unit/sem-marcador-de-conflito.test.ts
tests/unit/servidor-nao-importa-valor-de-modulo-cliente.test.ts
tests/unit/standalone-canvas-closure.test.ts
tests/unit/tag-em-lote-mostra-existentes.test.tsx
tests/unit/tailwind-tokens.test.ts
tests/unit/turno-da-prova-junta-o-filho.test.ts
tests/unit/worker-pid1-drena-envio-em-voo.test.ts
workers/agent-worker/prazo-do-shutdown-comeca-no-sinal.test.ts```

## Falham também no upstream 1.141
```
app/api/v1/ai/followup-flows/midia/route.test.ts
app/api/v1/materiais/route.test.ts
app/api/v1/prospecting/arquivo/route.test.ts
curso/espanhol-demonstracao.test.ts
curso/exportacao.test.ts
curso/idioma.test.ts
curso/licoes.test.ts
curso/manifesto-jornadas.test.ts
curso/marca.test.ts
curso/receitas-jornadas.test.ts
lib/audit/cerca-de-metadata-do-modulo-nas-rotas.test.ts
tests/unit/acesso-revogado-nao-espera-o-cache.test.ts
tests/unit/admin-rotas-respondem-mfa-required.test.ts
tests/unit/agent-version-columns-drift.test.ts
tests/unit/ai-agents.test.ts
tests/unit/atualizacao-confere-regras-de-isolamento.test.ts
tests/unit/canal-consulta-por-organizacao.test.ts
tests/unit/casca-do-app-sem-idas-em-fila.test.tsx
tests/unit/chip-contraste-da-etiqueta.test.ts
tests/unit/confianca-do-handoff-nao-e-similaridade.test.ts
tests/unit/e2e-apt-recupera-dns.test.ts
tests/unit/e2e-apt-troca-espelho.test.ts
tests/unit/e2e-parte-4-fala-com-os-servicos-do-runner.test.ts
tests/unit/e2e-preparo-tenta-de-novo.test.ts
tests/unit/e2e-supabase-start-tenta-de-novo.test.ts
tests/unit/executor-proprio-so-roda-o-que-e-nosso.test.ts
tests/unit/faixa-respeita-os-canais-do-atendente.test.tsx
tests/unit/followups-de-demonstracao-sao-possiveis.test.ts
tests/unit/funil-arquivado-quadro-em-leitura.test.tsx
tests/unit/guarda-da-release-confere-identidade.test.ts
tests/unit/guarda-da-release-reconhece-o-corte.test.ts
tests/unit/historico-de-cliques-ctwa-um-so.test.ts
tests/unit/imagens-ok-so-aceita-pulo-declarado.test.ts
tests/unit/lgpd-export-endereco.test.ts
tests/unit/lgpd-pacote-do-titular-paridade.test.ts
tests/unit/lgpd-pdf-campos-personalizados.test.ts
tests/unit/lgpd-pdf-cpf-mascarado.test.ts
tests/unit/lgpd-pdf-meet.test.ts
tests/unit/lgpd-pdf-propostas.test.ts
tests/unit/lgpd-pdf-replies.test.ts
tests/unit/lgpd-pdf-transcricao.test.ts
tests/unit/lgpd-runner-junta-o-filho.test.ts
tests/unit/namespace-das-imagens.test.ts
tests/unit/nome-da-agenda-nunca-vai-ao-cliente.test.ts
tests/unit/populacao-do-proximo-nnnn.test.ts
tests/unit/rascunho-superado-nao-e-regravado.test.ts
tests/unit/release-chega-na-lp.test.ts
tests/unit/sem-identificador-de-producao.test.ts
tests/unit/sem-marcador-de-conflito.test.ts
tests/unit/servidor-nao-importa-valor-de-modulo-cliente.test.ts
tests/unit/standalone-canvas-closure.test.ts
tests/unit/tailwind-tokens.test.ts
tests/unit/token-por-area/conversas.test.ts
tests/unit/turno-da-prova-junta-o-filho.test.ts
tests/unit/volta-de-fora-nao-sai-por-302.test.ts
tests/unit/worker-pid1-drena-envio-em-voo.test.ts
workers/agent-worker/prazo-do-shutdown-comeca-no-sinal.test.ts```
