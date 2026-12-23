/**
 * Modelos prontos (pacotes de ramo) — o vocabulário fechado do registro
 * (migration 9849).
 *
 * Cada tupla é o par TypeScript de um CHECK do banco, e o invariante
 * `tests/invariants/vocabulario-banco-x-typescript.test.ts` compara os dois
 * lados lendo ESTE arquivo: um valor novo entra aqui e na migration no mesmo
 * commit. Plano: `docs/arvisx/nichos/PLANO-INSTALADOR.md` §3.4.
 *
 * `pacote_instalacoes.pacote_id` fica SEM lista no CHECK (só o formato): a 2ª
 * leva acrescenta ramos sem migration, e o id válido é o do manifesto.
 */

/** `pacote_instalacoes.estado`. */
export const ESTADOS_DA_INSTALACAO = ["instalando", "concluido", "parcial", "desfeito"] as const;
export type EstadoDaInstalacao = (typeof ESTADOS_DA_INSTALACAO)[number];

/** `pacote_instalacoes.modo`: por onde a pessoa instalou. */
export const MODOS_DA_INSTALACAO = ["tela", "vix_leva", "vix_comigo", "vix_pra_mim"] as const;
export type ModoDaInstalacao = (typeof MODOS_DA_INSTALACAO)[number];

/** `pacote_itens.peca`, na ordem em que o motor instala (protótipo e plano §3.3). */
export const PECAS = [
  "funis",
  "campos",
  "tags",
  "respostas",
  "agendamentos",
  "produtos",
  "proposta",
  "metas",
  "followups",
  "automacoes",
  "modelosWhatsapp",
  "equipe",
] as const;
export type Peca = (typeof PECAS)[number];

/**
 * `pacote_itens.situacao`.
 * - `criado`: o modelo criou; desfazer tira.
 * - `reaproveitado`: já era da empresa ("Já era sua"); nunca sai.
 * - `renomeado`: criado com outro nome por causa de um nome repetido.
 * - `rascunho`: guardado só no registro (ex.: modelo do WhatsApp sem número oficial).
 * - `pulado`: a pessoa escolheu não instalar, ou a peça pede algo que é só da empresa.
 * - `falhou`: a peça voltou atrás; "Retomar" tenta de novo.
 * - `desfeito` / `arquivado`: saiu (sem uso) ou ficou arquivado (com uso).
 */
export const SITUACOES_DO_ITEM = [
  "criado",
  "reaproveitado",
  "renomeado",
  "rascunho",
  "pulado",
  "falhou",
  "desfeito",
  "arquivado",
] as const;
export type SituacaoDoItem = (typeof SITUACOES_DO_ITEM)[number];

/** `pacote_itens.alvo_tabela`: o ponteiro polimórfico, com vocabulário fechado (anti-pattern 8). */
export const ALVOS_DO_ITEM = [
  "crm_pipelines",
  "crm_stages",
  "crm_pipelines.settings.fields",
  "organizations.settings.tags",
  "message_templates",
  "calendar_event_types",
  "proposal_templates",
  "followup_flow_pointers",
  "equipe_pronta_perfis",
] as const;
export type AlvoDoItem = (typeof ALVOS_DO_ITEM)[number];
