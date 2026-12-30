/**
 * O AGENTE PAGO PELA CHAVE DA PLATAFORMA RODA SÓ NO CLAUDE HAIKU 5.5.
 *
 * Decisão do dono do produto (Lucas, 27/12/2026: "é assim mesmo que quero").
 * A IA incluída no plano é paga pela chave da INSTALAÇÃO (`ANTHROPIC_API_KEY`
 * do app e do worker), e é a franquia do plano que paga cada conversa. Com ela,
 * o agente roda neste modelo e em nenhum outro. Quem quer outro modelo cadastra
 * a própria chave em IA › Credenciais, e aí a escolha é livre.
 *
 * ═══ UMA constante, três camadas ═══
 *
 *   1. a TELA do agente (`app/app/ai/agents/[id]/_components/AgentForm.tsx`):
 *      sem chave própria, o seletor mostra só este modelo;
 *   2. a API que salva e publica a versão (`lib/ai/agents/edicao.ts`,
 *      `lib/ai/agents/publish.ts`, as rotas de versão e a criação do agente):
 *      versão sem `credential_id` com outro modelo é AJUSTADA para este;
 *   3. a EXECUÇÃO (`lib/agent-engine/edge/llm/run-model-call.ts`): a chamada do
 *      agente que a chave da plataforma paga roda neste modelo mesmo que a
 *      versão diga outro — é o que leva os agentes já publicados ao Haiku no
 *      deploy, sem ninguém abrir a tela. O custo gravado é o do modelo que rodou.
 *
 * Trocar o modelo no futuro é trocar ESTA linha. O modelo com que a equipe
 * pronta nasce (`lib/ai/equipe-pronta/modelo-padrao.ts`) aponta para cá.
 *
 * ═══ Quando a regra NÃO vale ═══
 *
 *   • a versão tem `credential_id` (chave própria da empresa): escolha livre;
 *   • a instalação não tem a chave deste provedor no ambiente: não haveria como
 *     rodar o modelo, e forçá-lo deixaria o agente mudo — fica o que era;
 *   • o Vix (`lib/assistente/provedor/chave-da-plataforma.ts`, `VIX_MODELO`) e
 *     os juízes internos do motor (`lib/ai/decisao/*`): têm escolha própria.
 *
 * Arquivo sem dependência nenhuma, de propósito: a tela (cliente), as rotas e o
 * motor importam daqui, e nenhum deles pode arrastar o outro para dentro.
 */
export const MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES = {
  provider: "anthropic",
  model: "claude-haiku-5-5",
} as const;

/** O par (provedor, modelo) já é o da chave da plataforma? */
export function ehOModeloDaChaveDaPlataforma(provider: string | null | undefined, model: string | null | undefined): boolean {
  return (
    provider === MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.provider &&
    model === MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.model
  );
}

/** O que a versão do agente diz sobre modelo e chave — só o que a regra lê. */
export interface ModeloDaVersao {
  provider: string;
  model: string;
  credential_id: string | null;
  /** O modelo do papel Operador; nulo = "o mesmo que conversa". */
  operator_model?: string | null;
}

/**
 * A versão como ela deve ser gravada: sem `credential_id`, e com a chave da
 * plataforma existindo na instalação, provedor e modelo viram os da plataforma
 * e o modelo do Operador volta a "o mesmo que conversa".
 *
 * Devolve a versão INTACTA (o mesmo objeto) quando nada muda, e `ajustada` diz
 * se mudou — quem grava usa isso para auditar o ajuste.
 */
export function versaoNoModeloDaChaveDaPlataforma<T extends ModeloDaVersao>(
  versao: T,
  instalacaoTemAChave: boolean,
): { versao: T; ajustada: boolean } {
  if (versao.credential_id !== null || !instalacaoTemAChave) return { versao, ajustada: false };
  const operadorForaDaRegra =
    versao.operator_model !== undefined &&
    versao.operator_model !== null &&
    versao.operator_model !== MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.model;
  if (ehOModeloDaChaveDaPlataforma(versao.provider, versao.model) && !operadorForaDaRegra) {
    return { versao, ajustada: false };
  }
  return {
    versao: {
      ...versao,
      provider: MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.provider,
      model: MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.model,
      ...(versao.operator_model !== undefined ? { operator_model: null } : {}),
    },
    ajustada: true,
  };
}
