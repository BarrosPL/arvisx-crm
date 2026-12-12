import { beforeAll, describe, expect, it } from "vitest";

import { countAs, sql } from "./gov-helpers";
import {
  comoAnon, comoServidor, comoUsuario, criarOrg, criarUsuarios, erroDe, insercaoDeCanal, uuid, valor, vincular,
} from "./cobranca-helpers";
import { ACOES_DO_AGENTE_DE_COMENTARIOS } from "@/lib/comentarios/agentes/vocabulario";

/**
 * AGENTES DE IA DE COMENTÁRIOS — a fundação de dados (ArvisX, migration 9841).
 *
 * Quatro tabelas novas no molde de `social_comments` (9810/9819): leitura pela
 * sessão de GERENTE para cima, na própria organização; escrita só do servidor.
 * Por isso a prova de isolamento é este arquivo (`PROVA_PROPRIA` em
 * `rls-completude-varredura.test.ts`), e não `rls-isolation.test.ts`, cujo
 * usuário semeado é `agent`. O que se mede:
 *
 *   0. o PAPEL: gerente e admin leem; agent e viewer leem zero;
 *   1. VAZAMENTO nos dois sentidos, nas quatro tabelas;
 *   2. a sessão NÃO escreve; `anon` não lê;
 *   3. o gatilho `fn_agente_de_comentarios_mesma_org` recusa referência de outra
 *      organização e agente que não é de comentários;
 *   4. as regras de roteamento: vários agentes por conexão, um padrão só,
 *      padrão sem filtro, regra com filtro, tetos;
 *   5. `social_comments`: `rede`, os estados novos e a chave por rede;
 *   6. funil apagado desliga `criar_lead` em vez de travar a exclusão.
 */
const P = "e9019841-0000-4000-8000";
const ORG_A = uuid(P, 1);
const ORG_B = uuid(P, 2);
const GERENTE_A = uuid(P, 11);
const AGENTE_A = uuid(P, 12);
const GERENTE_B = uuid(P, 13);
const ADMIN_A = uuid(P, 14);
const LEITOR_A = uuid(P, 15);
const CANAL_A = uuid(P, 21);
const CANAL_B = uuid(P, 22);
const IA_A1 = uuid(P, 31);
const IA_A2 = uuid(P, 32);
const IA_B = uuid(P, 33);
const IA_WHATSAPP_A = uuid(P, 34);
const FUNIL_A = uuid(P, 41);
const ETAPA_A = uuid(P, 42);
const FUNIL_B = uuid(P, 43);
const ETAPA_B = uuid(P, 44);
const FUNIL_TEMP = uuid(P, 45);
const ETAPA_TEMP = uuid(P, 46);
const REGRA_A = uuid(P, 51);
const REGRA_B = uuid(P, 52);
const COMENTARIO_A = uuid(P, 61);
const COMENTARIO_B = uuid(P, 62);
const DECISAO_A = uuid(P, 71);
const DECISAO_B = uuid(P, 72);
const PUB_A = uuid(P, 81);
const PUB_B = uuid(P, 82);

const TABELAS = [
  "agentes_de_comentarios",
  "agentes_de_comentarios_canais",
  "decisoes_de_comentario",
  "publicacoes_sociais",
] as const;

/** O MESMO id de comentário nas duas organizações e nas duas redes, de propósito. */
const ID_NA_REDE = "17865799348089041";

function agente(id: string, org: string, canal: "comments" | "whatsapp" = "comments"): string {
  return `insert into public.ai_agents (id, organization_id, name, system_prompt, kind, channel)
            values ('${id}', '${org}', 'Comentários ${id.slice(-4)}', 'p', 'mcp_agent', '${canal}')
            on conflict (id) do nothing`;
}

beforeAll(() => {
  criarUsuarios([
    [GERENTE_A, "gerente-a-9841@invariant.test"],
    [AGENTE_A, "agente-a-9841@invariant.test"],
    [GERENTE_B, "gerente-b-9841@invariant.test"],
    [ADMIN_A, "admin-a-9841@invariant.test"],
    [LEITOR_A, "leitor-a-9841@invariant.test"],
  ]);
  criarOrg(ORG_A, "comentarios-9841-a");
  criarOrg(ORG_B, "comentarios-9841-b");
  vincular(GERENTE_A, ORG_A, "manager");
  vincular(AGENTE_A, ORG_A, "agent");
  vincular(GERENTE_B, ORG_B, "manager");
  vincular(ADMIN_A, ORG_A, "admin");
  vincular(LEITOR_A, ORG_A, "viewer");
  sql(`${insercaoDeCanal(CANAL_A, ORG_A)} on conflict (id) do nothing;
       ${insercaoDeCanal(CANAL_B, ORG_B)} on conflict (id) do nothing;
       ${agente(IA_A1, ORG_A)}; ${agente(IA_A2, ORG_A)}; ${agente(IA_B, ORG_B)};
       ${agente(IA_WHATSAPP_A, ORG_A, "whatsapp")};
       insert into public.crm_pipelines (id, organization_id, name, slug) values
         ('${FUNIL_A}', '${ORG_A}', 'Funil 9841 A', 'f9841-a'),
         ('${FUNIL_B}', '${ORG_B}', 'Funil 9841 B', 'f9841-b') on conflict do nothing;
       insert into public.crm_stages (id, organization_id, pipeline_id, name, slug, position) values
         ('${ETAPA_A}', '${ORG_A}', '${FUNIL_A}', 'Novo', 'e9841-a', 1000),
         ('${ETAPA_B}', '${ORG_B}', '${FUNIL_B}', 'Novo', 'e9841-b', 1000) on conflict do nothing;`);

  for (const t of [...TABELAS].reverse()) {
    sql(`delete from public.${t} where organization_id in ('${ORG_A}', '${ORG_B}');`);
  }
  sql(`delete from public.social_comments where organization_id in ('${ORG_A}', '${ORG_B}');`);

  sql(comoServidor(`
    insert into public.agentes_de_comentarios (agent_id, organization_id) values
      ('${IA_A1}', '${ORG_A}'), ('${IA_A2}', '${ORG_A}'), ('${IA_B}', '${ORG_B}');
    insert into public.agentes_de_comentarios_canais (id, organization_id, agent_id, channel_session_id, padrao) values
      ('${REGRA_A}', '${ORG_A}', '${IA_A1}', '${CANAL_A}', true),
      ('${REGRA_B}', '${ORG_B}', '${IA_B}', '${CANAL_B}', true);
    insert into public.social_comments (id, organization_id, channel_session_id, comment_id, text, commented_at) values
      ('${COMENTARIO_A}', '${ORG_A}', '${CANAL_A}', '${ID_NA_REDE}', 'comentario A', now()),
      ('${COMENTARIO_B}', '${ORG_B}', '${CANAL_B}', '${ID_NA_REDE}', 'comentario B', now());
    insert into public.decisoes_de_comentario (id, organization_id, social_comment_id, agent_id, regra_id, classe, acoes, motivo) values
      ('${DECISAO_A}', '${ORG_A}', '${COMENTARIO_A}', '${IA_A1}', '${REGRA_A}', 'duvida', '{responder_publico}', 'motivo A'),
      ('${DECISAO_B}', '${ORG_B}', '${COMENTARIO_B}', '${IA_B}', '${REGRA_B}', 'elogio', '{responder_publico}', 'motivo B');
    insert into public.publicacoes_sociais (id, organization_id, channel_session_id, rede, post_id, legenda) values
      ('${PUB_A}', '${ORG_A}', '${CANAL_A}', 'instagram', 'post-9841', 'legenda A'),
      ('${PUB_B}', '${ORG_B}', '${CANAL_B}', 'instagram', 'post-9841', 'legenda B')`));
});

describe("9841 — leitura de gerente para cima, isolada por organização", () => {
  it("⭐ gerente e admin leem a própria organização e zero da outra, nas quatro tabelas", () => {
    for (const t of TABELAS) {
      for (const quem of [GERENTE_A, ADMIN_A]) {
        expect(countAs(quem, `select count(*) from public.${t} where organization_id = '${ORG_A}';`), t).toBeGreaterThan(0);
        expect(countAs(quem, `select count(*) from public.${t} where organization_id = '${ORG_B}';`), t).toBe(0);
      }
      expect(countAs(GERENTE_B, `select count(*) from public.${t} where organization_id = '${ORG_B}';`), t).toBeGreaterThan(0);
      expect(countAs(GERENTE_B, `select count(*) from public.${t} where organization_id = '${ORG_A}';`), t).toBe(0);
    }
  });

  it("⭐ agent e viewer não leem nada, nem da própria organização", () => {
    for (const t of TABELAS) {
      for (const quem of [AGENTE_A, LEITOR_A]) {
        expect(countAs(quem, `select count(*) from public.${t};`), t).toBe(0);
      }
    }
  });

  it("anon não lê", () => {
    for (const t of TABELAS) {
      expect(erroDe(comoAnon(`select count(*) from public.${t}`))).toContain(`permission denied for table ${t}`);
    }
  });

  it("⭐ a sessão não insere, não altera e não apaga — só o servidor escreve", () => {
    expect(
      erroDe(comoUsuario(ADMIN_A, `insert into public.agentes_de_comentarios (agent_id, organization_id) values ('${IA_A2}', '${ORG_A}')`)),
    ).toContain("permission denied for table agentes_de_comentarios");
    for (const t of TABELAS) {
      expect(erroDe(comoUsuario(ADMIN_A, `update public.${t} set updated_at = now() where organization_id = '${ORG_A}'`))).toContain(
        `permission denied for table ${t}`,
      );
      expect(erroDe(comoUsuario(ADMIN_A, `delete from public.${t} where organization_id = '${ORG_A}'`))).toContain(
        `permission denied for table ${t}`,
      );
    }
    expect(valor(`select autonomia from public.agentes_de_comentarios where agent_id = '${IA_A1}';`)).toBe("sugerir");
  });
});

describe("9841 — o gatilho da mesma organização", () => {
  it("⭐ agente de outra organização é recusado na configuração e na regra", () => {
    expect(
      erroDe(comoServidor(`insert into public.agentes_de_comentarios (agent_id, organization_id) values ('${IA_B}', '${ORG_A}')`)),
    ).toContain("agente_de_comentarios_invalido");
    expect(
      erroDe(comoServidor(`insert into public.agentes_de_comentarios_canais (organization_id, agent_id, channel_session_id, filtro_palavras)
                             values ('${ORG_A}', '${IA_B}', '${CANAL_A}', '{preco}')`)),
    ).toContain("regra_de_comentarios_invalida");
  });

  it("⭐ agente de WhatsApp não vira agente de comentários", () => {
    expect(
      erroDe(comoServidor(`insert into public.agentes_de_comentarios (agent_id, organization_id) values ('${IA_WHATSAPP_A}', '${ORG_A}')`)),
    ).toContain("agente_de_comentarios_invalido");
  });

  it("conexão, funil e etapa de outra organização são recusados", () => {
    expect(
      erroDe(comoServidor(`insert into public.agentes_de_comentarios_canais (organization_id, agent_id, channel_session_id, filtro_palavras)
                             values ('${ORG_A}', '${IA_A2}', '${CANAL_B}', '{preco}')`)),
    ).toContain("regra_de_comentarios_invalida");
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios set criar_lead = true, pipeline_id = '${FUNIL_B}' where agent_id = '${IA_A2}'`)),
    ).toContain("agente_de_comentarios_invalido");
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios set pipeline_id = '${FUNIL_A}', stage_id = '${ETAPA_B}' where agent_id = '${IA_A2}'`)),
    ).toContain("agente_de_comentarios_invalido");
    expect(
      erroDe(comoServidor(`insert into public.publicacoes_sociais (organization_id, channel_session_id, rede, post_id)
                             values ('${ORG_A}', '${CANAL_B}', 'facebook', 'x')`)),
    ).toContain("publicacao_social_invalida");
  });

  it("decisão sobre comentário ou regra de outra organização é recusada", () => {
    expect(
      erroDe(comoServidor(`insert into public.decisoes_de_comentario (organization_id, social_comment_id, classe)
                             values ('${ORG_A}', '${COMENTARIO_B}', 'outro')`)),
    ).toContain("decisao_de_comentario_invalida");
    expect(
      erroDe(comoServidor(`update public.decisoes_de_comentario set regra_id = '${REGRA_B}' where id = '${DECISAO_A}'`)),
    ).toContain("decisao_de_comentario_invalida");
  });

  it("criar lead exige funil; com funil e etapa da organização, passa", () => {
    expect(erroDe(comoServidor(`update public.agentes_de_comentarios set criar_lead = true where agent_id = '${IA_A2}'`))).toContain(
      "agentes_de_comentarios_lead_tem_funil",
    );
    sql(comoServidor(`update public.agentes_de_comentarios set criar_lead = true, pipeline_id = '${FUNIL_A}', stage_id = '${ETAPA_A}'
                        where agent_id = '${IA_A2}'`));
    expect(valor(`select criar_lead::text from public.agentes_de_comentarios where agent_id = '${IA_A2}';`)).toBe("true");
  });

  it("⭐ funil apagado desliga criar_lead em vez de travar a exclusão", () => {
    sql(`insert into public.crm_pipelines (id, organization_id, name, slug) values ('${FUNIL_TEMP}', '${ORG_A}', 'Temp 9841', 'f9841-t') on conflict do nothing;
         insert into public.crm_stages (id, organization_id, pipeline_id, name, slug, position)
           values ('${ETAPA_TEMP}', '${ORG_A}', '${FUNIL_TEMP}', 'Novo', 'e9841-t', 1000) on conflict do nothing;`);
    sql(comoServidor(`update public.agentes_de_comentarios set criar_lead = true, pipeline_id = '${FUNIL_TEMP}', stage_id = '${ETAPA_TEMP}'
                        where agent_id = '${IA_A2}'`));
    sql(`delete from public.crm_stages where pipeline_id = '${FUNIL_TEMP}'; delete from public.crm_pipelines where id = '${FUNIL_TEMP}';`);
    expect(valor(`select count(*)::text from public.crm_pipelines where id = '${FUNIL_TEMP}';`)).toBe("0");
    expect(
      valor(`select criar_lead::text || ',' || coalesce(pipeline_id::text, 'nulo') || ',' || coalesce(stage_id::text, 'nulo')
               from public.agentes_de_comentarios where agent_id = '${IA_A2}';`),
    ).toBe("false,nulo,nulo");
  });
});

describe("9841 — as regras de roteamento (vários agentes por conexão)", () => {
  it("⭐ vários agentes na mesma conexão: o padrão e um por campanha convivem", () => {
    sql(comoServidor(`insert into public.agentes_de_comentarios_canais
        (organization_id, agent_id, channel_session_id, prioridade, filtro_publicacoes, filtro_palavras)
        values ('${ORG_A}', '${IA_A2}', '${CANAL_A}', 10, '{post-campanha}', '{preço}')`));
    expect(valor(`select count(*)::text from public.agentes_de_comentarios_canais where channel_session_id = '${CANAL_A}';`)).toBe("2");
  });

  it("⭐ um padrão só por conexão", () => {
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios_canais set padrao = true, filtro_publicacoes = '{}', filtro_palavras = '{}'
                             where agent_id = '${IA_A2}' and channel_session_id = '${CANAL_A}'`)),
    ).toContain("agentes_de_comentarios_canais_um_padrao_uidx");
  });

  it("padrão não tem filtro; regra que não é padrão tem ao menos um", () => {
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios_canais set filtro_palavras = '{oi}' where id = '${REGRA_A}'`)),
    ).toContain("agentes_de_comentarios_canais_padrao_ou_filtro");
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios_canais set filtro_publicacoes = '{}', filtro_palavras = '{}'
                             where agent_id = '${IA_A2}' and channel_session_id = '${CANAL_A}'`)),
    ).toContain("agentes_de_comentarios_canais_padrao_ou_filtro");
  });

  it("o mesmo agente não tem duas regras na mesma conexão; prioridade e tetos valem", () => {
    expect(
      erroDe(comoServidor(`insert into public.agentes_de_comentarios_canais (organization_id, agent_id, channel_session_id, filtro_palavras)
                             values ('${ORG_A}', '${IA_A2}', '${CANAL_A}', '{frete}')`)),
    ).toContain("23505");
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios_canais set prioridade = 0 where id = '${REGRA_A}'`)),
    ).toContain("agentes_de_comentarios_canais_prioridade_check");
    expect(
      erroDe(comoServidor(`update public.agentes_de_comentarios_canais
                             set filtro_palavras = (select array_agg('p' || g) from generate_series(1, 51) g)
                           where agent_id = '${IA_A2}' and channel_session_id = '${CANAL_A}'`)),
    ).toContain("agentes_de_comentarios_canais_tetos_check");
  });

  it("os padrões com que o agente nasce: só sugerir, público e equipe ligados, anúncios ligados", () => {
    expect(
      valor(`select concat_ws(',', autonomia, responder_publico, chamar_no_privado, criar_lead, ocultar_ofensivo,
                              passar_para_equipe, responder_respostas, preco_em_publico, tambem_em_anuncios, teto_por_hora, revision)
               from public.agentes_de_comentarios where agent_id = '${IA_A1}';`),
    ).toBe("sugerir,true,false,false,false,true,false,false,true,30,1");
  });

  it("apagar o agente leva a configuração e as regras; a decisão fica, sem o agente", () => {
    sql(`delete from public.ai_agents where id = '${IA_A1}';`);
    expect(valor(`select count(*)::text from public.agentes_de_comentarios where agent_id = '${IA_A1}';`)).toBe("0");
    expect(valor(`select count(*)::text from public.agentes_de_comentarios_canais where agent_id = '${IA_A1}';`)).toBe("0");
    expect(
      valor(`select coalesce(agent_id::text, 'nulo') || ',' || coalesce(regra_id::text, 'nulo') from public.decisoes_de_comentario where id = '${DECISAO_A}';`),
    ).toBe("nulo,nulo");
  });
});

describe("9841 — decisões", () => {
  it("toda ação do vocabulário TypeScript cabe no CHECK, e ação desconhecida não", () => {
    sql(comoServidor(`update public.decisoes_de_comentario set acoes = '{${ACOES_DO_AGENTE_DE_COMENTARIOS.join(",")}}' where id = '${DECISAO_B}'`));
    expect(valor(`select cardinality(acoes)::text from public.decisoes_de_comentario where id = '${DECISAO_B}';`)).toBe(
      String(ACOES_DO_AGENTE_DE_COMENTARIOS.length),
    );
    expect(
      erroDe(comoServidor(`update public.decisoes_de_comentario set acoes = '{apagar}' where id = '${DECISAO_B}'`)),
    ).toContain("decisoes_de_comentario_acoes_check");
  });

  it("⭐ uma decisão por comentário", () => {
    expect(
      erroDe(comoServidor(`insert into public.decisoes_de_comentario (organization_id, social_comment_id, classe)
                             values ('${ORG_B}', '${COMENTARIO_B}', 'outro')`)),
    ).toContain("decisoes_de_comentario_comentario_unique");
  });

  it("nasce aguardando, decidida pelo agente, revisão 1", () => {
    expect(
      valor(`select estado || ',' || decidida_por || ',' || revision from public.decisoes_de_comentario where id = '${DECISAO_B}';`),
    ).toBe("aguardando,agente,1");
  });
});

describe("9841 — social_comments por rede", () => {
  it("⭐ toda linha nasce instagram; o mesmo id em redes diferentes convive, na mesma rede é 23505", () => {
    expect(valor(`select rede from public.social_comments where id = '${COMENTARIO_A}';`)).toBe("instagram");
    sql(comoServidor(`insert into public.social_comments (organization_id, channel_session_id, rede, comment_id, commented_at)
                        values ('${ORG_A}', '${CANAL_A}', 'facebook', '${ID_NA_REDE}', now())`));
    expect(valor(`select count(*)::text from public.social_comments where organization_id = '${ORG_A}' and comment_id = '${ID_NA_REDE}';`)).toBe("2");
    const erro = erroDe(comoServidor(`insert into public.social_comments (organization_id, channel_session_id, rede, comment_id, commented_at)
                                        values ('${ORG_A}', '${CANAL_A}', 'facebook', '${ID_NA_REDE}', now())`));
    expect(erro).toContain("23505");
    expect(erro).toContain("social_comments_org_rede_comment_unique");
  });

  it("a chave antiga saiu; rede fora do vocabulário é recusada (TikTok fora desta entrega)", () => {
    expect(
      valor(`select count(*)::text from pg_constraint where conrelid = 'public.social_comments'::regclass and conname = 'social_comments_org_comment_unique';`),
    ).toBe("0");
    expect(
      erroDe(comoServidor(`insert into public.social_comments (organization_id, channel_session_id, rede, comment_id, commented_at)
                             values ('${ORG_A}', '${CANAL_A}', 'tiktok', 'x-9841', now())`)),
    ).toContain("social_comments_rede_check");
  });

  it("os estados novos entram: sugerido e com_a_equipe", () => {
    for (const estado of ["sugerido", "com_a_equipe", "novo"]) {
      sql(comoServidor(`update public.social_comments set estado = '${estado}' where id = '${COMENTARIO_A}'`));
      expect(valor(`select estado from public.social_comments where id = '${COMENTARIO_A}';`)).toBe(estado);
    }
  });

  it("ai_agents.channel aceita comments e continua recusando o que não é canal", () => {
    expect(valor(`select channel from public.ai_agents where id = '${IA_A2}';`)).toBe("comments");
    expect(erroDe(`update public.ai_agents set channel = 'tiktok' where id = '${IA_A2}'`)).toContain("ai_agents_channel_check");
  });

  it("a função do gatilho não é RPC: nem anon nem authenticated a executam", () => {
    expect(
      valor(`select (has_function_privilege('anon', 'public.fn_agente_de_comentarios_mesma_org()', 'execute')
                  or has_function_privilege('authenticated', 'public.fn_agente_de_comentarios_mesma_org()', 'execute'))::text;`),
    ).toBe("false");
  });
});
