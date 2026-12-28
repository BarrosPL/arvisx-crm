/**
 * As duas constantes que o MOTOR precisa da equipe pronta — num arquivo sem
 * dependência nenhuma, para a trava de plano (`lib/cobranca/`) não carregar o
 * catálogo de papéis inteiro dentro do worker só por causa de dois literais.
 */

/** O destino na navegação e nas travas de plano. Um literal só, importado. */
export const DESTINO_DA_EQUIPE_PRONTA = "/app/ai/equipe-pronta";

/** A chave em `ai_agents.config` que marca um agente como instalado pela equipe pronta. */
export const CHAVE_DE_CONFIG = "equipe_pronta";

/**
 * O id do nó de gatilho de toda escada de retomada da equipe (`regua.ts`). É
 * por ele que o motor de follow-up sabe que a inscrição acabou de nascer
 * (`gatilhos/trava-do-fluxo.ts`). Mora aqui, e não na régua, para o motor não
 * carregar o construtor de grafo.
 */
export const NO_DE_INICIO_DA_ESCADA = "inicio";

/**
 * O VÍNCULO DE UM MATERIAL COM A EQUIPE (PR-A do "Vix implantador", 27/12/2026).
 *
 * Material com `source_metadata.vinculo = "equipe"` é da Equipe pronta: o
 * instalador junta esses materiais (ativos) à fonte da equipe na lista dos
 * quatro agentes (`materiaisLigadosAEquipe`, em `instalar.ts`). Quem grava é o
 * cartão do Vix (`conhecimento_criar_perguntas` com destino "equipe").
 * Ponteiro no metadado, sem coluna nova: a lista vive na versão do agente, que
 * é o que o motor lê, e o metadado só diz "ligue isto à equipe".
 */
export const CHAVE_DO_VINCULO = "vinculo";
export const VINCULO_DA_EQUIPE = "equipe";

/**
 * Quantos materiais ligados à equipe entram na lista (mais a fonte da própria
 * equipe = 20, o teto da lista de ids sem FK: CLAUDE.md, Modelagem). Acima
 * disso o cartão recusa: com tanto material, a leitura direta corta o índice e
 * a busca por assunto (com chave) é o caminho.
 */
export const MAXIMO_DE_MATERIAIS_DA_EQUIPE = 19;
