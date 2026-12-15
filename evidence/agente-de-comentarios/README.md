# Evidência — agente de comentários (spec `docs/arvisx/specs/agente-de-comentarios.md`)

Capturas **reproduzíveis**: saem das specs e2e abaixo, na parte do CI que as roda, e foram
baixadas do artefato `evidencia-parte-N` da rodada indicada. Regenerar = rodar a spec de novo.

Ambiente de todas: banco do `supabase/baseline.sql`, conta de teste do seed de credenciais,
conexão com a Meta **semeada** em modo **Registrando** (as respostas ficam simuladas; nada é
chamado na Meta) e provedor de IA controlado do CI (`INTERNAL_AGENT_RUN_STUB`). Elas provam o
que a equipe vê e o que o banco grava; **não** provam a Meta (ver
`docs/integracao/comentarios-sociais.md` §9).

## Tela do agente — `tests/e2e/agente-de-comentarios-tela.spec.ts`

Rodada: CI do PR #78, commit `537325896` (15/12/2026). Arquivos 05 e 06: CI do PR da entrega 7.

| Arquivo | O que prova |
|---|---|
| `01-novo-agente-tipo.png` | "Criar novo" pergunta o tipo; "Comentários" pede o nome |
| `02-editor-instrucoes.png` | o editor abre na aba Instruções, com endereço próprio; rascunho salvo |
| `03-editor-acoes.png` | "Criar contato e negócio" só salva com o funil escolhido |
| `04-testar.png` | o Testar mostra a decisão sem gravar comentário nem decisão (o banco confirma 0 decisões) |
| `05-confirmar-responder-sozinho.png` | "Responder sozinho" pede confirmação com a frase da spec |
| `06-autonomia-sozinho.png` | confirmado, a tela avisa que o agente publica sem aprovação; o banco grava `autonomia = 'sozinho'` |

## Fila de aprovação — `tests/e2e/fila-de-aprovacao-comentarios.spec.ts`

Rodada: CI do PR #78, commit `537325896` (15/12/2026). Arquivo 05: CI do PR da entrega 7.

| Arquivo | O que prova |
|---|---|
| `fila-de-aprovacao/01-menu-com-contador.png` | o item "Comentários" do menu mostra quantas sugestões esperam |
| `fila-de-aprovacao/02-para-aprovar.png` | Para aprovar lista as sugestões com agente, motivo, ações e texto |
| `fila-de-aprovacao/03-editando.png` | editar a sugestão antes de aprovar |
| `fila-de-aprovacao/04-depois-de-resolver.png` | depois de aprovar, editar e descartar: o banco confirma `executada`, `editada` e `descartada`, e a resposta simulada |
| `fila-de-aprovacao/05-respondido-pelo-agente.png` | a resposta que o agente publicou sozinho aparece com o selo "Pelo agente <nome>" |

A mesma spec prova, sem captura: dois pedidos de aprovação simultâneos (só um executa, o outro
recebe 409) e o atendente sem acesso (a tela devolve ao Inbox, a rota responde 403).

## O que não tem captura

- A execução do "Responder sozinho" no worker (turno, ritmo, aviso na Central, franquia): é
  medida no Postgres em `tests/invariants/comment-turn-sozinho.test.ts` e
  `tests/invariants/franquia-conta-comentario.test.ts`, e no executor em
  `lib/comentarios/agentes/aprovacao.test.ts`.
- Qualquer coisa contra a Meta real (App Review pendente).
