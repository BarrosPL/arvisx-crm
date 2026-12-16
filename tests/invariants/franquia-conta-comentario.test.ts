import { beforeAll, describe, expect, it } from "vitest";

import { sql } from "./gov-helpers";
import { assinar, chaveDeCobranca, comoServidor, criarOrg, uuid, valor } from "./cobranca-helpers";

/**
 * A FRANQUIA CONTA O COMENTÁRIO RESPONDIDO PELO AGENTE (P15; migration 9845).
 *
 * `fn_ia_do_plano` somava só contatos distintos de `llm_calls`. Agora soma
 * também as decisões do agente de comentários carimbadas em
 * `conta_na_franquia_em` dentro do ciclo, cujo turno foi pago pela chave da
 * plataforma. O carimbo é de `lib/comentarios/agentes/execucao.ts` (medido em
 * `aprovacao.test.ts`); aqui se mede a soma:
 *
 *   1. decisão sem carimbo não conta (sugestão, simulada, ocultar…);
 *   2. decisão carimbada conta UMA conversa;
 *   3. turno pago pela chave da empresa não conta;
 *   4. carimbo fora do ciclo não conta;
 *   5. ⭐ sem carimbo nenhum, o número é o de antes (nada muda ao aplicar).
 */

const P = "1a909845-0000-4000-8000";
const ORG = uuid(P, 1);
const PLANO = uuid(P, 900);
const CANAL = uuid(P, 800);
const AGENTE = uuid(P, 700);

let sequencia = 0;
function decisao(d: { carimbo: string | null; origem?: "plataforma" | "cliente" }): void {
  sequencia += 1;
  const comentario = uuid(P, 100 + sequencia);
  const chamada = uuid(P, 300 + sequencia);
  sql(`
    insert into public.llm_calls (id, organization_id, purpose, provider, model, input_tokens, output_tokens, cost_cents, latency_ms, status, origem_da_chave)
      values ('${chamada}', '${ORG}', 'comment_turn', 'anthropic', 'claude-haiku-5-5', 10, 10, 0, 100, 'ok', '${d.origem ?? "plataforma"}');
    insert into public.social_comments (id, organization_id, channel_session_id, comment_id, text, commented_at, estado)
      values ('${comentario}', '${ORG}', '${CANAL}', 'c9845-${sequencia}', 'quanto custa?', now(), 'respondido');
    insert into public.decisoes_de_comentario
      (organization_id, social_comment_id, agent_id, classe, acoes, texto_publico, estado, decidida_por, llm_call_id, conta_na_franquia_em)
      values ('${ORG}', '${comentario}', '${AGENTE}', 'duvida', array['responder_publico'], 'Oi!', 'executada', 'agente', '${chamada}',
              ${d.carimbo === null ? "null" : d.carimbo});
  `);
}

const conversas = () => Number(valor(comoServidor(`select coalesce(conversas::text, '') from public.fn_ia_do_plano('${ORG}')`)));

beforeAll(() => {
  criarOrg(ORG, "franquia-9845");
  sql(`
    insert into public.cobranca_planos (id, nome, preco_cents, intervalo, teto_ia_usd_cents, franquia_conversas_ia)
      values ('${PLANO}', 'Mensal 9845', 12990, 'mes', 1200, 50);
    insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted, display_name)
      values ('${CANAL}', '${ORG}', 'c9845-franquia', '\\x00'::bytea, 'instagram · @franquia9845');
    insert into public.ai_agents (id, organization_id, name, system_prompt, kind, channel)
      values ('${AGENTE}', '${ORG}', 'Comentários 9845', 'Assistente.', 'mcp_agent', 'comments');
  `);
  assinar(ORG, PLANO);
  chaveDeCobranca("ligado");
});

describe("9845 — a franquia conta o comentário respondido pelo agente", () => {
  it("⭐ sem carimbo, nada muda; com carimbo no ciclo, uma conversa por decisão", () => {
    const antes = conversas();
    decisao({ carimbo: null });
    expect(conversas(), "decisão sem carimbo contou").toBe(antes);

    decisao({ carimbo: "now()" });
    expect(conversas()).toBe(antes + 1);
    decisao({ carimbo: "now()" });
    expect(conversas()).toBe(antes + 2);
  });

  it("turno pago pela chave da empresa não conta, nem carimbo de antes do ciclo", () => {
    const antes = conversas();
    decisao({ carimbo: "now()", origem: "cliente" });
    decisao({ carimbo: "now() - interval '400 days'" });
    expect(conversas()).toBe(antes);
  });

  it("a coluna nasce nula e o índice parcial existe", () => {
    expect(valor(`select column_default is null and is_nullable = 'YES' from information_schema.columns
                   where table_schema = 'public' and table_name = 'decisoes_de_comentario' and column_name = 'conta_na_franquia_em';`)).toBe("t");
    expect(valor(`select count(*) from pg_indexes where schemaname = 'public' and indexname = 'decisoes_de_comentario_franquia_idx';`)).toBe("1");
  });
});
