# Comentários sociais — Instagram, Facebook e o agente de comentários

> **Para quem é:** quem administra a instalação (o app da Meta), quem liga os comentários numa
> empresa e quem mantém o código.
> **O que cobre:** a porta de entrada dos comentários das duas redes e o **agente de IA de
> comentários** (spec [`docs/arvisx/specs/agente-de-comentarios.md`](../arvisx/specs/agente-de-comentarios.md),
> entregas 1 a 7). O que já existia antes do agente (receber, guardar, avisar sistema externo,
> responder pela API, MCP e tela, o modo por conexão) continua descrito em
> [`comentarios-do-instagram.md`](comentarios-do-instagram.md); este documento não repete, aponta.
> **Mapa:** [`docs/architecture/comentarios-sociais.architecture.json`](../architecture/comentarios-sociais.architecture.json).
> **Guia de uso (para a empresa):** [`docs/arvisx/AGENTE-DE-COMENTARIOS.md`](../arvisx/AGENTE-DE-COMENTARIOS.md).
> **Estado em 15/12/2026:** na `main` (PRs #50, #77 e #78 e anteriores, migrations 9841 a 9845).
> Nada foi testado contra a Meta com conta real: tudo o que depende da Meta está marcado
> **A CONFIRMAR** na seção 9.

Legenda: **CONFIRMADO** = provado por código e teste desta `main`; **A CONFIRMAR** = depende de
conta real da Meta.

---

## 1. O que existe, em uma tabela

| Peça | Onde | Doc |
|---|---|---|
| Comentário do Instagram chega, é guardado, avisa sistema externo | `lib/channels/meta-social/comentarios.ts`, tabela `social_comments` | `comentarios-do-instagram.md` §1–8 |
| Comentário da página do Facebook (campo `feed`) | mesmo caminho, `rede = 'facebook'` (migration 9842) | `comentarios-do-instagram.md` §16 |
| Responder, ocultar, privada, criar contato — **uma regra** para tela, API, MCP e agente | `lib/comentarios/acoes.ts` | `comentarios-do-instagram.md` §9–14 |
| Modo por conexão: `off` / `registrar` (simula) / `real` | `channel_sessions.metadata.comentarios_modo` | `comentarios-do-instagram.md` §4 |
| **Agente de comentários** (tipo de agente novo, `ai_agents.channel = 'comments'`) | `lib/comentarios/agentes/` | este doc §2–7 |
| Fila de aprovação (Para aprovar / Todos / Com a equipe) | `app/app/inbox/comentarios/` | este doc §5 |

TikTok está **fora** desta entrega (decisão do dono em 12/12/2026).

## 2. O agente: o que é e onde mora

Um agente de comentários é um `ai_agents` com `channel = 'comments'` e uma linha em
`agentes_de_comentarios` (a **operação**: ações ligadas, autonomia, funil, limites). Ele não é
destino de conversa (fica fora de `/api/v1/ai/agents/assignable`) e não precisa de número.

- **Versão** (rascunho → Publicar): instruções, modelo, chave e conhecimento. A 9844 deixa
  `fn_publish_ai_agent_version` publicar sem canal de conversa quando `channel = 'comments'`.
- **Operação** (vale na hora, sem publicar): as cinco ações (responder em público, chamar no
  privado, criar contato e negócio, ocultar ofensivo, passar para a equipe), autonomia, funil e
  etapa, "Responder respostas" (P8, desligado), "Pode dizer preço em público" (P11, desligado),
  "Também em anúncios" (P17, ligado), teto de respostas por hora.
- **Regras por conexão** (`agentes_de_comentarios_canais`): vários agentes por conexão, com
  filtro por publicação, anúncio ou palavra, prioridade e um padrão. A regra de quem atende é
  código puro em `lib/comentarios/agentes/roteamento.ts` (`rotearComentario`); a ordem está no
  bloco "Regra de roteamento" do topo da spec.

## 3. O turno: do comentário à decisão (CONFIRMADO)

1. O INSERT em `social_comments` dispara `trg_social_comments_enfileira_turno`, que enfileira
   um job `comment_turn` na **mesma transação**, com chave única por comentário
   (`job_queue_comment_turn_unico_idx`). Reentrega do webhook não cria segundo turno.
2. O worker (`lib/comentarios/agentes/motor/turno.ts`) roteia, roda o **pré-filtro sem IA**
   (`pre-filtro.ts`: emoji, marcação, comentário da própria conta, lista de ofensa/spam,
   comentário com mais de 48 h), confere o **teto por hora** e o **orçamento de IA**
   (`podeGastarComIa`).
3. Chama o modelo (`llm_calls.purpose = 'comment_turn'`, ponto de IA `comment_turn` herdando o
   modelo da versão publicada) e, em paralelo, `classifyJailbreak` sobre o comentário.
4. Valida a decisão por Zod (`decisao.ts`), tira ações desligadas e passa pelos **guardrails**
   (`guardrails.ts`): lastro comercial (preço só se estiver no material da empresa lido no
   turno), dado pessoal em público, vocabulário interno, vazamento das instruções, palavrão,
   resposta repetida em 24 h, uma pública por autor por publicação em 24 h.
5. Grava em `decisoes_de_comentario` (`aguardando`, ou `executada` quando é só `sem_acao`) e o
   comentário vai a `sugerido`. O Traço do turno fica nas `etapas` da decisão.

Teto estourado ou orçamento barrado: o comentário fica `novo` e a Central recebe **um** aviso
aberto por conexão (teto) ou por agente (orçamento).

## 4. "Responder sozinho" (CONFIRMADO, entrega 6)

Com a autonomia em "Responder sozinho", o turno executa a decisão logo depois de gravar
(`executarSozinho`). A execução é **a mesma** da aprovação da fila:
`lib/comentarios/agentes/execucao.ts` (`executarAcoes`, na ordem da spec §5.6, parando na
primeira falha), chamada por `responderSozinho` em `aprovacao.ts`.

- **Quem age:** o ator `ai_agent` (id do agente), `metadata.via = "agente"` e a decisão como
  origem; auditoria `social_comment.executado_pelo_agente`. A decisão fecha sem aprovador, então
  a taxa da aba Autonomia mede só o que uma pessoa revisou.
- **Conferência antes de agir:** ação desligada depois do turno, falta de funil para
  `criar_lead` ou decisão já fechada → o agente não age e a decisão fica na fila. Comentário
  apagado ou oculto na rede → `invalidada`.
- **Recusa que pede pessoa** (`resposta_incerta`, `escopo_ausente`, `canal_indisponivel`) →
  passa para a equipe com o motivo "O agente não conseguiu concluir: …".
- **Ritmo:** antes de uma pública, espera o que falta de 20 s desde a última pública do agente
  na mesma conexão, mais um sorteio de até 10 s. Limite conhecido: com mais de um worker, dois
  turnos podem medir a mesma pública anterior ao mesmo tempo.
- **Central:** "passado para a equipe" e "ocultado" viram aviso com `ref_kind =
  'social_comment'`, que leva a Comentários › Com a equipe.
- **Queda entre gravar e executar** deixa a decisão `aguardando`: falha para o lado da pessoa.
- Na conexão em `registrar`, a resposta sai **simulada** (nada é publicado).

## 5. A fila de aprovação (CONFIRMADO, entrega 5)

`/app/inbox/comentarios/aprovar` (Para aprovar), `/app/inbox/comentarios` (Todos) e
`/app/inbox/comentarios/equipe` (Com a equipe). Só **gerente e administrador** (P5); as rotas de
`/api/v1/social-comments/sugestoes/` exigem sessão de pessoa.

- Aprovar, editar e aprovar, descartar, "Responder eu mesmo".
- Dois aprovadores: a tela manda a `revision`; o segundo recebe 409 `sugestao_alterada`.
- Privada fora dos 7 dias → `vencida` (a tela abre a edição sem a privada).
- Texto editado com dado pessoal em público ou palavrão → 422 `avisos_na_edicao`; repetir com
  `confirmar_avisos: true` segue (P10, aviso e não bloqueio).
- Menu: item "Comentários" no grupo Atendimento com o número de sugestões, **só** na empresa com
  conexão direta com a Meta (decisão do dono em 15/12/2026).
- A resposta que o agente publicou sozinho leva o selo "Pelo agente <nome>".

## 6. A privada e o agente de atendimento (CONFIRMADO, entrega 6)

A privada do agente entra pela ingestão de sempre com `saidaDoAgente: true`: `sent_via = 'ai'`
e **não pausa** a IA da conversa (a privada de pessoa continua pausando). Quando o cliente
responde, o turno normal roda com o agente de atendimento do canal.

Desvio deliberado da spec: **não há nota de sistema na conversa**. O contexto do turno de
atendimento (`get-lead-context.ts`, `resolverComentariosDeOrigem`) lê o comentário de
`social_comments` na hora, pelo `social_comment_id` da mensagem, e o põe antes da privada no
histórico do modelo (até 500 caracteres). Motivo: uma nota viraria balão na tela, e copiar o
comentário para o `metadata` vazaria na anonimização (a LGPD redige o `body`, não o `metadata`).

## 7. Franquia do plano (CONFIRMADO, entrega 6, migration 9845)

Pela decisão P15, um comentário com resposta pública e/ou privada que **saiu de verdade** conta
como **uma conversa** da franquia. O executor carimba `decisoes_de_comentario.conta_na_franquia_em`
uma vez só, e `fn_ia_do_plano` soma as decisões carimbadas no ciclo cujo turno foi pago pela chave
da plataforma. Sugestão, simulada, ocultar e passar para a equipe não contam. Quem usa chave
própria não gasta franquia.

## 8. O que o operador faz (uma vez por instalação e por empresa)

**No app da Meta** (o roteiro completo do App Review está em
[`docs/arvisx/META-INSTAGRAM-MESSENGER.md`](../arvisx/META-INSTAGRAM-MESSENGER.md) §1.3 a §1.5):

1. Webhooks › objeto **Page**: assinar também `feed`. Objeto **Instagram**: `comments` e
   `live_comments`.
2. App Review, acesso avançado: `instagram_manage_comments` e `pages_read_engagement`
   (Instagram); `pages_manage_engagement`, `pages_read_user_content` e `pages_read_engagement`
   (Facebook). Elas são pedidas só no "Reautorizar para comentários", nunca no login normal.
3. Quem conecta a página precisa da tarefa **MODERATE** (e **MESSAGING** para a privada).

**No CRM, em cada empresa:** reautorizar para comentários no cartão da conexão, deixar a conexão
em **Registrando**, criar o agente em "Só sugerir", acompanhar a fila, passar a conexão para
**Ativo** e só então, se quiser, "Responder sozinho". Passo a passo em
[`AGENTE-DE-COMENTARIOS.md`](../arvisx/AGENTE-DE-COMENTARIOS.md).

Nada a fazer na VPS além de atualizar: as migrations 9841 a 9845 entram pelo kit.

## 9. A CONFIRMAR com conta real da Meta

Nada abaixo foi testado contra a Meta:

- a aprovação das permissões de comentário no App Review;
- o caminho exato da resposta pública no Facebook, o `from` do comentário e o `parent_id`;
- se o `from.id` do comentário do Facebook é o mesmo id da pessoa no Messenger (a LGPD depende);
- se a privada funciona em comentário de anúncio;
- o limiar de spam das redes para resposta repetida (o veto aqui é por texto idêntico em 24 h)
  e se 20 s entre públicas bastam;
- a lista completa do `comentarios-do-instagram.md` §7, §14 e §16.

## 10. O que ficou fora (e não está prometido na tela)

- Aprovar em lote; paginação da fila além das 50 mais antigas.
- Descartes como exemplo negativo no teste do agente (aprendizado automático).
- TikTok (decisão do dono).

**Sugestão parada (spec §15, anti-morte):** o cron diário `sugestao-parada` (12:10 no relógio do
scheduler; regra em `lib/comentarios/agentes/sugestao-parada.ts`) abre na Central UM aviso por agente
com sugestão `aguardando` há mais de 24 h (`kind = 'other'`, `ref_kind = 'ai_agent'`, título fixo
por idioma) e fecha o aviso do agente que não tem mais nenhuma. Quem fecha o aviso sem resolver a
fila recebe outro no dia seguinte. Organização parada fica de fora. Auditoria
`social_comment.sugestao_parada_avisada`, só quando abriu ou fechou aviso. Provado em
`lib/comentarios/agentes/sugestao-parada.test.ts`.

O que **cobre** a morte de um turno: o job `comment_turn` é um job comum da fila — preso em
`running` volta a `pending` pela recuperação de jobs (`lib/agent-engine/queue/queue.ts`), e
esgotado vira `dead` com aviso `job_dead` na Central.

## 11. Como foi provado

| O quê | Prova |
|---|---|
| Esquema, RLS e isolamento das 4 tabelas; publicar sem número | `tests/invariants/agente-de-comentarios-fundacao.test.ts` e `publicar-agente-de-comentarios.test.ts` (`pnpm test:db`) |
| Motor, guardrails, roteamento | unit em `lib/comentarios/agentes/motor/*.test.ts` e `roteamento.test.ts`; `tests/invariants/comment-turn-fila.test.ts` |
| Executor e "Responder sozinho" | `lib/comentarios/agentes/aprovacao.test.ts`; `tests/invariants/comment-turn-sozinho.test.ts` |
| Franquia | `tests/invariants/franquia-conta-comentario.test.ts` |
| Privada sem pausar e contexto de origem | `lib/channels/zernio/ingest-resposta-pelo-celular.test.ts`; `lib/agent-engine/edge/crm/comentario-de-origem.test.ts` |
| Tela do agente, fila, selo do agente | e2e `tests/e2e/agente-de-comentarios-tela.spec.ts` e `tests/e2e/fila-de-aprovacao-comentarios.spec.ts`, com as capturas em [`evidence/agente-de-comentarios/`](../../evidence/agente-de-comentarios/README.md) |

As provas pela tela usam a conexão em **Registrando** (a simulação do próprio produto) e o
provedor de IA controlado do CI: provam o que a equipe vê e o que o banco grava, não a Meta.
