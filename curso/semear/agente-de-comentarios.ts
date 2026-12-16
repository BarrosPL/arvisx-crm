/**
 * Semente da lição "Agente de comentários" (módulo Agentes do Guia de uso,
 * `content/ajuda-curso/licoes/textos/agentes.json`). Spec:
 * `docs/arvisx/specs/agente-de-comentarios.md`.
 *
 * O Instagram da clínica ligado pela conexão direta com a Meta, com os
 * comentários em "Registrando" (nada é publicado: as respostas ficam
 * simuladas), e um agente de comentários publicado, "Comentários da clínica",
 * que atende essa conexão. Na fila, três sugestões esperando aprovação; em
 * Todos, um comentário que o agente já respondeu sozinho.
 *
 * Nenhuma chamada sai: a conexão não tem token de verdade e o worker da
 * bancada fica parado.
 *
 * Por que `limpar` apaga TODO agente de comentários da organização: a primeira
 * lição cria um pela tela, com id aleatório. Sem isto, ele sobraria na lista de
 * Agentes das fotos de todos os outros módulos. A base arquiva todo canal que
 * não seja o primeiro, então a conexão do Instagram some sozinha antes da
 * captura de outro módulo; o upsert daqui a desarquiva.
 *
 * Idempotente: ids fixos; recria tudo a cada lição.
 */
import { type Contexto, ha, semErro } from "../semear-demonstracao";

const CANAL = "c0c00000-0000-4000-8000-000000000001";
const AGENTE = "c0c10000-0000-4000-8000-000000000001";
const VERSAO = "c0c20000-0000-4000-8000-000000000001";
const REGRA = "c0c30000-0000-4000-8000-000000000001";
const comentario = (n: number) => `c0c40000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const decisao = (n: number) => `c0c50000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const INSTRUCOES =
  "Você responde os comentários do Instagram da Clínica Bem Viver.\n\n" +
  "Tom de voz: acolhedor e breve, como a recepção fala. Agradeça elogios pelo nome.\n" +
  "Quem perguntar valor, convênio ou horário: responda em público que vamos chamar no direct e chame no privado.\n" +
  "Nunca fale de diagnóstico nem de tratamento em público. Reclamação vai para a equipe.";

type Sugestao = {
  n: number;
  autor: string;
  texto: string;
  minutos: number;
  classe: "duvida" | "interesse" | "elogio";
  acoes: string[];
  publico: string;
  privado?: string;
  motivo: string;
};

/** Esperando aprovação: do mais novo para o mais antigo. */
const SUGESTOES: Sugestao[] = [
  {
    n: 1,
    autor: "mariana.souza",
    texto: "Qual o valor da consulta com a nutricionista?",
    minutos: 12,
    classe: "interesse",
    acoes: ["responder_publico", "chamar_no_privado"],
    publico: "Oi, Mariana! Te chamamos no direct com os valores e os horários da Dra. Lívia 💚",
    privado:
      "Oi, Mariana! Aqui é da Clínica Bem Viver. A Dra. Lívia atende às terças e quintas, das 8h às 12h. Qual dia fica melhor para você? Assim já te passo o valor da consulta.",
    motivo: "Pergunta de valor: a resposta pública convida para o direct, como pedem as instruções.",
  },
  {
    n: 2,
    autor: "carla.mendes",
    texto: "Amei o atendimento de vocês ontem! Equipe maravilhosa 💚",
    minutos: 47,
    classe: "elogio",
    acoes: ["responder_publico"],
    publico: "Que alegria ler isso, Carla! Obrigada pelo carinho, a equipe vai amar 💚",
    motivo: "Elogio: agradecer pelo nome.",
  },
  {
    n: 3,
    autor: "rodrigo.lima",
    texto: "Vocês atendem Unimed?",
    minutos: 95,
    classe: "duvida",
    acoes: ["responder_publico", "chamar_no_privado"],
    publico: "Oi, Rodrigo! Te chamamos no direct para conferir o seu plano 😊",
    privado: "Oi, Rodrigo! Aqui é da Clínica Bem Viver. Me conta qual é o seu plano da Unimed que eu confiro para você.",
    motivo: "Pergunta de convênio: as instruções pedem para conferir no privado.",
  },
];

export async function limpar(c: Contexto) {
  const { db, org } = c;
  const agentes = (await db.from("ai_agents").select("id").eq("organization_id", org).eq("channel", "comments"))
    .data as Array<{ id: string }> | null;
  const ids = (agentes ?? []).map((a) => a.id);
  semErro(await db.from("social_comments").delete().eq("organization_id", org).eq("channel_session_id", CANAL), "limpar comentários");
  if (ids.length === 0) return;
  semErro(await db.from("decisoes_de_comentario").delete().eq("organization_id", org).in("agent_id", ids), "limpar decisões");
  semErro(await db.from("agentes_de_comentarios").delete().eq("organization_id", org).in("agent_id", ids), "limpar operação");
  semErro(await db.from("agent_inbox_items").delete().eq("organization_id", org).eq("ref_kind", "ai_agent").in("ref_id", ids), "limpar avisos");
  semErro(await db.from("ai_agents").update({ published_version_id: null }).eq("organization_id", org).in("id", ids), "despublicar");
  semErro(await db.from("ai_agent_versions").delete().eq("organization_id", org).in("agent_id", ids), "limpar versões");
  semErro(await db.from("ai_agents").delete().eq("organization_id", org).in("id", ids), "limpar agentes de comentários");
}

export async function semear(c: Contexto) {
  const { db, org, pessoa } = c;

  semErro(
    await db.from("channel_sessions").upsert(
      {
        id: CANAL,
        organization_id: org,
        provider: "meta_social",
        meta_social_account_id: "17841400000000001",
        meta_social_page_id: "100000000000001",
        meta_social_token_encrypted: "\\x00",
        webhook_path_token: "curso0agente0de0comentarios0000000000000000000000",
        webhook_secret_encrypted: "\\x00",
        display_name: "instagram · @clinicabemviver",
        status: "WORKING",
        archived_at: null,
        metadata: {
          social_platform: "instagram",
          meta_page_name: "Clínica Bem Viver",
          comentarios_modo: "registrar",
          meta_escopos_concedidos: [
            "instagram_basic",
            "instagram_manage_comments",
            "instagram_manage_messages",
            "pages_manage_metadata",
          ],
        },
      },
      { onConflict: "id" },
    ),
    "conexão do Instagram",
  );

  semErro(
    await db.from("ai_agents").insert({
      id: AGENTE,
      organization_id: org,
      name: "Comentários da clínica",
      system_prompt: INSTRUCOES,
      channel: "comments",
      is_default: false,
      is_active: true,
      created_by: pessoa.helena,
    }),
    "agente de comentários",
  );
  semErro(
    await db.from("ai_agent_versions").insert({
      id: VERSAO,
      organization_id: org,
      agent_id: AGENTE,
      version_number: 1,
      system_prompt: INSTRUCOES,
      provider: "anthropic",
      model: "claude-sonnet-4-6",
      credential_id: null,
      channel_session_id: null,
      status: "published",
      published_at: ha(3 * 24 * 60),
      created_by: pessoa.helena,
    }),
    "versão do agente de comentários",
  );
  semErro(await db.from("ai_agents").update({ published_version_id: VERSAO }).eq("id", AGENTE), "publicar agente de comentários");
  semErro(
    await db.from("agentes_de_comentarios").insert({
      agent_id: AGENTE,
      organization_id: org,
      chamar_no_privado: true,
    }),
    "operação do agente",
  );
  semErro(
    await db.from("agentes_de_comentarios_canais").insert({
      id: REGRA,
      organization_id: org,
      agent_id: AGENTE,
      channel_session_id: CANAL,
      padrao: true,
    }),
    "regra da conexão",
  );

  for (const s of SUGESTOES) {
    semErro(
      await db.from("social_comments").insert({
        id: comentario(s.n),
        organization_id: org,
        channel_session_id: CANAL,
        rede: "instagram",
        comment_id: `1790000000000000${s.n}`,
        media_id: "17900000000000100",
        media_product_type: "FEED",
        author_id: `1780000000000000${s.n}`,
        author_username: s.autor,
        text: s.texto,
        commented_at: ha(s.minutos),
        estado: "sugerido",
      }),
      `comentário ${s.n}`,
    );
    semErro(
      await db.from("decisoes_de_comentario").insert({
        id: decisao(s.n),
        organization_id: org,
        social_comment_id: comentario(s.n),
        agent_id: AGENTE,
        agent_version_id: VERSAO,
        regra_id: REGRA,
        classe: s.classe,
        acoes: s.acoes,
        texto_publico: s.publico,
        texto_privado: s.privado ?? null,
        motivo: s.motivo,
        estado: "aguardando",
        decidida_por: "agente",
        created_at: ha(s.minutos - 1),
      }),
      `sugestão ${s.n}`,
    );
  }

  // Em Todos: um que o agente já respondeu (simulado, porque a conexão está em Registrando).
  semErro(
    await db.from("social_comments").insert({
      id: comentario(9),
      organization_id: org,
      channel_session_id: CANAL,
      rede: "instagram",
      comment_id: "17900000000000009",
      media_id: "17900000000000100",
      media_product_type: "FEED",
      author_id: "17800000000000009",
      author_username: "juliana.prado",
      text: "Vocês abrem no sábado?",
      commented_at: ha(180),
      estado: "respondido",
      public_reply: {
        id: null,
        texto: "Oi, Juliana! Abrimos sim, aos sábados das 8h às 12h 😊",
        quando: ha(178),
        quem: { tipo: "ai_agent", id: AGENTE },
        simulada: true,
        situacao: "concluida",
      },
    }),
    "comentário respondido pelo agente",
  );
}
