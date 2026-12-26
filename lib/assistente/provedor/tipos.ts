/**
 * A COSTURA DO PROVEDOR DO VIX — tipos.
 *
 * Quem paga o modelo do assistente é UMA escolha da instalação (`VIX_PAGADOR`).
 * Cada pagador é um arquivo desta pasta que devolve um `ProvedorPronto` ou diz
 * por que não está disponível. O resto do assistente não sabe qual é.
 *
 * NÃO HÁ QUEDA de um pagador para o outro: se o pagador escolhido falha, o
 * assistente responde que está indisponível. Quem troca de pagador é quem
 * administra a instalação, pela chave.
 */
import type { LanguageModel } from "ai";

/** Os valores de `VIX_PAGADOR`. Ausente ou desconhecido vale `desligado`. */
export const PAGADORES = ["desligado", "hermes", "chave_plataforma"] as const;
export type Pagador = (typeof PAGADORES)[number];

/** Por que o assistente não pode responder agora. Vai para o log e a auditoria, nunca cru para o usuário. */
export type MotivoDeIndisponibilidade =
  | "desligado"
  | "sem_hermes"
  | "sem_chave"
  | "limite_de_uso"
  | "sem_autorizacao"
  | "resposta_invalida"
  | "falha_do_provedor"
  | "erro_de_pedido"
  | "rede";

export interface UsoDeTokens {
  /** Toda a entrada, inclusive o que foi lido ou gravado no cache. */
  entrada: number;
  saida: number;
  /** Tokens de entrada lidos do cache de prompt (cobrados a ~10%). */
  cacheLeitura?: number;
  /** Tokens de entrada gravados no cache de prompt. */
  cacheEscrita?: number;
}

export interface ProvedorPronto {
  pagador: Exclude<Pagador, "desligado">;
  provedor: string;
  modelo: string;
  model: LanguageModel;
  /**
   * Opções do provedor que vão em todo pedido (ex.: o esforço de raciocínio da
   * Anthropic). Ausente = nenhuma. Juntadas às do turno em `turno.ts`.
   */
  opcoesDoProvedor?: { anthropic?: { effort?: "low" | "medium" | "high" } };
  /** Tokens a mais no teto de saída de cada passo para o raciocínio do modelo. Ausente = zero. */
  margemDeRaciocinio?: number;
  /** O custo da chamada em centavos de dólar. Hermes (assinatura da plataforma): zero. */
  custoUsdCents: (uso: UsoDeTokens) => number;
  /** Classifica um erro da chamada. */
  classificarFalha: (erro: unknown) => MotivoDeIndisponibilidade;
}

export type ProvedorDoVix =
  | ({ disponivel: true } & ProvedorPronto)
  | { disponivel: false; pagador: Pagador; motivo: MotivoDeIndisponibilidade };

/** Status HTTP e texto de um erro do SDK, sem depender da classe dele. */
export function statusEDetalheDoErro(erro: unknown): { status: number | null; detalhe: string } {
  const e = erro as { statusCode?: unknown; status?: unknown; message?: unknown; responseBody?: unknown } | null;
  const bruto = e?.statusCode ?? e?.status;
  const status = typeof bruto === "number" && Number.isFinite(bruto) ? bruto : null;
  const detalhe = [e?.message, e?.responseBody].filter((t): t is string => typeof t === "string").join(" ");
  return { status, detalhe };
}
