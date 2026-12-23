# Plano técnico: Modelos prontos (instalador de pacotes por ramo)

Data: 22/12/2026. Estado: **plano para aprovação**. Nada foi feito ainda: nenhum código de
produção, nenhuma migration e nada na `main`.

- **Protótipo das telas:** `docs/arvisx/nichos/prototipo/index.html`. Abre direto no Chrome. As
  fotos em claro e escuro estão em `prototipo/_shots/`.
- **Conteúdo dos pacotes:** vem da análise aprovada (`Desktop\analise-nichos-arvisx\index.html`).
  Os textos foram passados para português do Brasil e estão em `prototipo/assets/pacotes.js`.

## 0. Em uma página

**O que é.** Um pacote por ramo é um arquivo versionado com a configuração pronta de um tipo de
negócio, por exemplo funis, campos, tags, respostas, agenda e a Equipe de IA com as regras do ramo.
Quem aplica o pacote é um instalador único, usando o mesmo código das telas do CRM. O Vix conduz a
instalação nos três modos que ele já tem.

**Regras que valem para tudo o que segue:**

1. **Só configura.** O pacote não cria contato, conversa nem negócio, e nada dele fala com o
   cliente final. Os agentes nascem em ensaio. Follow-ups e automações chegam desligados. Os modelos
   do WhatsApp chegam em rascunho, sem envio à Meta.
2. **Nunca sobrescreve, renomeia nem apaga o que a empresa já tem.** Quando um nome coincide, o
   instalador pergunta o que fazer.
3. **Rodar duas vezes dá o mesmo resultado.** Cada parte instala inteira ou não instala nada, e uma
   instalação interrompida continua de onde parou.
4. **Tudo o que é instalado fica registrado.** O registro serve para mostrar, desfazer e atualizar.
5. **Desfazer nunca apaga dado da empresa.** O que tem uso é arquivado. O que não tem uso sai.

**Precedentes no código.** O instalador da Equipe pronta (`lib/ai/equipe-pronta/instalar.ts`) já
segue as regras 2 a 4 para as peças dele. Também existem o `PacoteDeNicho`
(`lib/ai/equipe-pronta/nichos/`) e os quadros de funil do onboarding
(`lib/onboarding/pacotes-de-funil.ts`, gravados por `fn_aplicar_quadro_do_onboarding`). Falta um
instalador que cubra todas as peças e um registro único por pacote.

**Onde a mudança entra (DoD 18).** A mudança vai para o **núcleo**, como uma receita de
configuração e não como uma extensão. O pacote não traz código nem tabela própria e não pede
capacidade nova. Ele só chama as mesmas operações que a pessoa faria pelas telas. Se nenhuma
empresa instalar um pacote, o CRM continua inteiro. Instalar é decisão do administrador da
**organização**, e não da instância, porque o pacote só mexe na configuração daquela empresa. Por
isso o mecanismo de `docs/specs/extensoes-declarativas-v1.md` não serve aqui: aquele manifesto só
contribui `crm_cards` e `theme` e não cria funil, agente nem tag.

### 0.1 Nome na interface e onde a pessoa encontra (decisão do Lucas, 22/12/2026)

**Na interface o recurso se chama "Modelos prontos"**, com a frase "Comece com tudo configurado
para o seu tipo de negócio". Cada modelo leva o nome do segmento: **Imigração e vistos**,
**Clínica de estética**, **Imobiliária** e **Advocacia**. Nenhum texto que a pessoa lê diz "pacote"
ou "ramo": diz "modelo" e "segmento".

**Neste plano técnico** os nomes internos continuam: "pacote de ramo", `lib/pacotes-de-ramo/`,
`pacote_instalacoes`, `pacote_itens`, as capacidades `pacote_*` e a rota `/api/v1/pacotes-de-ramo`.
O motivo é que "modelo" já tem dono no código: modelos de proposta (`proposal_templates`), modelos
do WhatsApp (`meta_templates`) e o modelo de IA. Usar "modelo" também nos nomes internos misturaria
tabelas e buscas. A regra é simples: **pacote de ramo no código, Modelo pronto na tela; ramo no
código, segmento na tela.** Os textos de tela vêm de um único arquivo de rótulos, e o teste de §7
confere que nenhum texto visível diz "pacote" ou "ramo".

**Não é item do menu lateral.** Há três entradas, todas para o mesmo instalador:

| Entrada | Onde | O que faz | No código |
|---|---|---|---|
| **a) Primeiros passos** | Novo passo **no início** do onboarding: "Qual é o seu negócio?" | A pessoa escolhe o segmento (ou "Outro tipo de negócio"), vê o que vem e clica "Instalar com o Vix"; "Pular, monto do zero" segue o onboarding como hoje | Segmento novo `modelo` em `lib/onboarding/passos.ts`, antes de `welcome`, com tela em `app/onboarding/modelo/`. É opcional: pular grava `pulado` e não trava os outros passos. Quem instala um modelo já tem os passos `funil` e `setup-ai` feitos (a Equipe pronta entra junto) |
| **b) Vix › Implantação** | Passo "Usar um modelo pronto", o primeiro da implantação | Os 3 modos (Me leva até lá, Faz comigo, Faz pra mim), detalhados em §4.1 | Passo `pacote` em `lib/assistente/passos.ts`, antes de `agente` |
| **c) Configurar › Empresa › Modelos prontos** | Aba dentro de Empresa (no código atual, Configurações › Sua empresa) | Ver o modelo instalado, ver "O que foi instalado", desfazer, aceitar uma versão nova e instalar outro modelo | Item novo em `lib/navigation/catalogo.ts`: `href: "/app/settings/tenant/modelos-prontos"`, `group: "organizacao"`, `section: "Sua empresa"`, **sem `sidebar`** (ausente = só no hub), `minRole: "manager"` para ver; instalar, desfazer e atualizar seguem `admin` (§5.1) |

Telas do protótipo que correspondem a cada entrada: `#/primeiros-passos`, `#/vix/implantacao` e
`#/modelos` (Configurar › Empresa › Modelos prontos). O detalhe de um modelo, a instalação com o
Vix e "O que foi instalado" ficam abaixo de `#/modelos/<segmento>`.

---

## 1. Inventário: o que o CRM já permite configurar

Este inventário define o que um pacote pode conter. Ele foi levantado no `supabase/baseline.sql`,
nas rotas `app/api/v1` e em `lib/cobranca/rotas-do-plano.ts`.

Todas as peças estão em todos os planos. Os planos no ar são Start, Growth e Scale, todos com o
perfil "completa" de telas (`docs/arvisx/PLANOS.md` na `origin/main`, be4653cf6). A coluna "Plano"
abaixo é o **degrau antigo** (E = Essencial, S = Standard, P = Premium), que saiu da vitrine. Ela
fica só como referência de onde cada tela estava. Para as peças do pacote, ela não vale mais.

| Peça | Onde mora | Nome único por empresa? | Rota que cria (o instalador usa o mesmo handler) | Tela | Plano |
|---|---|---|---|---|---|
| Funis | `crm_pipelines` (`vocabulary`, `settings`) | Só o `slug`: `uniq_crm_pipelines_org_slug`. O nome se repete | `/api/v1/pipelines` | Funis | E |
| Etapas | `crm_stages` (`is_won`, `is_lost`, `requires_human`) | `slug` por funil | `/api/v1/pipelines/[id]/…` | Etapas do funil | E |
| Campos do negócio e do contato | `crm_pipelines.settings.fields` (escopo `negocio`/`contato`, `lib/leads/campos-do-funil.ts`) | `key` dentro do jsonb, sem constraint | rota de pipelines | Funis › Campos | E |
| Tags | `organizations.settings.tags` (vocabulário e cor); os itens usam `text[]` | Chave do jsonb, sem tabela | `/api/v1/tags/vocabulario` (`fn_vocabulario_de_tags_operar`) | Tags | E |
| Respostas rápidas | `message_templates`, `message_template_groups` | Respostas: **não**. Grupos: sim, `(org, lower(name))` | `/api/v1/message-templates` | Respostas rápidas | E |
| Modelos do WhatsApp oficial | `meta_templates` | Sim: `(org, waba_id, name, language)` | `/api/v1/channels/templates` | Conexões › Modelos | E |
| Tipos de agendamento | `calendar_event_types` | `slug` | `/api/v1/agenda/tipos` | Tipos de agendamento | E |
| Aviso de agendamento | `config_aviso_de_agendamento` (uma linha por empresa) | não se aplica | `/api/v1/agenda/aviso` | Aviso de agendamento | E |
| Setores | `attendant_sectors`, `attendant_sector_members` | Sim, `(org, lower(name))` | `/api/v1/attendants/sectors` | Equipe | todos |
| Planos de tarefa | `organizations.settings.task_plans` (`lib/tarefas/plano.ts`) | Dentro do jsonb | `/api/v1/settings/task-plans` | Planos de tarefa | S |
| Distribuição de atendimento | `organizations.settings.routing`, `channel_routing_policies` | não se aplica | `/api/v1/settings/routing` | Distribuição | S |
| Agentes de IA | `ai_agents` (+ `ai_agent_versions`: prompt, modelo, `tool_ids`, canal) | Sim: `ai_agents_name_unique` | `/api/v1/ai/agents` | Agentes | S |
| Base de conhecimento | `ai_knowledge_sources`, `ai_faq_items` | Sim, entre as ativas | `/api/v1/ai/knowledge` | Conhecimento | S |
| Follow-ups e fluxos de atendimento | `followup_flow_pointers` / `_versions` (`surface`) | **Não** | `/api/v1/ai/followup-flows` | Follow-ups, Fluxos | S |
| Casos e alertas | `config_aviso_de_caso` | não se aplica | `/api/v1/ai/cases/alerta` | Casos, Alertas | S |
| Interruptores de automação | `organizations.settings` (`lib/automation/ai-decide-da-org.ts`) | não se aplica | pela tela | Automações | S |
| Regras de automação | `automation_rules` (`trigger_event`, `conditions`, `actions`) | **Não** | `/api/v1/automation-rules` | Automações / Webhooks | P |
| Roteadores | `ai_routers`, `ai_router_members` | Um ativo por canal | `/api/v1/ai/routers` | Roteadores | P |
| Memória da empresa | `org_memory_*` | não verificado | `/api/v1/ai/memory` | Memória | P |
| Skills | `skill_pointers`, `skill_versions` | Sim | `/api/v1/ai/skills` | Skills | P |
| Produtos | `catalog_products` (`origem` aberto) | Só o `codigo` | `/api/v1/products` | Produtos | P |
| Modelos de proposta | `proposal_templates` (+ catálogo base em `lib/propostas/modelos/catalogo-base.ts`) | `(org, slug)` entre os ativos | `/api/v1/settings/proposal-templates` | Modelos de proposta | P |
| Metas | `crm_metas` (período, indicador, funil, alvo) | Uma por `(org, período, indicador)` | `/api/v1/metrics/metas` | Meta de vendas | P |
| Equipe de IA pronta | `equipe_pronta_perfis` (`respostas`, `instalacao`) + as peças acima | Uma por empresa | `/api/v1/ai/equipe-pronta/instalar` | Equipe pronta | P (ver §5) |

**O que o inventário mostra:**

- **Seis peças não têm nome único no banco:** respostas rápidas, follow-ups, regras de automação,
  campos, tags e planos de tarefa. A idempotência delas não pode depender de uma constraint. Ela
  vem do registro da instalação (§3.4): o instalador procura primeiro o id que ele mesmo gravou e
  só depois procura pelo nome normalizado.
- **Quatro peças moram em jsonb dentro de `organizations.settings` ou `crm_pipelines.settings`:**
  tags, campos, planos de tarefa e distribuição. Nelas, "instalar a peça" é alterar uma chave do
  jsonb. A alteração vai pela função que a tela já usa, com trava, como descrito em §3.3.
- **Não existe uma marca de origem genérica.** Existem marcas pontuais:
  - `ai_agents.config.equipe_pronta = {papel, versao, hash}`;
  - `catalog_products.origem`;
  - `ai_agent_versions.provisioning_origin`;
  - `OrigemDoQuadro` do onboarding.

  O pacote **não** acrescenta uma coluna de origem em cada tabela. Isso abriria 20 migrations e
  violaria a doutrina DIRC, porque é Referenciar. A origem fica no registro, que aponta para o item.

---

## 2. Formato do pacote: um manifesto versionado por ramo

### 2.1 Onde mora e como é validado

```
lib/pacotes-de-ramo/
  esquema.ts          ← Zod: o formato, e a validação que roda no teste e na carga
  tipos.ts            ← tipos derivados do esquema
  index.ts            ← PACOTES = { imigracao, estetica, imobiliaria, advocacia } (satisfies)
  ramos/imigracao.ts  ← um arquivo por ramo, só dado
  ramos/estetica.ts
  ramos/imobiliaria.ts
  ramos/advocacia.ts
  motor/…             ← o instalador (§3)
```

O pacote é **TypeScript que só exporta dado**, validado por um esquema Zod, e não JSON solto. As
razões:

- é o mesmo padrão do `PacoteDeNicho` e de `pacotes-de-funil.ts`;
- o compilador recusa um ramo declarado sem arquivo (`satisfies Record<RamoId, Pacote>`);
- os textos passam pela cerca de i18n como literais.

O `PacoteDeNicho` atual **não é substituído**. Ele vira a seção `equipe` do manifesto, e o
`lib/ai/equipe-pronta/nichos/index.ts` passa a reexportar a partir de `lib/pacotes-de-ramo`. Assim
o questionário e o renderizador da Equipe pronta continuam iguais.

### 2.2 O formato

Cada item tem uma **chave estável** (`chave`). A chave nunca muda entre versões, nem quando o texto
muda. É ela que liga o item do manifesto ao registro da instalação.

```ts
interface PacoteDeRamo {
  id: "imigracao" | "estetica" | "imobiliaria" | "advocacia";
  versao: number;                       // sobe a cada mudança de conteúdo
  idioma: "pt-BR";                      // decisão de 22/12; o campo permite pt-PT depois
  nome: string; comoSeApresenta: string; resumo: string;
  validadoComClienteReal: boolean;      // false = "Em validação" na tela
  revisaoPendente: string;

  funis: { chave; nome; vocabulario?; etapas: { chave; nome; ganho?; perdido?; pedeHumano? }[] }[];
  campos: { chave; funil: chaveDoFunil | "todos"; escopo: "negocio" | "contato";
            rotulo; tipo: "texto"|"numero"|"data"|"escolha"|"varias"|"telefone"|"arquivo";
            opcoes?: string[]; geraAlerta?: boolean; opcoesDaResposta?: idDaPergunta }[];
  tags: { chave; nome; cor? }[];
  respostasRapidas: { chave; atalho; texto }[];          // [PREENCHER] permitido
  modelosWhatsapp: { chave; nome; categoria: "UTILITY"|"MARKETING"; corpo; exemplos: string[] }[];
  tiposDeAgendamento: { chave; nome; online?: boolean; donoDaResposta?: idDaPergunta }[];  // sem duração nem horário: o cliente define
  produtos: [];                                          // SEMPRE vazio: o Vix pergunta os serviços (D5)
  modeloDeProposta: { chave; base: "proposta_comercial"; nome; secoes: string[] } | null;
  metas: { chave; indicador; funil?: chaveDoFunil }[];    // sem alvo: a empresa preenche
  followups: { chave; nome; galeria?: string; gatilho; passos: string[] }[];  // nasce desligado
  automacoes: { chave; nome; quando; faz }[];             // nasce desligada
  planosDeTarefa: { chave; nome; tarefas: string[] }[];
  equipe: PacoteDeNicho;                // perguntas, situações de humano, regras, vocabulário, FAQ
  perguntasDoVix: PerguntaDoVix[];      // §4.2
  roteiroDeTeste: string[];             // as 5 mensagens do "ver a IA atender"
}
```

**Regras do esquema** (o teste reprova o pacote que quebrar qualquer uma):

- nenhum preço e nenhum alvo de meta;
- nenhuma promessa de prazo: lista de termos proibidos, no mesmo estilo de `papeis.test.ts`;
- todo `{{n}}` de modelo da Meta tem exemplo;
- toda `chave` é única dentro do pacote;
- todo campo que gera alerta é do tipo data;
- toda referência (funil, pergunta) existe;
- `[PREENCHER]` só aparece em respostas rápidas e no FAQ;
- **nenhum dado da operação (D5):** `produtos` vazio; tipo de agendamento sem duração e sem
  horário; campo cujas opções são serviços, áreas, zonas, canais ou pessoas da empresa vem com
  `pede` em vez de `opcoes`; nenhum nome de pessoa, endereço, horário, data ou citação de lei,
  regulamento ou ordem profissional (lista de termos proibidos no teste).

### 2.3 Os 4 da 1ª leva

O conteúdo integral está em `prototipo/assets/pacotes.js`, que é o rascunho do manifesto. O resumo:

| | Imigração e vistos | Clínica de estética | Imobiliária | Advocacia (Portugal) |
|---|---|---|---|---|
| Funis | Vendas (7 etapas), Execução (5) | Agendamentos (8), Retorno e manutenção (4) | Compradores e inquilinos (9), Captação (7) | Consultas (7) |
| Campos (opções que são da empresa vêm vazias) | 10: tipo de pedido, situação atual, nº de pessoas, **prazo crítico (alerta)**, tem NIF… | 8: tratamento, região, último tratamento, **data de retorno (alerta)**, profissional, consentimento… | 9: objetivo, tipologia, zonas, orçamento, crédito, prazo, ref., portal, residente | 8: área, urgência, **prazo (alerta; a data é do escritório)**, nº do processo, tribunal/comarca, NIF… |
| Tags | 8 | 7 | 7 | 6 |
| Respostas rápidas | /servicos /docs /prazos /taxas | /preco /avaliacao /endereco /cuidados | /disponivel /vendido /alugar /credito | /consulta /areas /docs |
| Modelos do WhatsApp | 4 (3 de utilidade, 1 de marketing) | 4 (3 + 1) | 3 (2 + 1) | 2 (utilidade) |
| Agendamentos (sem duração nem horário) | Avaliação online, presencial, entrega de documentos, acompanhamento | Avaliação, sessão, retorno, sessão de pacote | Visita, avaliação de imóvel, proposta, videochamada | Consulta inicial (uma por área), acompanhamento, videochamada |
| Produtos | vazio: o Vix pergunta | vazio | vazio | vazio |
| Proposta | Serviço de imigração (6 seções) | Plano de tratamento (6) | Compra/aluguel (5) | Proposta de honorários (4) |
| Follow-ups | Triagem 24h/3d/7d, falta, proposta 2/5/10d, renovação a 90d | Pediu preço 4h/1d/3d, pós-avaliação, falta, retorno | Portal 15min/4h/1d/3d, pós-visita, perfil sem visita, proprietário | Triagem, consulta não marcada, proposta (máx. 2 toques) |
| Automações | Prazo a 30d, ganho cria negócio na Execução, documentos pendentes 7d, renovação | Último tratamento, data de retorno, pediu preço, comanda paga | Distribuir por zona, imóvel vendido, pós-visita, 10d parado | Campo de prazo a 5d abre caso, contrato cria Honorários |
| Equipe de IA | 5 perguntas, 3 situações de humano, 4 regras duras | 5, 3, 4 | 5, 3, 4 | 5, 3, 6 |

**Decisões de conteúdo já tomadas:**

- **O pacote de imigração não se liga ao Portal do Cliente da VNE.** A Execução é um funil comum, e
  a tela avisa "não inclui portal do cliente nem envio de documentos".
- **Advocacia é para Portugal (D7).** Portugal é o público-alvo: a tela diz "Feito para Portugal".
  Pela regra D5, o modelo não traz nada jurídico da operação: nem prazos, nem férias judiciais, nem
  regras da Ordem, nem áreas, valores ou nomes. A data do prazo é do escritório, e a automação só
  olha o campo. Os textos continuam em português do Brasil. O `PACOTE_ADVOCACIA` atual (v1, escrito
  para o Brasil) é substituído pela v2 para todos. Quem já usa a v1 recebe a v2 como versão nova
  **oferecida** (D6), e nada muda sem o clique do escritório.
- **O modelo configura o funcionamento; a operação é do cliente (D5).** Vale para os 4 e para os
  próximos. O modelo traz: funis, etapas, campos, tags, tipos de agendamento sem duração nem horário,
  agentes com instruções genéricas, respostas rápidas genéricas, cadências e automações. O modelo
  **não** traz: serviços concretos, preços, horários, durações, nomes da equipe, endereços, datas,
  prazos jurídicos nem regras de ordem profissional. Onde a configuração precisa de um desses, o
  item vem vazio: o Vix pergunta (§4.2) ou o cliente preenche, e "O que foi instalado" lista o que
  falta.
- **Itens que a análise marcou como "Construir" ficam fora da 1ª leva:**
  - envio seguro de documentos;
  - cálculo automático da data de retorno: o campo continua manual ou preenchido pelo agente;
  - entrada automática de contatos do Idealista e do Imovirtual;
  - cruzamento de perfil com imóvel novo.

  Nenhuma automação do pacote depende deles.

---

## 3. Motor de instalação

### 3.1 Princípio: o motor não escreve no banco por conta própria

Cada tipo de peça tem um **aplicador**: `motor/aplicadores/<peca>.ts`. Ele chama o **mesmo handler
ou serviço da tela**, no mesmo padrão de `capacidades/escritas.ts`, que usa `updateLeadHandler` e
`criarTarefa`. Com isso valem as mesmas checagens da tela:

- papel, RLS e plano;
- auditoria (`api_audit_log`);
- atividade na linha do tempo;
- validação Zod.

Onde a tela já usa uma função SQL, o aplicador usa essa função. Os casos são:

- funil: `fn_aplicar_quadro_do_onboarding`;
- tags: `fn_vocabulario_de_tags_operar`.

Onde o caminho é o da Equipe pronta, o aplicador **chama `instalarEquipePronta`** e não reescreve
nada.

```ts
interface Aplicador<P> {
  peca: TipoDePeca;
  planejar(itens: P[], estado: EstadoDaEmpresa): PlanoDaPeca;   // só lê: cria / reaproveita / conflito / igual
  aplicar(plano: PlanoDaPeca, decisoes: Decisoes, tx): ItemRegistrado[];  // escreve, numa transação
  desfazer(item: ItemRegistrado, tx): "removido" | "arquivado" | "mantido";
  hashAtual(item: ItemRegistrado, tx): string;                  // detecta edição à mão
}
```

### 3.2 Fluxo

1. **Prévia.** O motor só lê. Roda `planejar` de cada peça e devolve a lista do que vai ser criado,
   do que será reaproveitado e dos conflitos. É isso que a tela e o cartão do Vix mostram. Nada é
   gravado nesta etapa.
2. **Decisões.** Para cada conflito, a pessoa escolhe uma opção (§3.5). As respostas às perguntas
   do Vix entram aqui também.
3. **Aplicar, peça por peça, na ordem do §3.3.**
   - Cada peça roda numa transação própria, com `pg_advisory_xact_lock` por organização e pacote,
     para que duas pessoas não instalem ao mesmo tempo.
   - Se uma peça falha, só ela volta atrás. As anteriores ficam, o registro marca a peça como
     `falhou` com o motivo, e as seguintes que não dependem dela continuam.
   - "Retomar" roda de novo só o que não ficou `instalado`.
4. **Fechar.** O registro fica `concluido` ou `parcial`, e a tela "O que foi instalado" abre.

**Idempotência.**

- A operação inteira aceita `Idempotency-Key`, como os POSTs da API (`lib/api/idempotency.ts`).
- Dentro do motor, cada item é procurado primeiro pelo **id gravado no registro**. Na falta do id,
  é procurado pela **chave natural normalizada**, com o `nomeNormalizado` que já existe em
  `lib/ai/equipe-pronta/etapas.ts`.
- Rodar o pacote de novo sobre uma instalação completa dá **zero escritas**.

### 3.3 Ordem e dependências

| # | Peça | Depende de | Como grava |
|---|---|---|---|
| 1 | Funis e etapas | nada | Um funil **novo** por funil do pacote. O funil que a empresa tem **não é trocado**. Isso é diferente do onboarding, que troca o funil semeado quando ele está vazio: aqui a troca só acontece se a empresa escolher (§3.5) |
| 2 | Campos | 1 | Acrescenta em `settings.fields` do funil com `UPDATE … where` sobre o valor lido (revisão otimista). Nunca altera um campo existente |
| 3 | Tags | nada | `fn_vocabulario_de_tags_operar('criar')` |
| 4 | Respostas rápidas | nada | Grupo "Pacote: <ramo>" + `message_templates` |
| 5 | Tipos de agendamento | perguntas (horário, dono) | Handler de `/api/v1/agenda/tipos` |
| 6 | Produtos | perguntas (serviços) | `catalog_products`, `preco_cents = null` e `origem='pacote'` (a coluna já é aberta) |
| 7 | Modelo de proposta | nada | `proposal_templates` com `base_slug='proposta_comercial'` |
| 8 | Metas | 1 | `crm_metas` sem alvo, ou não cria se a tela exigir alvo (conferir na fase 3) |
| 9 | Planos de tarefa | nada | `settings.task_plans` |
| 10 | Follow-ups | 1, 3 | `followup_flow_pointers` com `status` de rascunho, sem publicar |
| 11 | Automações | 1, 2, 3, 9, 10 | `automation_rules` com `enabled=false` |
| 12 | Modelos do WhatsApp | nada | Rascunho local em `pt_BR` (D4). **Não envia à Meta.** O envio é um clique da pessoa em Conexões, depois de ligar o número oficial. Ver o risco R5 |
| 13 | Equipe de IA pronta | 1, 5, 6 | `instalarEquipePronta` com as respostas, `tipo_de_negocio = ramo`, ensaio |

### 3.4 Registro do que foi instalado (o recibo)

São duas tabelas novas, criadas na fase 2 com migration e apêndice do `baseline.sql`, seguindo a
doutrina. **Nada disso existe ainda.**

```
pacote_instalacoes
  id, organization_id (FK, cascade), pacote_id text, versao int,
  estado text check (estado in ('instalando','concluido','parcial','desfeito')),
  respostas jsonb,            -- o que a pessoa respondeu ao Vix (§4.2)
  modo text,                  -- 'tela' | 'vix_comigo' | 'vix_pra_mim'
  instalado_por uuid (FK users), criado_em, atualizado_em
  unique (organization_id, pacote_id) where estado <> 'desfeito'

pacote_itens
  id, organization_id, instalacao_id (FK),
  peca text, chave text,              -- a chave estável do manifesto
  alvo_tabela text, alvo_id text,     -- ponteiro (uuid, ou "pipeline_id#field_key" para jsonb)
  situacao text check (situacao in ('criado','reaproveitado','renomeado','pulado','falhou','desfeito','arquivado')),
  hash_instalado text,                -- sha256 do conteúdo como o pacote gravou
  versao_do_item int, motivo text, criado_em, atualizado_em
  unique (instalacao_id, peca, chave)
```

- As duas tabelas têm RLS `tenant_isolation_*` por `fn_user_org_ids()` e `organization_id` em
  todas as consultas do motor. O motor usa o pool de serviço, como o `instalar.ts`, então o filtro
  de organização é obrigatório (ver §5.3).
- `alvo_tabela` é um vocabulário fechado, com check: polimórfico padronizado (anti-pattern 8).
- Item **reaproveitado** é algo que já era da empresa. Ele aparece como "Já era sua" e **nunca** é
  desfeito.
- Para a Equipe pronta, o registro aponta para `equipe_pronta_perfis.instalacao` em vez de copiar o
  conteúdo: uma fonte de verdade só.

### 3.5 Conflito de nome

Dois itens conflitam quando têm o mesmo tipo e o mesmo nome normalizado, sem acento e sem
caixa. **Decisão D3: o motor sempre pergunta**, sugerindo usar o que já existe. A pessoa confirma
ou troca. Ele nunca decide sozinho, nem no "Faz pra mim": nesse modo os conflitos aparecem como
perguntas no próprio cartão.

| Peça | Sugestão (a pessoa confirma) | Outras opções |
|---|---|---|
| Tags, setores | Usar a da empresa: o pacote passa a apontar para ela | Criar com sufixo (`familia-imigracao`), pular |
| Etapas | Regra do `instalar.ts`: acha pela marca ou pelo nome e **cria só a que falta**. Nunca renomeia nem apaga | Escolher a etapa equivalente |
| Funil com o mesmo nome | Usar o existente e só acrescentar o que falta | Criar "<nome> (pacote)" |
| Respostas rápidas (atalho igual) | Usar a da empresa | Criar com sufixo (`/docs-imigracao`), pular |
| Modelos do WhatsApp (nome igual) | Usar o da empresa | Criar com sufixo, pular |
| Campos (`key` igual) | Usar o existente (com tipo diferente, avisa que as regras do pacote podem não casar) | Criar com sufixo, pular |
| Agentes (Equipe pronta editada à mão) | Parar a peça e mostrar a lista, como o 409 de hoje. Só a tela pode `forcar` | — |

### 3.6 Desfazer (um item ou o pacote inteiro)

**Princípio.** Desfazer tira o que o pacote criou. **Nunca apaga dado da empresa**: contato,
conversa, negócio, agendamento e mensagem.

| Peça | Sem uso | Com uso |
|---|---|---|
| Funil, etapa | Remove | **Arquiva** (com negócios dentro). Nunca move nem apaga negócio |
| Campo | Remove a definição | **Arquiva** a definição (some do formulário). Os valores em `custom_fields` ficam |
| Tag | Remove do vocabulário | Mantém. Remover a tag de 12 negócios seria apagar dado |
| Resposta rápida, modelo de proposta, plano de tarefa | Remove | não se aplica |
| Tipo de agendamento | Remove | **Arquiva** (os horários marcados ficam) |
| Produto | Remove | Arquiva (proposta ou comanda que o citam ficam) |
| Follow-up, automação | Remove (já estavam desligados) | Se a empresa ligou, desliga e arquiva, com o histórico de execuções |
| Modelo do WhatsApp | Remove o rascunho | Já enviado à Meta: mantém e avisa (apagar na Meta é decisão da pessoa) |
| Equipe de IA | Pausa e arquiva os 4 agentes (`archived_at`), pelo caminho de pausa da Equipe pronta | — |
| Item **editado à mão** depois da instalação (hash diferente) | Pergunta antes, com o modal "Você mudou isto" | — |
| Item **reaproveitado** | Nunca sai | — |

- **Desfazer o modelo inteiro é só do dono da conta (D8).** Não há papel "dono" em `Role`
  (`lib/auth/types.ts`). O dono é quem abriu a organização: `organizations.created_by`. A rota
  confere `auth.uid() = organizations.created_by` além do papel `admin`. Mesmo assim pede a
  palavra digitada (`PALAVRA_DE_CONFIRMACAO`). Desfazer **um item** continua com o `admin`.
- O Vix **não** desfaz o modelo inteiro. A capacidade `pacote_desfazer_tudo` sai da lista; no
  "Me leva até lá" ele só abre a tela e acende o botão para o dono.
- Se o dono saiu da empresa, a troca de dono é feita pelo suporte da ArvisX
  (`requireSupportWrite`), fora deste plano.
- Os itens desfeitos ficam `desfeito` ou `arquivado` no registro, e o histórico não some.
- Reinstalar depois de desfazer cria uma instalação nova.

### 3.7 Atualizar para uma versão nova do pacote

Quando a versão do código passa a da instalação, a tela e o Vix **oferecem** a atualização. Ela
**nunca** acontece sozinha (decisão D6). A prévia mostra o que mudou, item por item:

- **Item novo na versão:** cria, com conflito tratado como em §3.5.
- **Item igual ao instalado** (hash atual = `hash_instalado`) **e mudado na versão nova:**
  reaplica. É a regra da Equipe pronta: reaplica no que está como foi instalado.
- **Item editado pela empresa:** não toca. Mostra "há texto novo do pacote para este item" com
  "Ver diferença / Aplicar mesmo assim".
- **Item que saiu do pacote:** não apaga. Marca "não faz mais parte do pacote", e a pessoa pode
  desfazer.
- **Mudança de chave:** proibida pelo teste do esquema. A chave é estável para sempre.

A atualização da seção `equipe` segue `instalarEquipePronta` sem `forcar`.

---

## 4. Papel do Vix

### 4.1 Os três modos aplicados à instalação

A instalação reaproveita a Implantação que já existe:

- `lib/assistente/passos.ts` (ordem);
- `components/assistente/missao.ts` (tela, botão aceso, subpassos, "Faz pra mim");
- o cartão de confirmação: `lib/assistente/confirmar.ts`, em que só o clique executa.

**Passo novo na implantação:** `pacote`, **antes** de `agente` (é o primeiro da lista).

- Ele é opcional: quem não acha o segmento segue sem modelo.
- Quando um pacote é instalado, ele também deixa feitos os passos `funil` e `agente`, porque a
  Equipe pronta entra junto.
- O rótulo para a pessoa é **"Usar um modelo pronto"**, com a frase "Comece com tudo configurado
  para o seu tipo de negócio". O cartão da missão mostra os 3 modos e os 4 segmentos como botões
  de escolha, mais "Outro".
- Na lista da Implantação, `agente` e `funil` aparecem como "Vem no modelo" enquanto o passo
  `pacote` está aberto.

| Modo | O que acontece | Mecanismo existente reaproveitado |
|---|---|---|
| **Me leva até lá** | O Vix abre `Configurar › Empresa › Modelos prontos`, acende "Instalar com o Vix" e acompanha a instalação pela tela. Em cada conflito, acende "Resolver". "Travei aqui" abre a conversa sabendo o passo | `missaoDoPasso`, `DestaqueNaTela`, catálogo de botões `lib/assistente/alvos.ts` |
| **Faz comigo** | O Vix faz as perguntas (§4.2) uma de cada vez. Cada bloco vira um cartão de confirmação, e cada clique instala as peças desse bloco. Conflitos chegam como cartão com a opção proposta | Cartões de `assistente_acoes`, capacidade nova `pacote_instalar` com `pecas: [...]` |
| **Faz pra mim** | O Vix junta o que já sabe (cadastro da empresa, `lib/assistente/cadastro-da-empresa.ts`, e o questionário da Equipe pronta, se existir). Monta **um** cartão com o pacote inteiro, o que não toca e o que fica para a pessoa. **Um clique** instala, com os conflitos resolvidos pelo padrão de §3.5 e listados no cartão | Mesmo cartão. É o "Faz pra mim" de `missao.ts` |

**As capacidades novas do Vix:**

| Capacidade | Nível | Papel | O que faz |
|---|---|---|---|
| `pacote_listar` | ler | qualquer | Lista os segmentos com modelo pronto e o que cada um traz |
| `pacote_previa` | ler | admin | Devolve a prévia de §3.2 |
| `pacote_instalar` | escrever | admin | Cartão, e só o clique executa |
| `pacote_desfazer_item` | escrever | admin | Cartão |

- Todas as capacidades declaram `rotaDaTela`: `/api/v1/pacotes-de-ramo/…`. A rota **não** cai em
  `PREFIXOS_PROIBIDOS`. Atenção: `/api/v1/modulos` é proibido ao Vix, e por isso o pacote não pode
  morar ali.
- A cerca `assistente-catalogo-cerca.test.ts` ganha esses nomes.

### 4.2 Perguntas que o Vix faz e onde cada resposta entra

Valem para qualquer pacote:

| Pergunta | Onde entra | Se a pessoa não souber |
|---|---|---|
| Nome da empresa, do jeito que o cliente conhece | Bloco "Esta empresa" dos 4 agentes (`renderizar.ts`), assinatura das respostas | Usa `organizations.name` |
| Cidade onde atendem | Fuso (`fusoSugeridoPelaCidade`), o "onde estamos" do FAQ | Fuso da organização |
| Horário de atendimento | Disponibilidade dos tipos de agendamento, resposta fora do horário | Fica vazio; os tipos de agendamento não oferecem horário até ser preenchido |
| Duração de cada tipo de atendimento | Duração dos tipos de agendamento | Fica vazio e aparece em "Falta o que é só seu" |
| Serviços que oferecem (resposta livre; o modelo não sugere nenhum) | Produtos criados sem preço, opções do campo principal, o que o Atendimento oferece | Produtos e opções ficam vazios; a IA diz que a equipe confirma |
| Preços "a partir de" (opcional) | `catalog_products.preco_cents` | Sem preço: a IA diz que a equipe confirma o valor (regra que já existe) |
| Quem atende (nomes da equipe) | Opções de "Profissional preferido", dono de cada tipo de agendamento, setores | Dono da conta como dono das agendas; opções do campo vazias |

Específicas de cada ramo (`perguntasDoVix` do manifesto):

- **Imigração:** a consulta é online, presencial ou as duas? Define que tipos de agendamento
  ficam ativos.
- **Estética:** profissionais da equipe. Vira as opções do campo e o dono de cada agenda.
- **Imobiliária:**
  - zonas atendidas: viram as opções de "Zonas de interesse" e a distribuição por zona;
  - venda, aluguel ou os dois: define o nome do funil e as respostas que se aplicam.
- **Advocacia:**
  - áreas do escritório: viram as opções de "Área do direito" e um tipo de consulta por área;
  - advogado responsável por área: vira o dono do tipo de consulta.

As respostas ficam em `pacote_instalacoes.respostas`, para reinstalar e atualizar sem perguntar de
novo. As que já existem no questionário da Equipe pronta **não são perguntadas duas vezes**: o Vix
lê `equipe_pronta_perfis.respostas`.

Depois de instalar, o Vix oferece **"Ver a IA atender"**: abre o botão Testar com o
`roteiroDeTeste` do ramo, 5 mensagens, sem WhatsApp. É o momento que a análise mediu como ausente
("10 pulos, 0 testes").

### 4.3 O que o Vix nunca faz (e onde isso é garantido)

| Nunca | Onde é garantido |
|---|---|
| Mandar mensagem, agendar ou enviar proposta ao cliente final | As ferramentas ficam fora do catálogo do Vix: `FERRAMENTAS_MCP_FORA_DO_VIX` em `lib/assistente/proibidas.ts`. O pacote não tem peça que faça isso. Teste novo: nenhum aplicador importa o envio |
| Publicar os agentes para todos ou tirar a equipe do ensaio | O aplicador chama `instalarEquipePronta` só em ensaio, e "Ativar para todos" segue sendo da tela |
| Ligar follow-up ou automação | O aplicador grava desligado. Ligar não é capacidade do Vix |
| Enviar modelo à Meta | Fica em rascunho. O envio é tela da pessoa, em Conexões |
| Apagar ou renomear o que a empresa tem | Regra do motor (§3.5 e §3.6), com teste |
| Executar sem clique | `confirmar.ts` é a única porta de escrita do Vix |
| Instalar em outra empresa | `organization_id` vem da sessão, nunca da entrada do cartão |

---

## 5. Permissões, planos e segurança

### 5.1 Quem pode instalar

- **Instalar, atualizar e desfazer:** papel `admin` da organização, o mesmo da Equipe pronta e do
  passo de funil do onboarding.
- **Desfazer o modelo inteiro:** só o dono da conta (`organizations.created_by`), além de `admin`
  e da palavra digitada (D8, §3.6).
- **Ver a lista, o detalhe e "O que foi instalado":** a partir de `manager`.
- **Suporte da ArvisX (impersonação):** `requireSupportWrite` antes do efeito, como em todo handler
  mutante.
- **MFA:** segue a política da organização (`mfaEmDivida`).

### 5.2 Planos

**Decidido (D1, 22/12/2026): todas as telas em todos os planos, e isso já vale no ar.**

- Os planos vigentes são **Start, Growth e Scale**, todos com `interface_settings = {"preset":"completa"}`
  (`docs/arvisx/PLANOS.md` na `origin/main`, be4653cf6).
- A Equipe de IA pronta está incluída nos três.
- O que muda de um plano para outro são canais, pessoas e a franquia de IA, nunca as peças de um
  pacote. Essencial, Standard e Premium saíram da vitrine.

**Consequência para o motor:**

- O pacote instala **todas** as peças em qualquer plano.
- Não existe o estado `pendente_plano`.
- Mesmo assim o motor passa por `planoLibera(leitura, destino)` peça por peça, como toda rota faz,
  por duas razões:
  - uma empresa isenta ou um plano futuro com recorte continua respeitado sem mudar o motor;
  - quando a leitura do plano **falha**, a régua fecha tudo menos o Atendimento.
- Se uma peça for recusada pela régua, ela fica `falhou`, com o motivo `fora_do_plano`. Nada é
  escrito no motor sobre planos.

**IA incluída no plano (D2, vigente).** Este plano trata como já valendo a IA incluída em Start,
Growth e Scale, com franquia e teto por ciclo (`docs/arvisx/PLANOS.md`). A limpeza do código que
ainda pede chave vai em outra frente. Consequências para o instalador:

- A Equipe pronta instala e o "Ver a IA atender" roda **sem chave da empresa**, usando a IA do plano.
  O ensaio conta na franquia como qualquer conversa.
- **Chave própria é opcional.** Se a empresa cadastrou uma em IA › Credenciais, ela é usada e não
  consome a franquia. O instalador nunca pede chave.
- Quando a franquia acaba, a IA do plano para até o próximo ciclo e a tela oferece o pacote extra.
  A instalação não depende disso: as peças sem IA instalam igual.

### 5.3 Segurança

- **Isolamento.**
  - `organization_id` sempre da sessão (`resolveActiveOrg`), nunca do corpo, da entrada do cartão
    ou do manifesto.
  - O motor usa o pool de serviço, como o `instalar.ts`, então **toda** consulta filtra a
    organização. As tabelas novas têm RLS `tenant_isolation_*` e entram no teste de isolamento
    entre duas organizações.
- **Funções SQL novas,** se houver: `revoke … from public, anon` e `grant` só a `service_role`
  (doutrina, item 9).
- **O manifesto é código do produto,** não entrada do usuário. Mesmo assim passa pelo Zod na carga:
  um pacote inválido não aparece na lista e loga no Sentry.
- **Respostas do Vix** (nome, serviços, nomes da equipe) são texto da pessoa e entram no prompt dos
  agentes. Elas passam pelo mesmo tratamento do questionário da Equipe pronta:
  `dado-nao-confiavel.ts` e os limites de tamanho do `perfilSchema`.
- **Auditoria.** Cada operação audita: `pacote.instalado`, `pacote.item_desfeito`,
  `pacote.desfeito` e `pacote.atualizado`. As peças auditam também pelo handler da tela.
- **Trava contra duplo clique e contra duas pessoas ao mesmo tempo:** `Idempotency-Key` +
  `pg_advisory_xact_lock` + `unique (organization_id, pacote_id)` entre as instalações vivas.

---

## 6. Riscos, decisões em aberto e fases

### 6.1 Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Peças sem nome único no banco (respostas, follow-ups, automações, campos) duplicam se o registro se perder | O registro é a fonte da idempotência. Fora dele, o motor busca pelo nome normalizado. Teste de "instalar duas vezes, zero escritas" |
| R2 | jsonb em `organizations.settings` alterado ao mesmo tempo pela tela e pelo motor (tags, task_plans) | Gravar pela função ou handler da tela, com revisão otimista. Se a revisão mudou, a peça volta à fila com "tente de novo" |
| R3 | Automação do pacote aponta para tag ou campo que a pessoa desfez depois | O desfazer de item avisa quem depende dele: "2 automações usam esta tag". Quem desfaz escolhe desfazer junto ou manter |
| R4 | Falha na leitura do plano no meio da instalação (a régua fecha tudo menos o Atendimento) | O plano é relido peça por peça (`planoLibera`). A peça recusada fica `falhou`, com o motivo `fora_do_plano`, e "Retomar" completa |
| R5 | A Meta pode recusar a categoria ou o texto de um modelo | Ficam em rascunho, e a pessoa revisa e envia. A categoria segue a análise. O idioma é `pt_BR` (D4 decidida) |
| R6 | Equipe pronta parada por edição à mão (409) trava "Faz pra mim" | A peça 13 fica `falhou` com o motivo, e o resto instala. O cartão diz "resolva na tela da Equipe pronta" |
| R7 | Um modelo escorrega dado de operação (serviço, preço, prazo, regra) | D5 vira regra do esquema: o teste reprova `produtos` não vazio, duração, nome, data e termos de lei ou ordem profissional |
| R8 | "Ver a IA atender" consome a franquia de IA do plano | D2 decidida: conta como conversa. O roteiro tem 5 mensagens, pouco perto de 300 conversas do Start |
| R9 | Textos em português do Brasil para clientes de Portugal soam estranhos ("celular", "agendamento") | Decisão tomada: pt-BR. O manifesto tem `idioma` para uma variante pt-PT sem refazer o motor |
| R10 | O funil novo fica ao lado do funil semeado de e-commerce e confunde | Na prévia, se o funil semeado estiver vazio, o Vix oferece trocá-lo, pelo caminho do onboarding e com a mesma recusa quando há negócios |

### 6.2 Decisões do dono

**Decididas pelo Lucas em 22/12/2026:**

| # | Decisão | Efeito no plano |
|---|---|---|
| D1 | **Todas as telas em todos os planos.** Já é verdade no ar: Start, Growth e Scale com perfil "completa" | §5.2: o pacote instala tudo em qualquer plano, sem `pendente_plano` |
| D3 | **Nome repetido: perguntar**, sugerindo usar o que existe | §3.5: a opção sugerida é sempre "usar o que já existe", e criar com sufixo ou pular são as alternativas. Nem o "Faz pra mim" decide sozinho: os conflitos viram perguntas no cartão |
| D4 | **Modelos da Meta em `pt_BR`** | §3.3, peça 12: `language = pt_BR` |
| D6 | **Versão nova só oferecida**, nunca automática | §3.7 |
| D9 | **Nome "Modelos prontos"**, cada um pelo nome do segmento; "modelo"/"segmento" na tela | §0.1. Nomes internos ficam "pacote"/"ramo" |
| D2 | **IA incluída no plano já vale**; chave própria opcional. A limpeza do código vai em outra frente | §5.2: instalar e "Ver a IA atender" sem chave, ensaio conta na franquia |
| D7 | **Advocacia = Portugal** como público-alvo, textos em pt-BR. Pela D5, sem prazos, férias judiciais nem regras da Ordem no modelo | §2.3 e `pacotes.js`. A v2 substitui a v1 brasileira para todos, como versão oferecida |
| D8 | **Desfazer o modelo inteiro: só o dono da conta** (`organizations.created_by`) | §3.6. O Vix não desfaz o modelo inteiro |
| D5 | **O modelo configura só o funcionamento; dado da operação fica com o cliente.** Vale para todos os modelos. Sem conteúdo jurídico nem de operação, não há revisão por advogado; o piloto mede só se o funcionamento serve | §2.2 (regras do esquema), §2.3, §4.2, `pacotes.js`. "Em validação" passa a significar "sem empresa piloto ainda" |
| D10 | **Fora do menu lateral.** Entradas: Primeiros passos, Vix › Implantação e Configurar › Empresa › Modelos prontos | §0.1, §4.1, fase 4 |

**Em aberto:** nenhuma decisão do dono.

### 6.3 Fases de entrega

Tamanho relativo: P até 3 dias, M de 1 a 2 semanas, G de 2 a 3 semanas, com uma pessoa e o
assistente de código, sem contar revisão e CI.

| Fase | O que entra | Tamanho | Precisa de |
|---|---|---|---|
| 0. Conteúdo | Os 4 manifestos completos em pt-BR, com FAQ `[PREENCHER]` e roteiro de teste. Sem dado de operação (D5) | P | — |
| 1. Formato | `lib/pacotes-de-ramo/` (esquema Zod, tipos, os 4 arquivos), `PacoteDeNicho` reexportado, testes do esquema | P | Fase 0 |
| 2. Motor: peças simples + registro | Migration + apêndice do baseline (`pacote_instalacoes`, `pacote_itens`, RLS). Aplicadores 1–7 e 9 (funis, campos, tags, respostas, agendamentos, produtos, proposta, planos de tarefa). Prévia, conflitos (sempre perguntando), retomar, rota `/api/v1/pacotes-de-ramo`, auditoria | G | — |
| 3. Motor: peças com regra | Aplicadores 8, 10–13 (metas, follow-ups, automações, modelos da Meta em rascunho, Equipe pronta), dependências entre peças | G | — |
| 4. Telas | Configurar › Empresa › Modelos prontos (instalado, instalar outro, detalhe), instalação, "O que foi instalado", modais de conflito, editar, desfazer e atualizar, item no catálogo sem `sidebar` (DoD 14), passo "Qual é o seu negócio?" no início dos Primeiros passos, rótulos sem "pacote"/"ramo", mobile com paridade | M | Fase 2 |
| 5. Vix | Passo `pacote` ("Usar um modelo pronto") na implantação, missão "Me leva", capacidades (§4.1), perguntas (§4.2), cartões "Faz comigo" e "Faz pra mim", "Ver a IA atender" com o roteiro | M | Fases 3 e 4 |
| 6. Desfazer e atualizar | Desfazer item e pacote (§3.6), atualização de versão com diferença por item (§3.7) | M | — |
| 7. Piloto | Uma empresa real por ramo, em ensaio. Medir viu a IA em 24 h e publicou em 7 dias. Marcar `validadoComClienteReal` | contínuo | uma empresa piloto por segmento |

A 2ª leva (6 ramos) é só conteúdo: fase 0 + fase 1, de 2 a 3 dias por ramo.

---

## 7. Testes: o que provar

Os testes de banco rodam em `pnpm test:db`, com o baseline num Postgres real, como
`lib/ai/equipe-pronta/instalar.test.ts`. A prova de tela segue a DoD 12.

| Prova | Como |
|---|---|
| **Idempotência** | Instalar o pacote completo duas vezes: na segunda, zero escritas, contando linhas de cada tabela antes e depois e no `api_audit_log` de efeito. Instalar, matar no meio da peça 6 e retomar: resultado igual ao de uma instalação limpa |
| **Transação por peça** | Forçar erro no aplicador 7: peças 1–6 ficam, a 7 não deixa linha nenhuma, as 8+ independentes seguem, e o registro fica `parcial` |
| **Não sobrescrever** | Empresa com tag `familia` em 12 negócios, resposta `/docs`, funil "Vendas" com 31 negócios e etapa "Triagem": depois de instalar, todos byte a byte iguais (hash antes e depois), e os conflitos registrados como `reaproveitado` ou `renomeado` |
| **Nunca renomear nem apagar** | Varredura: nenhum aplicador emite `UPDATE` de nome nem `DELETE` sobre item que não está no registro como `criado`. Cerca estática no estilo das cercas de `tests/unit` |
| **Desfazer sem apagar dado** | Instalar, criar negócios nas etapas do pacote, preencher campos, marcar horário no tipo do pacote, desfazer tudo: contatos, negócios, valores de campo e agendamentos intactos; funil, campo e tipo `arquivado`; resposta rápida sem uso removida |
| **Edição à mão** | Editar um tipo de agendamento depois de instalar: desfazer pergunta; atualizar para a v2 não toca nele e mostra a diferença |
| **Atualização** | v1 → v2 com item novo, item mudado e item removido: cria, reaplica só o não editado, não apaga o removido |
| **Isolamento** | Duas organizações: instalar em A não cria nada em B. O registro de A não é lido por B (RLS). Entrada de cartão com `organization_id` de B é ignorada |
| **Plano** | Org num plano Start, Growth ou Scale (perfil "completa"): instala todas as peças. Com a leitura do plano falhando (régua de falha), as peças fora do Atendimento ficam `falhou`, motivo `fora_do_plano`, e "Retomar" completa |
| **O Vix não fala com o cliente final** | Cerca: nenhum arquivo em `lib/pacotes-de-ramo/` importa envio de mensagem, agendamento ou proposta. Depois de instalar, `messages` outbound = 0, agentes em ensaio, follow-ups e automações desligados, modelos da Meta sem envio |
| **Só o clique executa** | Capacidades do Vix: o modelo propõe, nada grava até `confirmar.ts`. Extensão de `assistente-escritas-so-no-clique.test.ts` |
| **Esquema do conteúdo** | Os 4 pacotes passam pelo Zod: sem preço, sem alvo, sem palavra de promessa, chaves únicas, `{{n}}` com exemplo, referências existentes. D5: `produtos` vazio, tipo de agendamento sem duração, campo de opções da empresa com `pede`, e nenhum termo da lista proibida (nome de lei, ordem profissional, data, horário) |
| **Pela tela (DoD 12)** | Playwright em banco fresco: admin instala Imigração com o Vix no modo "Faz comigo", resolve o conflito, vê "O que foi instalado", desfaz um item, nos temas claro e escuro, em 1440 e 390 |
| **As três entradas** | Playwright: (1) conta nova escolhe "Imigração e vistos" em "Qual é o seu negócio?" e cai na instalação com o Vix; "Pular, monto do zero" segue para as boas-vindas sem gravar nada; (2) Vix › Implantação mostra "Usar um modelo pronto" como primeiro passo, e cada modo abre o lugar certo; (3) Configurar › Empresa › Modelos prontos mostra o instalado, desfaz e oferece a versão nova |
| **Desfazer tudo só pelo dono (D8)** | Admin que não é `organizations.created_by` recebe 403 em desfazer o modelo inteiro e consegue desfazer um item. O catálogo do Vix não tem `pacote_desfazer_tudo` |
| **IA sem chave (D2)** | Org sem chave própria: a Equipe pronta instala e o ensaio responde pela IA do plano, e a franquia sobe. Com chave própria cadastrada, a franquia não sobe |
| **Fora do menu lateral** | Teste do catálogo: o item `/app/settings/tenant/modelos-prontos` existe, está em `organizacao`, e não tem `sidebar` |
| **Vocabulário da tela** | Cerca: nenhum rótulo do arquivo de textos dos Modelos prontos nem texto das telas e da missão contém "pacote" ou "ramo" |
