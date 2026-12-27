/**
 * PAGADOR `chave_plataforma`: o Vix roda num modelo Claude pela chave de API
 * da instalação (a NOSSA chave: quem paga é a plataforma, não a empresa).
 *
 * É a SAÍDA decidida pelo dono para o caso de a assinatura não poder ser usada.
 * A chave é a mesma chave de plataforma dos agentes, lida pelo leitor que já
 * existe (`chaveDePlataforma`); este arquivo é o único do assistente que a
 * alcança (`tests/unit/assistente-provedor-cerca.test.ts`), e ela nunca sai
 * daqui: só o modelo montado.
 *
 * O MODELO é escolhido pela chave da instalação `VIX_MODELO` (Painel ›
 * Configuração), sem deploy, entre os da lista `MODELOS_DO_VIX`. Decisão do dono
 * de 27/12/2026 (revê a de 25/12): o padrão é Claude Haiku 5.5, porque "o segredo
 * não é trocar o modelo, é melhorar como o Vix usa ele" (ensaios de 27/12: Sonnet
 * 90%, Haiku 83%). Usar o Sonnet é trocar a chave para `claude-sonnet-5-5`.
 * Valor ausente, desconhecido ou fora
 * da lista vale o padrão (uma chave mal escrita não liga um modelo sem preço).
 *
 * O ESFORÇO de raciocínio (`VIX_ESFORCO`: low, medium ou high; padrão low) vai
 * ao provedor junto do pedido. Os dois modelos raciocinam por padrão
 * (pensamento adaptativo), e o raciocínio conta como saída: por isso o turno
 * soma `margemDeRaciocinio` ao teto de saída de cada passo.
 *
 * O custo é o real, pela tabela de preços do motor (`pricing.ts`). O freio
 * técnico (mensagens por minuto e tamanho) e o teto diário valem igual.
 *
 * Só é usado quando `VIX_PAGADOR` vale `chave_plataforma`. Não há queda da
 * assinatura para cá.
 */
import { costCents } from "@/lib/agent-engine/edge/llm/pricing";
import { buildModel, chaveDePlataforma } from "@/lib/ai/runtime/agent";
import { valorDaInstalacao } from "@/lib/instalacao/config";

import { statusEDetalheDoErro, type MotivoDeIndisponibilidade, type ProvedorDoVix } from "./tipos";

const PAGADOR = "chave_plataforma" as const;
const PROVEDOR = "anthropic";
/** Os modelos que `VIX_MODELO` aceita. Todos têm preço na tabela do motor (teste prova). */
export const MODELOS_DO_VIX = ["claude-sonnet-5-5", "claude-haiku-5-5"] as const;
export type ModeloDoVix = (typeof MODELOS_DO_VIX)[number];

/** O modelo padrão deste pagador (decisão do dono de 27/12/2026). */
export const MODELO_DA_CHAVE_DA_PLATAFORMA: ModeloDoVix = "claude-haiku-5-5";

export const ESFORCOS_DO_VIX = ["low", "medium", "high"] as const;
export type EsforcoDoVix = (typeof ESFORCOS_DO_VIX)[number];
/** Conversa curta, com ferramentas: o esforço baixo é o ponto de partida recomendado. */
export const ESFORCO_PADRAO: EsforcoDoVix = "low";

/** Tokens a mais no teto de saída de cada passo, para o raciocínio adaptativo caber. */
export const MARGEM_DE_RACIOCINIO: Record<EsforcoDoVix, number> = { low: 1024, medium: 2048, high: 4096 };

/** O modelo em vigor: `VIX_MODELO` se estiver na lista, senão o padrão. */
export async function modeloDoVix(): Promise<ModeloDoVix> {
  const bruto = ((await valorDaInstalacao("VIX_MODELO")).valor ?? "").trim().toLowerCase();
  return (MODELOS_DO_VIX as readonly string[]).includes(bruto) ? (bruto as ModeloDoVix) : MODELO_DA_CHAVE_DA_PLATAFORMA;
}

/** O esforço em vigor: `VIX_ESFORCO` se for um dos três, senão o padrão. */
export async function esforcoDoVix(): Promise<EsforcoDoVix> {
  const bruto = ((await valorDaInstalacao("VIX_ESFORCO")).valor ?? "").trim().toLowerCase();
  return (ESFORCOS_DO_VIX as readonly string[]).includes(bruto) ? (bruto as EsforcoDoVix) : ESFORCO_PADRAO;
}
function classificar(erro: unknown): MotivoDeIndisponibilidade {
  const { status } = statusEDetalheDoErro(erro);
  if (status === null) return "rede";
  if (status === 429 || status === 402) return "limite_de_uso";
  if (status === 401 || status === 403) return "sem_autorizacao";
  if (status >= 500) return "falha_do_provedor";
  return "erro_de_pedido";
}

export async function chaveDaPlataforma(): Promise<ProvedorDoVix> {
  const chave = chaveDePlataforma(PROVEDOR);
  if (chave === null) return { disponivel: false, pagador: PAGADOR, motivo: "sem_chave" };
  const [modelo, esforco] = await Promise.all([modeloDoVix(), esforcoDoVix()]);
  return {
    disponivel: true,
    pagador: PAGADOR,
    provedor: PROVEDOR,
    modelo,
    model: buildModel(PROVEDOR, chave, modelo),
    opcoesDoProvedor: { anthropic: { effort: esforco } },
    margemDeRaciocinio: MARGEM_DE_RACIOCINIO[esforco],
    custoUsdCents: (uso) =>
      costCents(modelo, {
        inputTokens: uso.entrada,
        outputTokens: uso.saida,
        cacheReadTokens: uso.cacheLeitura ?? 0,
        cacheWriteTokens: uso.cacheEscrita ?? 0,
      }) ?? 0,
    classificarFalha: classificar,
  };
}
