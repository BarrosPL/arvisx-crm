/**
 * O ESTADO REAL DOS CARTÕES DA CONVERSA, como o Vix o lê.
 *
 * O modelo só via o texto das mensagens. O clique no cartão acontece fora
 * dele, e por isso ele afirmava "não foi criado" de um material que existia e
 * "foi criado" de uma etapa que ele só tinha proposto. Agora cada turno
 * recebe, lido do banco no momento, o que cada cartão desta conversa virou.
 *
 * Só cartões desta conversa, desta pessoa e desta empresa. O resultado passa
 * pelo mesmo filtro de segredo e vai dentro do bloco de dado não confiável
 * (a fala do agente testado é texto gerado por modelo, não instrução).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { embrulharComoDado } from "./dado-nao-confiavel";
import { frasesDoResultado } from "./resultado-do-cartao";
import type { ContextoDoAssistente } from "./tipos";

const CARTOES_NO_BLOCO = 12;

export interface CartaoLido {
  id: string;
  capacidade: string;
  estado: string;
  resumo: string;
  resultado: unknown;
  expira_em: string;
  created_at: string;
}

export async function lerCartoesDaConversa(
  admin: SupabaseClient,
  ctx: ContextoDoAssistente,
  conversaId: string,
): Promise<CartaoLido[]> {
  const { data } = await admin
    .from("assistente_acoes")
    .select("id, capacidade, estado, resumo, resultado, expira_em, created_at")
    .eq("organization_id", ctx.orgId)
    .eq("user_id", ctx.userId)
    .eq("conversa_id", conversaId)
    .order("created_at", { ascending: false })
    .limit(CARTOES_NO_BLOCO);
  return ((data ?? []) as CartaoLido[]).reverse();
}

/** O estado como o modelo deve entendê-lo, em uma frase sem código interno. */
export function situacaoDoCartao(c: Pick<CartaoLido, "estado" | "expira_em">, agora: Date): string {
  switch (c.estado) {
    case "proposta":
      return new Date(c.expira_em).getTime() < agora.getTime()
        ? "expirada: a pessoa não confirmou a tempo e NADA foi feito"
        : "aguardando o clique da pessoa: NADA foi feito ainda";
    case "confirmada":
      return "em andamento: a pessoa confirmou e a ação está rodando; o resultado ainda não saiu";
    case "executada":
      return "executada: a ação aconteceu";
    case "falhou":
      return "falhou: a ação não foi concluída";
    case "cancelada":
      return "cancelada pela pessoa: NADA foi feito";
    case "expirada":
      return "expirada: a pessoa não confirmou a tempo e NADA foi feito";
    default:
      return "estado desconhecido: não afirme que foi feito";
  }
}

/**
 * O bloco do prompt. Vazio (null) quando a conversa não tem cartão: não há o
 * que dizer, e o prompt não ganha ruído.
 */
export function descreverCartoes(cartoes: CartaoLido[], agora: Date = new Date()): string | null {
  if (cartoes.length === 0) return null;
  const lista = cartoes.map((c, i) => ({
    numero: i + 1,
    proposta: c.resumo,
    situacao: situacaoDoCartao(c, agora),
    ...(c.estado === "executada" ? { o_que_aconteceu: frasesDoResultado(c.capacidade, c.resultado, (s) => s) } : {}),
  }));
  return embrulharComoDado("cartoes_da_conversa", lista);
}
