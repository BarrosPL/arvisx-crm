/**
 * O BANCO DAS FOTOS — dado COMPLETO para a câmera do visual, só no CI.
 *
 * Quem chama é `.github/workflows/fotos-visual.yml`, num Supabase LOCAL recém
 * criado, depois dos seeds do e2e (`seed-e2e-credentials`, `seed-e2e-escalacao`,
 * `seed-e2e-followup-agent`). Não é migration, não roda em produção e não entra
 * no e2e obrigatório: existe para que cada tela fotografada tenha itens (lista
 * vazia não prova layout) e para que os "detalhe" de `falhas.json` sumam.
 *
 * O dado é NEUTRO e multi-nicho (uma empresa de serviços/comércio qualquer):
 * nada de nome ou valor do protótipo — a regra da rodada é comparar o LAYOUT.
 *
 * Banco fresco a cada run: o script não tenta ser idempotente. Cada bloco roda
 * isolado; o que falha vira uma linha em `fotos-passada-2/preparo-falhas.json`
 * (a spec junta em `falhas.json`) e o resto segue — a câmera nunca para por
 * causa do preparo.
 *
 * Uso: pnpm exec tsx --env-file=.env.local scripts/seed-fotos.ts
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

import { createClient } from "@supabase/supabase-js";
import pg from "pg";

import { configuracaoPadrao } from "../lib/cadencias/exemplos";
import { anunciarDestino, credenciaisSupabaseDeTeste } from "./lib/env-de-teste";

/** O atendente de voz das fotos (id fixo: a rota do editor de voz é fixa). */
const AGENTE_DE_VOZ_DAS_FOTOS = "00000000-0000-4000-8000-0000000f0e0e";

const cred = credenciaisSupabaseDeTeste();
anunciarDestino("seed-fotos", cred);
const admin = createClient(cred.url, cred.serviceRole, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const pool = new pg.Pool({ connectionString: cred.dbUrl });

const SAIDA = "fotos-passada-2";
const CREDS = path.join(process.cwd(), ".e2e-creds.json");
const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

type Creds = {
  org_id: string;
  users: Record<string, { id: string }>;
  passagem?: { conversation_id: string; contact_id: string };
  escalacao?: { conversation_id: string; contact_id: string };
  followup_agent_fixtures?: { credential_id: string; channel_session_id: string };
  [k: string]: unknown;
};

const falhas: Array<{ rota: string; largura: number; erro: string }> = [];

async function passo<T>(nome: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    const r = await fn();
    console.info(`[seed-fotos] ok: ${nome}`);
    return r;
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    console.warn(`[seed-fotos] FALHOU: ${nome}: ${msg}`);
    falhas.push({ rota: `preparo: ${nome}`, largura: 0, erro: msg.slice(0, 300) });
    return null;
  }
}

async function q<T extends pg.QueryResultRow = { id: string }>(
  sql: string,
  params: unknown[] = [],
) {
  return (await pool.query<T>(sql, params)).rows;
}

const iso = (msAtras: number) => new Date(Date.now() - msAtras).toISOString();
const daqui = (ms: number) => new Date(Date.now() + ms).toISOString();

// ── mídia de exemplo (gerada aqui; nada baixado) ─────────────────────────────

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

/** PNG 480×320 com um degradê neutro (cinza → verde-acinzentado). */
function pngDeExemplo(): Buffer {
  const w = 480;
  const h = 320;
  const linhas: Buffer[] = [];
  for (let y = 0; y < h; y++) {
    const linha = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x++) {
      const t = (x + y) / (w + h);
      linha[1 + x * 3] = Math.round(200 - 90 * t);
      linha[2 + x * 3] = Math.round(210 - 60 * t);
      linha[3 + x * 3] = Math.round(205 - 80 * t);
    }
    linhas.push(linha);
  }
  const bloco = (tipo: string, dados: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(dados.length);
    const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(corpo));
    return Buffer.concat([len, corpo, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", deflateSync(Buffer.concat(linhas))),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

/** WAV mono 8 kHz de 4 s com um tom baixo (o player precisa de duração). */
function wavDeExemplo(): Buffer {
  const taxa = 8000;
  const n = taxa * 4;
  const dados = Buffer.alloc(n);
  for (let i = 0; i < n; i++)
    dados[i] = 128 + Math.round(20 * Math.sin((2 * Math.PI * 220 * i) / taxa));
  const cab = Buffer.alloc(44);
  cab.write("RIFF", 0);
  cab.writeUInt32LE(36 + n, 4);
  cab.write("WAVE", 8);
  cab.write("fmt ", 12);
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20);
  cab.writeUInt16LE(1, 22);
  cab.writeUInt32LE(taxa, 24);
  cab.writeUInt32LE(taxa, 28);
  cab.writeUInt16LE(1, 32);
  cab.writeUInt16LE(8, 34);
  cab.write("data", 36);
  cab.writeUInt32LE(n, 40);
  return Buffer.concat([cab, dados]);
}

async function subir(caminho: string, dados: Buffer, mime: string): Promise<void> {
  const { error } = await admin.storage
    .from("whatsapp-media")
    .upload(caminho, dados, { contentType: mime, upsert: true });
  if (error) throw new Error(`storage ${caminho}: ${error.message}`);
}

// ── o dado ───────────────────────────────────────────────────────────────────

const ETIQUETAS_CONTATO = [
  "Cliente recorrente",
  "Orçamento",
  "Indicação",
  "Pós-venda",
  "Prioridade",
  "Atacado",
];
const ETIQUETAS_CONVERSA = ["Retorno", "Urgente", "Troca", "Entrega", "Primeira compra"];
const CORES = [
  "#2f855a",
  "#2b6cb0",
  "#b7791f",
  "#9b2c2c",
  "#6b46c1",
  "#2c7a7b",
  "#c05621",
  "#4a5568",
  "#276749",
  "#975a16",
  "#553c9a",
];

const NOMES_DA_EQUIPE: Record<string, string> = {
  admin: "Regina Macedo",
  manager: "Silvana Paiva",
  agent: "Edgar Teles",
  viewer: "Lauro Aragão",
  dono: "Armando Lustosa",
};

/** Contatos neutros. O 1º vira o contato da conversa principal (a da passagem). */
const CONTATOS = [
  { nome: "Renata Valadares", email: "renata.valadares@exemplo.com.br", tel: "+5511987650101" },
  { nome: "Caio Brandão", email: "caio.brandao@exemplo.com.br", tel: "+5521987650102" },
  { nome: "Iolanda Siqueira", email: "iolanda.siqueira@exemplo.com.br", tel: "+5531987650103" },
  { nome: "Heitor Toledo", email: "heitor.toledo@exemplo.com.br", tel: "+5541987650104" },
  { nome: "Noemi Falcão", email: "noemi.falcao@exemplo.com.br", tel: "+5551987650105" },
  { nome: "Eliseu Arruda", email: "eliseu.arruda@exemplo.com.br", tel: "+5561987650106" },
  { nome: "Rosana Bittencourt", email: "rosana.bittencourt@exemplo.com.br", tel: "+5571987650107" },
  { nome: "Sérgio Coimbra", email: "sergio.coimbra@exemplo.com.br", tel: "+5581987650108" },
];

const ETAPAS = [
  { slug: "novo-contato", nome: "Novo contato", horas: 24, cor: "#4a5568" },
  { slug: "qualificacao", nome: "Qualificação", horas: 48, cor: "#2b6cb0" },
  { slug: "proposta", nome: "Proposta", horas: 72, cor: "#b7791f" },
  { slug: "negociacao", nome: "Negociação", horas: 96, cor: "#6b46c1" },
  { slug: "fechamento", nome: "Fechamento", horas: 120, cor: "#2f855a" },
];

/** [contato, etapa, título, valor em reais, dias na etapa, dono] */
const NEGOCIOS: Array<[number, number, string, number, number, string | null]> = [
  [0, 2, "Pedido de reposição trimestral", 18_400, 3, "manager"],
  [1, 0, "Contrato de manutenção anual", 9_600, 1, "agent"],
  [2, 1, "Projeto de instalação", 32_500, 5, "manager"],
  [3, 3, "Renovação com ampliação", 14_200, 8, "admin"],
  [4, 4, "Compra de equipamentos", 27_800, 2, "agent"],
  [5, 0, "Orçamento para evento", 4_350, 0, null],
  [6, 1, "Plano mensal de serviços", 2_900, 4, "manager"],
  [7, 2, "Pedido para filial", 11_750, 6, "agent"],
  [1, 3, "Treinamento da equipe", 6_400, 12, "admin"],
  [3, 0, "Consultoria inicial", 3_200, 1, null],
  [6, 4, "Fornecimento semestral", 21_000, 1, "manager"],
  [2, 2, "Revisão de contrato", 7_800, 9, "agent"],
];

async function main(): Promise<void> {
  const creds = JSON.parse(fs.readFileSync(CREDS, "utf8")) as Creds;
  const org = creds.org_id;
  const u = (chave: string) => creds.users[chave]?.id ?? null;
  const dono = u("dono") ?? u("admin");

  // A sessão de canal da conversa principal (é a que as conversas novas usam).
  const sessao =
    (
      await q(
        `select channel_session_id as id from conversations where organization_id = $1 and id = $2`,
        [org, creds.passagem?.conversation_id ?? null],
      )
    )[0]?.id ??
    (await q(`select id from channel_sessions where organization_id = $1 limit 1`, [org]))[0]?.id;
  if (!sessao) throw new Error("sem channel_session na organização: os seeds do e2e rodaram?");

  await passo("nomes da equipe", async () => {
    for (const [chave, nome] of Object.entries(NOMES_DA_EQUIPE)) {
      const id = u(chave);
      if (!id) continue;
      const { error } = await admin.auth.admin.updateUserById(id, {
        user_metadata: { full_name: nome },
      });
      if (error) throw error;
    }
  });

  // O sistema INTEIRO ligado: as fotos precisam de toda tela, não só das do
  // plano de fábrica. Módulos de tabela pela função real de instalação (a mesma
  // de /admin/modulos, com o dono do servidor como ator); módulos por chave na
  // `platform_config`; e as capacidades que a empresa liga em `settings`.
  // Fora de propósito: `agencias` (da instalação; muda o que a organização
  // enxerga) e `campanha_por_email` (ainda não ligável). A `cobranca` entrou em
  // 22/12/2026 (decisão da rodada de fidelidade): sem ela /admin/cobranca dá 404
  // e a tela não tem foto. Organização sem assinatura segue sem limite
  // (`fn_limite_do_plano` devolve null), então as outras telas não mudam.
  await passo("módulos de tabela instalados", async () => {
    const tabela = [
      "honorarios",
      "financeiro",
      "lista_de_espera",
      "cadencias",
      "ouvidoria",
      "amigo",
      "catalogo_servicos",
      "hotelaria",
      "studio",
    ];
    const faltaram: string[] = [];
    for (const modulo of tabela) {
      try {
        await q(`select public.fn_modulo_instalar($1, gen_random_uuid(), $2)`, [dono, modulo]);
      } catch (erro) {
        faltaram.push(`${modulo}: ${erro instanceof Error ? erro.message : String(erro)}`);
      }
    }
    if (faltaram.length) throw new Error(faltaram.join(" | "));
  });

  await passo("módulos por chave ligados", async () => {
    const chaves = [
      "MODULO_BANCO_EXTERNO",
      "MODULO_FLUXOS_DE_ATENDIMENTO",
      "MODULO_PROPOSTAS",
      "MODULO_CRM_B2B",
      "MODULO_LOGIN_CODEX",
      "MODULO_SETORES",
      "MODULO_AVISOS",
      "MODULO_CONFERIR_WHATSAPP",
      "MODULO_MCP_POR_AGENTE",
      "MODULO_COLD_CALL",
      "MODULO_ASSISTENTE_ESCRITAS",
      "MODULO_STATUS_WHATSAPP",
      "MODULO_PAINEL_DE_ATENDIMENTO",
      "MODULO_RESERVAS_DE_LUGAR",
      "MODULO_LINK_DE_PAGAMENTO",
      "MODULO_CANAL_BOT",
      "MODULO_CANAL_WEBCHAT",
      "MODULO_REVISAO_POR_KM",
      "MODULO_MENU_DE_ATENDIMENTO",
      "MODULO_CATALOGO_POR_FEED",
      "MODULO_COBRANCA",
    ];
    // As chaves vêm de CHAVE_DO_MODULO (lib/instalacao/modulos.ts); a que não
    // existir lá só fica sem efeito.
    for (const chave of chaves) {
      await q(
        `insert into platform_config (chave, valor, eh_segredo, semeado_do_env) values ($1, 'ligado', false, false)
         on conflict (chave) do update set valor = 'ligado'`,
        [chave],
      );
    }
    await q(`delete from organization_modules where organization_id = $1`, [org]);
  });

  // O provedor de cobrança da instalação (só o nome, sem chave nenhuma): a
  // contratação mostra o CPF/CNPJ e "Retomar pagamento" como no protótipo, e o
  // GET da tela só lê — nada é enviado ao provedor.
  await passo("provedor de cobrança da instalação", async () => {
    await q(
      `insert into platform_config (chave, valor, eh_segredo, semeado_do_env) values ('COBRANCA_PROVEDOR', 'asaas', false, false)
       on conflict (chave) do update set valor = 'asaas'`,
      [],
    );
  });

  await passo("capacidades da empresa ligadas", async () => {
    const ligar = {
      proposals: { enabled: true },
      cadencias: { enabled: true },
      assistente_do_crm: { enabled: true },
      catalogo: { apresentacao: true, capacidade: true },
    };
    for (const [chave, valor] of Object.entries(ligar)) {
      await q(
        `update organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), $2::text[],
                coalesce(settings -> $3, '{}'::jsonb) || $4::jsonb) where id = $1`,
        [org, [chave], chave, JSON.stringify(valor)],
      );
    }
  });

  // O nome da organização aparece no seletor do menu ("E2E Test Org").
  await passo("nome da organização", async () => {
    await q(`update organizations set display_name = 'Solar Comércio e Serviços' where id = $1`, [
      org,
    ]);
  });

  // O nome técnico das sessões do e2e ("e2e-escalacao-…") aparece no chip do
  // canal em várias telas: cada número ganha um nome de gente.
  await passo("nomes dos números de WhatsApp", async () => {
    const sessoes = await q(
      `select id from channel_sessions where organization_id = $1 order by created_at`,
      [org],
    );
    const nomes = ["Comercial", "Atendimento", "Pós-venda", "Financeiro"];
    for (const [i, s] of sessoes.entries()) {
      await q(`update channel_sessions set display_name = $2 where id = $1`, [
        s.id,
        nomes[i % nomes.length],
      ]);
    }
  });

  await passo("vocabulário de etiquetas", async () => {
    const vocab = [...ETIQUETAS_CONTATO, ...ETIQUETAS_CONVERSA].map((tag, i) => ({
      tag,
      cor: CORES[i % CORES.length],
    }));
    await q(
      `update organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{tags}', $2::jsonb) where id = $1`,
      [org, JSON.stringify(vocab)],
    );
  });

  // ── contatos ──
  const contatos: string[] = [];
  await passo("contatos", async () => {
    for (const [i, c] of CONTATOS.entries()) {
      const tags = ETIQUETAS_CONTATO.slice(0, i === 0 ? 6 : (i % 3) + 1);
      if (i === 0 && creds.passagem?.contact_id) {
        await q(
          `update contacts set name = $3, display_name = $3, email = $4, tags = $5, last_activity_at = now() where organization_id = $1 and id = $2`,
          [org, creds.passagem.contact_id, c.nome, c.email, tags],
        );
        contatos.push(creds.passagem.contact_id);
        continue;
      }
      const [linha] = await q(
        `insert into contacts (organization_id, name, display_name, email, phone_number, tags, source, created_by_user_id, created_at, last_activity_at)
         values ($1, $2, $2, $3, $4, $5, 'manual', $6, $7, $8) returning id`,
        [org, c.nome, c.email, c.tel, tags, dono, iso((20 + i * 3) * DIA), iso(i * 5 * HORA)],
      );
      contatos.push(linha!.id);
    }
  });

  // Cidade e bairro do endereço (migration 9041): o subtítulo "Cidade — Bairro"
  // sob o nome no painel da conversa. Um contato sem bairro mostra só a cidade.
  await passo("endereço dos contatos", async () => {
    const enderecos: Array<[string, string | null]> = [
      ["Belo Horizonte", "Savassi"],
      ["Contagem", null],
      ["Belo Horizonte", "Funcionários"],
    ];
    for (const [i, [cidade, bairro]] of enderecos.entries()) {
      if (!contatos[i]) continue;
      await q(`update contacts set city = $3, district = $4 where organization_id = $1 and id = $2`, [
        org,
        contatos[i],
        cidade,
        bairro,
      ]);
    }
  });

  // Contatos que os seeds do e2e criaram com nome técnico ("Escalação E2E"…)
  // também aparecem nas listas: ganham nome de gente.
  await passo("nomes dos contatos do e2e", async () => {
    const restos = await q(
      `select id from contacts where organization_id = $1 and (display_name ilike '%e2e%' or name ilike '%e2e%') order by created_at`,
      [org],
    );
    const nomes = [
      "Saulo Rangel",
      "Dalva Toledo",
      "Moacir Arruda",
      "Ivone Bittencourt",
      "Nestor Siqueira",
      "Glória Valadares",
    ];
    for (const [i, c] of restos.entries()) {
      const nome = nomes[i % nomes.length]!;
      await q(`update contacts set name = $2, display_name = $2 where id = $1`, [
        c.id,
        i < nomes.length ? nome : `${nome} ${i}`,
      ]);
    }
  });

  // ── conversas ──
  const conversaPrincipal = creds.passagem?.conversation_id ?? null;
  const conversas: string[] = [];
  await passo("conversas", async () => {
    const donos = ["manager", "agent", null, "admin", "agent", null, "manager", "admin"];
    for (const [i, contato] of contatos.entries()) {
      const tagsConversa =
        i === 0 ? ETIQUETAS_CONVERSA.slice(0, 3) : ETIQUETAS_CONVERSA.slice(i % 4, (i % 4) + 1);
      const responsavel = donos[i] ? u(donos[i]!) : null;
      if (i === 0 && conversaPrincipal) {
        await q(`update conversations set tags = $2 where id = $1`, [
          conversaPrincipal,
          tagsConversa,
        ]);
        conversas.push(conversaPrincipal);
        continue;
      }
      const [linha] = await q(
        `insert into conversations (organization_id, contact_id, channel_session_id, status, assigned_to_user_id, assigned_at, assignee_kind, tags, unread_count_for_assignee, created_at)
         values ($1, $2, $3, $4, $5, case when $5::uuid is null then null else now() end, $6, $7, $8, $9) returning id`,
        [
          org,
          contato,
          sessao,
          responsavel ? "open" : i % 2 ? "ai_handling" : "pending",
          responsavel,
          responsavel ? "user" : i % 2 ? "ai" : null,
          tagsConversa,
          i % 3 === 0 ? 0 : i,
          iso((10 + i) * DIA),
        ],
      );
      conversas.push(linha!.id);
    }
  });

  /** Uma troca de mensagens. `quem`: c = cliente, e = equipe, i = IA. */
  async function trocar(
    conversa: string,
    contato: string,
    falas: Array<
      [quem: "c" | "e" | "i", texto: string, minutosAtras: number, tipo?: "image" | "audio"]
    >,
  ): Promise<void> {
    for (const [n, [quem, texto, minutos, tipo]] of falas.entries()) {
      let caminho: string | null = null;
      let mime: string | null = null;
      let tamanho: number | null = null;
      if (tipo) {
        const dados = tipo === "image" ? pngDeExemplo() : wavDeExemplo();
        mime = tipo === "image" ? "image/png" : "audio/wav";
        caminho = `${org}/${conversa}/fotos-${n}.${tipo === "image" ? "png" : "wav"}`;
        tamanho = dados.length;
        await subir(caminho, dados, mime);
      }
      await q(
        `insert into messages (organization_id, conversation_id, channel_session_id, contact_id, external_id, type, direction, status,
                               body, media_mime, media_size_bytes, media_storage_path, sent_via, sent_by_user_id, sent_at, delivered_at, read_at, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15, $16, $15)`,
        [
          org,
          conversa,
          sessao,
          contato,
          `fotos-${conversa.slice(0, 8)}-${n}`,
          tipo ?? "text",
          quem === "c" ? "inbound" : "outbound",
          quem === "c" ? "received" : "read",
          texto || null,
          mime,
          tamanho,
          caminho,
          quem === "c" ? "crm" : quem === "i" ? "ai" : "user",
          quem === "e" ? u("manager") : null,
          iso(minutos * MIN),
          quem === "c" ? null : iso(minutos * MIN - 30_000),
        ],
      );
    }
    const ultima = falas[falas.length - 1]!;
    const ultimaDoCliente = [...falas].reverse().find((f) => f[0] === "c");
    await q(
      `update conversations set last_message_at = $2, last_message_preview = $3, last_inbound_at = coalesce($4, last_inbound_at),
              last_outbound_at = now() - interval '1 minute' where id = $1`,
      [
        conversa,
        iso(ultima[2] * MIN),
        ultima[1] || (ultima[3] === "image" ? "Imagem" : "Áudio"),
        ultimaDoCliente ? iso(ultimaDoCliente[2] * MIN) : null,
      ],
    );
  }

  await passo("mensagens da conversa principal (com imagem e áudio)", async () => {
    if (!conversas[0]) throw new Error("sem conversa principal");
    await trocar(conversas[0], contatos[0]!, [
      [
        "c",
        "Bom dia! Vocês ainda têm o pedido de reposição no mesmo valor do trimestre passado?",
        190,
      ],
      [
        "i",
        "Bom dia, Renata! Tenho sim. Quer que eu monte o pedido com as mesmas quantidades?",
        188,
      ],
      ["c", "Quero, mas preciso aumentar dois itens. Vou mandar a foto da lista.", 185],
      ["c", "", 184, "image"],
      [
        "i",
        "Recebi a lista. Os dois itens novos têm prazo de entrega de 5 dias úteis. Posso seguir?",
        182,
      ],
      ["c", "", 120, "audio"],
      ["c", "Resumindo o áudio: preciso de desconto para fechar ainda hoje.", 118],
      [
        "i",
        "Entendi. Desconto acima da tabela precisa da equipe comercial. Vou passar para uma pessoa agora.",
        116,
      ],
      ["e", "Oi, Renata! Aqui é a Silvana, do comercial. Já estou com o seu pedido aberto.", 60],
      ["c", "Ótimo, Silvana. Consegue 8% no total?", 45],
      [
        "e",
        "Consigo 6% à vista ou 4% em duas vezes. Te mando a proposta atualizada em seguida.",
        40,
      ],
      ["c", "Pode mandar. Se fechar em 6% à vista eu aprovo hoje.", 12],
    ]);
  });

  // A passagem acontece NO MEIO da conversa (depois da IA pedir ajuda, antes
  // de a equipe responder), e a equipe assume a conversa.
  await passo("passagem no meio da conversa e responsável", async () => {
    if (!conversas[0]) throw new Error("sem conversa principal");
    await q(
      `update passagens_de_atendimento set criado_em = now() - interval '110 minutes' where organization_id = $1 and conversation_id = $2`,
      [org, conversas[0]],
    );
    await q(
      `update conversations set last_handoff_at = now() - interval '110 minutes', assigned_to_user_id = $2, assignee_kind = 'user',
              assigned_at = now() - interval '62 minutes', status = 'claimed' where id = $1`,
      [conversas[0], u("manager")],
    );
  });

  await passo("mensagens das outras conversas", async () => {
    const roteiros: Array<Array<[quem: "c" | "e" | "i", texto: string, minutosAtras: number]>> = [
      [
        ["c", "Olá, queria saber o valor do contrato de manutenção.", 400],
        ["i", "Olá, Caio! O plano anual sai por R$ 800 ao mês. Quer receber a proposta?", 398],
        ["c", "Quero sim, pode mandar por e-mail.", 30],
      ],
      [
        ["c", "Vocês fazem instalação aos sábados?", 900],
        ["e", "Fazemos, Iolanda. Qual endereço e horário prefere?", 880],
        ["c", "Rua das Acácias, 120. De manhã, se possível.", 70],
      ],
      [
        ["c", "Preciso renovar o contrato e incluir mais duas unidades.", 1500],
        ["e", "Perfeito, Heitor. Vou ajustar a renovação e te retorno hoje.", 1450],
      ],
      [
        ["c", "Os equipamentos chegaram certinho, obrigada!", 2000],
        ["i", "Que bom, Noemi! Qualquer dúvida sobre o uso, é só chamar.", 1998],
      ],
      [["c", "Boa tarde, gostaria de um orçamento para um evento de 200 pessoas.", 15]],
      [
        ["c", "Consigo mudar o dia da cobrança do plano mensal?", 3000],
        ["e", "Consegue sim, Rosana. Para qual dia?", 2950],
        ["c", "Dia 10, por favor.", 2900],
      ],
      [
        ["c", "O pedido da filial pode sair junto com o da matriz?", 5000],
        ["i", "Pode, Sérgio. Vou juntar os dois e te confirmo o frete.", 4990],
      ],
    ];
    for (const [i, falas] of roteiros.entries()) {
      if (conversas[i + 1]) await trocar(conversas[i + 1]!, contatos[i + 1]!, falas);
    }
  });

  await passo("notas internas", async () => {
    if (!conversas[0]) throw new Error("sem conversa principal");
    await q(
      `insert into conversation_notes (organization_id, conversation_id, body, created_by_user_id, created_by_name, created_at)
       values ($1, $2, $3, $4, $5, now() - interval '35 minutes'), ($1, $2, $6, $7, $8, now() - interval '5 minutes')`,
      [
        org,
        conversas[0],
        "Cliente compra todo trimestre. Liberado até 6% à vista pela gerência.",
        u("manager"),
        NOMES_DA_EQUIPE.manager,
        "Confirmar o prazo dos dois itens novos com o estoque antes de enviar a proposta.",
        u("admin"),
        NOMES_DA_EQUIPE.admin,
      ],
    );
  });

  await passo("respostas rápidas", async () => {
    const [grupo] = await q(
      `insert into message_template_groups (organization_id, name, ordem) values ($1, 'Atendimento', 1) returning id`,
      [org],
    );
    const [grupo2] = await q(
      `insert into message_template_groups (organization_id, name, ordem) values ($1, 'Comercial', 2) returning id`,
      [org],
    );
    const respostas: Array<[string, string, string, string]> = [
      ["Saudação", "Olá! Obrigado pelo contato. Como posso ajudar hoje?", "/ola", grupo!.id],
      [
        "Horário de atendimento",
        "Nosso atendimento funciona de segunda a sexta, das 8h às 18h, e aos sábados até 12h.",
        "/horario",
        grupo!.id,
      ],
      [
        "Pedido de dados",
        "Para seguir, me envie por favor o nome completo, o e-mail e o endereço de entrega.",
        "/dados",
        grupo!.id,
      ],
      [
        "Proposta enviada",
        "Acabei de enviar a proposta. Qualquer dúvida, estou à disposição.",
        "/proposta",
        grupo2!.id,
      ],
      [
        "Formas de pagamento",
        "Aceitamos Pix, boleto e cartão em até 3 vezes sem juros.",
        "/pagamento",
        grupo2!.id,
      ],
      [
        "Encerramento",
        "Fico feliz em ajudar! Se precisar de algo mais, é só chamar.",
        "/tchau",
        grupo!.id,
      ],
    ];
    for (const [i, [titulo, corpo, atalho, grupoId]] of respostas.entries()) {
      await q(
        `insert into message_templates (organization_id, title, body, shortcut, created_by_user_id, ordem, grupo_id) values ($1, $2, $3, $4, $5, $6, $7)`,
        [org, titulo, corpo, atalho, dono, i, grupoId],
      );
    }
  });

  // ── funil ──
  let funil: string | null = null;
  const etapas: string[] = [];
  await passo("funil com 5 etapas", async () => {
    await q(`update crm_pipelines set is_default = false where organization_id = $1`, [org]);
    const [p] = await q(
      `insert into crm_pipelines (organization_id, name, slug, is_default, position) values ($1, 'Funil comercial', 'fotos-vendas', true, 0) returning id`,
      [org],
    );
    funil = p!.id;
    for (const [i, e] of ETAPAS.entries()) {
      const [s] = await q(
        `insert into crm_stages (organization_id, pipeline_id, name, slug, position, color, expected_duration_hours) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [org, funil, e.nome, e.slug, (i + 1) * 1000, e.cor, e.horas],
      );
      etapas.push(s!.id);
    }
  });

  const negocios: string[] = [];
  await passo("negócios", async () => {
    if (!funil) throw new Error("sem funil");
    // O negócio do contato principal que o seed da escalação já criou passa para o funil novo.
    for (const [i, [c, e, titulo, reais, dias, quem]] of NEGOCIOS.entries()) {
      const tags = i % 3 === 0 ? [ETIQUETAS_CONTATO[i % 6]!] : [];
      const [l] = await q(
        `insert into crm_leads (organization_id, pipeline_id, stage_id, contact_id, title, status, value_cents, currency, owner_user_id, assigned_at,
                                position_in_stage, tags, created_at, last_activity_at, stage_changed_at, expected_close_date, created_by_user_id)
         values ($1, $2, $3, $4, $5, 'open', $6, 'BRL', $7, case when $7::uuid is null then null else now() end,
                 $8, $9, $10, $11, $12, $13, $14) returning id`,
        [
          org,
          funil,
          etapas[e],
          contatos[c] ?? null,
          titulo,
          reais * 100,
          quem ? u(quem) : null,
          1000 + i * 10,
          tags,
          iso((dias + 10) * DIA),
          iso((i % 4) * HORA),
          iso(dias * DIA + HORA),
          // Fechamento previsto: três negócios por dia, nos próximos dias (+1, +3, +5, +7):
          // a página "Funil — calendário" mostra leads no mês corrente e o "+1 mais".
          daqui((1 + Math.floor(i / 3) * 2) * DIA).slice(0, 10),
          dono,
        ],
      );
      negocios.push(l!.id);
    }
  });

  await passo("atividades dos negócios", async () => {
    for (const [i, lead] of negocios.slice(0, 6).entries()) {
      await q(
        `insert into crm_lead_activities (organization_id, lead_id, source_module, type, payload, performed_at, created_at, performed_by_user_id, actor_kind)
         values ($1, $2, 'crm', 'note', $3, $4, $4, $5, 'user')`,
        [
          org,
          lead,
          JSON.stringify({ body: "Cliente pediu retorno com a condição de pagamento." }),
          iso((i + 1) * 3 * HORA),
          u("manager"),
        ],
      );
    }
  });

  await passo("tarefas", async () => {
    const tarefas: Array<[string, number, string, string, number | null]> = [
      ["Enviar proposta atualizada", -2 * HORA, "high", "pending", 0],
      ["Ligar para confirmar a entrega", 3 * HORA, "medium", "pending", 4],
      ["Conferir estoque dos itens novos", 26 * HORA, "urgent", "in_progress", 0],
      ["Agendar visita técnica", 3 * DIA, "medium", "pending", 2],
      ["Revisar contrato de renovação", -DIA, "high", "pending", 3],
      ["Mandar pesquisa de satisfação", 5 * DIA, "low", "pending", 4],
      ["Cobrar retorno do orçamento", -3 * DIA, "medium", "done", 5],
    ];
    const quem = ["manager", "agent", "admin", "agent", "manager", "dono", "agent"];
    for (const [i, [titulo, prazo, prioridade, status, n]] of tarefas.entries()) {
      await q(
        `insert into crm_tasks (organization_id, title, due_date, priority, status, lead_id, contact_id, assigned_to, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          org,
          titulo,
          daqui(prazo),
          prioridade,
          status,
          n === null ? null : (negocios[n] ?? null),
          n === null ? null : (contatos[NEGOCIOS[n]![0]] ?? null),
          u(quem[i]!),
          dono,
        ],
      );
    }
  });

  await passo("agenda", async () => {
    // 9h de hoje no fuso da organização (America/Sao_Paulo, UTC−3), seja qual
    // for o fuso do runner (UTC no CI).
    const agoraEmSp = new Date(Date.now() - 3 * HORA);
    const base = Date.UTC(
      agoraEmSp.getUTCFullYear(),
      agoraEmSp.getUTCMonth(),
      agoraEmSp.getUTCDate(),
      12,
    );
    const compromissos: Array<[string, number, number, number, string]> = [
      ["Reunião de alinhamento", 0, 9, 1, "video_link"],
      ["Visita técnica", 0, 14, 2, "in_person"],
      ["Apresentação da proposta", 1, 10, 0, "video_link"],
      ["Retorno por telefone", 1, 16, 3, "phone"],
      ["Instalação", 2, 8, 2, "in_person"],
      ["Treinamento da equipe", 3, 13, 1, "video_link"],
      ["Revisão do contrato", 4, 11, 3, "whatsapp"],
    ];
    for (const [i, [titulo, dia, hora, c, local]] of compromissos.entries()) {
      const inicio = base + dia * DIA + (hora - 9) * HORA;
      await q(
        `insert into calendar_appointments (organization_id, title, starts_at, ends_at, status, owner_user_id, contact_id, location_kind, created_by_user_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          org,
          titulo,
          new Date(inicio).toISOString(),
          new Date(inicio + HORA).toISOString(),
          i % 3 === 2 ? "pending" : "confirmed",
          u(i % 2 ? "agent" : "manager"),
          contatos[c] ?? null,
          local,
          dono,
        ],
      );
    }
  });

  await passo("agenda: tipos de agendamento publicados", async () => {
    await q(
      `insert into calendar_event_types (organization_id, name, slug, category, duration_minutes, location_kind, is_active, default_owner_user_id)
       values ($1, 'Reunião de apresentação', 'reuniao-de-apresentacao', 'reuniao', 60, 'video_link', true, $2),
              ($1, 'Visita técnica', 'visita-tecnica', 'visita', 90, 'in_person', true, $2)`,
      [org, dono],
    );
  });

  await passo("agenda: responsáveis e disponibilidade", async () => {
    // Dois ou mais responsáveis por compromisso: o dono do compromisso e mais um.
    const compromissos = await q<{ id: string; owner_user_id: string | null }>(
      `select id, owner_user_id from calendar_appointments where organization_id = $1`,
      [org],
    );
    const outros = ["dono", "admin", "agent", "manager"].map(u).filter(Boolean) as string[];
    for (const [i, c] of compromissos.entries()) {
      const pessoas = new Set([
        c.owner_user_id,
        outros[i % outros.length],
        i % 2 ? outros[(i + 1) % outros.length] : null,
      ]);
      for (const pessoa of pessoas) {
        if (!pessoa) continue;
        await q(
          `insert into calendar_appointment_responsibles (organization_id, appointment_id, user_id) values ($1, $2, $3) on conflict do nothing`,
          [org, c.id, pessoa],
        );
      }
    }
    // Disponibilidade de toda a equipe: seg a sex 8h–18h, sábado 8h–12h.
    const janelas = [1, 2, 3, 4, 5].map((dow) => ({ dow, start: "08:00", end: "18:00" }));
    janelas.push({ dow: 6, start: "08:00", end: "12:00" });
    const agenda = JSON.stringify({ timezone: "America/Sao_Paulo", windows: janelas });
    for (const chave of ["dono", "admin", "manager", "agent"]) {
      const id = u(chave);
      if (!id) continue;
      await q(
        `insert into attendant_availability (organization_id, user_id, is_available, capacity, schedule, last_heartbeat_at)
         values ($1, $2, true, 5, $3::jsonb, now())
         on conflict (organization_id, user_id) do update set schedule = excluded.schedule, is_available = true`,
        [org, id, agenda],
      );
    }
  });

  await passo("plano de tarefas", async () => {
    const planos = [
      {
        id: "pos-venda",
        nome: "Pós-venda",
        descricao: "Acompanhamento depois do fechamento.",
        passos: [
          {
            ordem: 1,
            titulo: "Confirmar a entrega",
            vence_em_dias: 1,
            prioridade: "high",
            atribuir_a: "dono_do_lead",
          },
          {
            ordem: 2,
            titulo: "Pedir avaliação do atendimento",
            vence_em_dias: 7,
            prioridade: "medium",
            atribuir_a: "dono_do_lead",
          },
          {
            ordem: 3,
            titulo: "Oferecer a reposição",
            vence_em_dias: 30,
            prioridade: "low",
            atribuir_a: "dono_do_lead",
          },
        ],
      },
      {
        id: "novo-cliente",
        nome: "Boas-vindas ao cliente novo",
        descricao: null,
        passos: [
          {
            ordem: 1,
            titulo: "Ligar de boas-vindas",
            vence_em_dias: 0,
            prioridade: "high",
            atribuir_a: "dono_do_lead",
          },
          {
            ordem: 2,
            titulo: "Enviar o material de uso",
            vence_em_dias: 2,
            prioridade: "medium",
            atribuir_a: "dono_do_lead",
          },
        ],
      },
    ];
    await q(
      `update organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{task_plans}', $2::jsonb) where id = $1`,
      [org, JSON.stringify(planos)],
    );
    const lead = negocios[4];
    if (lead) {
      await q(
        `insert into crm_tasks (organization_id, title, due_date, priority, status, lead_id, assigned_to, created_by, plan_id, plan_step)
         values ($1, 'Confirmar a entrega', now() + interval '1 day', 'high', 'pending', $2, $3, $4, 'pos-venda', 1),
                ($1, 'Pedir avaliação do atendimento', now() + interval '7 days', 'medium', 'pending', $2, $3, $4, 'pos-venda', 2)`,
        [org, lead, u("agent"), dono],
      );
    }
  });

  await passo("produtos", async () => {
    const produtos: Array<[string, string, number]> = [
      ["SRV-001", "Manutenção preventiva", 35_000],
      ["SRV-002", "Instalação padrão", 52_000],
      ["PRD-010", "Kit de reposição", 18_900],
      ["PRD-011", "Equipamento compacto", 249_000],
      ["PRD-012", "Acessório de fixação", 4_500],
      ["SRV-003", "Treinamento (por turma)", 120_000],
    ];
    for (const [codigo, nome, preco] of produtos) {
      await q(
        `insert into catalog_products (organization_id, codigo, nome, preco_cents) values ($1, $2, $3, $4)`,
        [org, codigo, nome, preco],
      );
    }
  });

  await passo("propostas (rascunho, enviada, aceita)", async () => {
    const propostas: Array<[number, string, string]> = [
      [0, "Reposição trimestral com ampliação", "enviada"],
      [2, "Projeto de instalação", "rascunho"],
      [4, "Compra de equipamentos", "aceita"],
      [3, "Renovação com ampliação", "enviada"],
    ];
    let numero = 0;
    for (const [k, [n, titulo, status]] of propostas.entries()) {
      const itens: Array<[string, number, number]> = [
        ["Kit de reposição", 2 + k * 3, 18_900],
        ["Instalação padrão", 1 + (k % 2), 52_000],
        ["Manutenção preventiva", 1 + k, 35_000],
      ];
      const total = itens.reduce((s, [, qt, p]) => s + qt * p, 0);
      const [p] = await q(
        `insert into crm_proposals (organization_id, lead_id, contact_id, conversation_id, status, titulo, total_cents, valid_until, condicoes,
                                    sent_at, sent_by_user_id, decided_at, decided_by_user_id, created_at)
         values ($1, $2, $3, $4, 'rascunho', $5, $6, $7, $8, null, null, null, null, $9) returning id`,
        [
          org,
          negocios[n],
          contatos[NEGOCIOS[n]![0]],
          n === 0 ? (conversas[0] ?? null) : null,
          titulo,
          total,
          daqui((k === 3 ? 3 : 15) * DIA).slice(0, 10),
          "Pagamento em até 2 vezes. Entrega em 5 dias úteis.",
          iso((n + 1) * DIA),
        ],
      );
      for (const [i, [descricao, qt, preco]] of itens.entries()) {
        await q(
          `insert into crm_proposal_items (organization_id, proposal_id, descricao, quantidade, preco_unitario_cents, position) values ($1, $2, $3, $4, $5, $6)`,
          [org, p!.id, descricao, qt, preco, (i + 1) * 1000],
        );
      }
      if (status !== "rascunho") {
        numero += 1;
        await q(
          `update crm_proposals set status = $2, sent_at = now() - interval '2 days', sent_by_user_id = $3,
                  decided_at = case when $2 = 'aceita' then now() - interval '1 day' end,
                  decided_by_user_id = case when $2 = 'aceita' then $3::uuid end,
                  numero = $4, ano = extract(year from now())::int
            where id = $1`,
          [p!.id, status, u("manager"), numero],
        );
      }
    }
  });

  // ── IA ──
  const agentes: Array<{ id: string; versao: string }> = [];
  await passo("agentes de IA publicados", async () => {
    const fx = creds.followup_agent_fixtures;
    if (!fx) throw new Error("sem followup_agent_fixtures (seed-e2e-followup-agent)");
    // O atendente de voz (frente ia-vix): id fixo para a foto do editor de voz
    // (`/app/ai/agents/<id>` em tests/fotos/rotas-ia-vix.txt). Criado ANTES dos
    // outros, então fica depois deles na lista e o 1º detalhe segue o mesmo.
    await q(
      `insert into ai_agents (id, organization_id, name, description, kind, channel, model, system_prompt, is_active, is_default, priority)
       values ($1, $2, 'Atendente por telefone', 'Atende as ligações da empresa.', 'rag_bot', 'voice',
               'anthropic/claude-sonnet-4-6', 'Você atende as ligações da empresa. Confirme o nome e o motivo da ligação.', true, false, 1)
       on conflict (id) do nothing`,
      [AGENTE_DE_VOZ_DAS_FOTOS, org],
    );
    const defs: Array<[string, string, number]> = [
      [
        "Assistente de pedidos",
        "Responde dúvidas, monta pedidos e passa para a equipe quando precisa.",
        10,
      ],
      [
        "Triagem comercial",
        "Entende a necessidade do cliente e leva o negócio para a etapa certa.",
        5,
      ],
    ];
    for (const [nome, descricao, prioridade] of defs) {
      const prompt = `Você é o agente "${nome}" da empresa. Seja claro e cordial.`;
      const [a] = await q(
        `insert into ai_agents (organization_id, name, description, kind, model, system_prompt, is_active, is_default, priority)
         values ($1, $2, $3, 'mcp_agent', 'claude-sonnet-4-6', $4, true, false, $5) returning id`,
        [org, nome, descricao, prompt, prioridade],
      );
      const [v] = await q(
        `insert into ai_agent_versions (organization_id, agent_id, version_number, system_prompt, provider, model, credential_id, channel_session_id, status, published_at, knowledge_source_ids)
         values ($1, $2, 1, $3, 'anthropic', 'claude-sonnet-4-6', $4, $5, 'published', now(), '{}') returning id`,
        [org, a!.id, prompt, fx.credential_id, fx.channel_session_id],
      );
      await q(`update ai_agents set published_version_id = $2 where id = $1`, [a!.id, v!.id]);
      agentes.push({ id: a!.id, versao: v!.id });
    }
  });

  await passo("execuções dos agentes", async () => {
    for (const [k, ag] of agentes.entries()) {
      for (let i = 0; i < 10; i++) {
        const erro = i === 3 || i === 8;
        await q(
          `insert into llm_calls (organization_id, contact_id, purpose, provider, model, input_tokens, output_tokens, cost_cents, latency_ms,
                                  status, error_code, error_message, agent_id, created_at)
           values ($1, $2, 'agent_turn', 'anthropic', 'claude-sonnet-4-6', $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            org,
            contatos[(i + k) % contatos.length] ?? null,
            1800 + i * 137,
            220 + i * 31,
            (0.6 + i * 0.11).toFixed(4),
            900 + i * 120,
            erro ? "erro" : "ok",
            erro ? "provider_timeout" : null,
            erro ? "O provedor não respondeu a tempo." : null,
            ag.id,
            iso((i * 47 + k * 13) * MIN),
          ],
        );
        await q(
          `insert into ai_agent_runs (organization_id, agent_id, agent_version_id, conversation_id, contact_id, channel_session_id, status,
                                      tokens_in, tokens_out, cost_cents, latency_ms, steps_count, started_at, completed_at, input_text, output_text)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13, $14, $15)`,
          [
            org,
            ag.id,
            ag.versao,
            conversas[(i + k) % conversas.length] ?? null,
            contatos[(i + k) % contatos.length] ?? null,
            sessao,
            erro ? "failed" : i === 5 ? "handoff" : "completed",
            1800 + i * 137,
            220 + i * 31,
            (0.6 + i * 0.11).toFixed(4),
            900 + i * 120,
            1 + (i % 3),
            iso((i * 47 + k * 13) * MIN),
            "Vocês têm o pedido no mesmo valor?",
            erro ? null : "Tenho sim. Quer que eu monte o pedido com as mesmas quantidades?",
          ],
        );
      }
    }
  });

  await passo("sugestão da IA na conversa principal", async () => {
    const ag = agentes[0];
    if (!ag || !conversas[0]) throw new Error("sem agente ou conversa");
    const [d] = await q(`select id from fn_reply_begin($1, $2, $3, $4, gen_random_uuid())`, [
      org,
      conversas[0],
      ag.id,
      ag.versao,
    ]);
    const corpo =
      "Perfeito, Renata! Fechando hoje à vista, aplico os 6% no total. Te envio a proposta atualizada em instantes para você aprovar.";
    await q(
      `update ai_reply_drafts set status = case when fn_reply_context_current($1, id) then 'pending' else 'stale' end,
              original_body = $3, edited_body = $3, updated_at = now() where organization_id = $1 and id = $2`,
      [org, d!.id, corpo],
    );
    const [s] = await q<{ status: string }>(`select status from ai_reply_drafts where id = $1`, [
      d!.id,
    ]);
    if (s?.status !== "pending")
      throw new Error(`a sugestão nasceu ${s?.status} (contexto não é o atual)`);
  });

  await passo("propostas: rascunho da IA e envio lido pelo cliente", async () => {
    const ag = agentes[0];
    if (ag) {
      await q(
        `update crm_proposals set drafted_by_agent_id = $2 where organization_id = $1 and status = 'rascunho'`,
        [org, ag.id],
      );
    }
    const [enviada] = await q<{
      id: string;
      conversation_id: string | null;
      contact_id: string;
      titulo: string;
    }>(
      `select id, conversation_id, contact_id, titulo from crm_proposals
        where organization_id = $1 and status = 'enviada' and conversation_id is not null limit 1`,
      [org],
    );
    if (!enviada?.conversation_id) throw new Error("sem proposta enviada com conversa");
    const [m] = await q(
      `insert into messages (organization_id, conversation_id, channel_session_id, contact_id, external_id, type, direction, status,
                             body, sent_via, sent_by_user_id, sent_at, delivered_at, read_at)
       values ($1, $2, $3, $4, 'fotos-proposta-1', 'text', 'outbound', 'read', $5, 'user', $6,
               now() - interval '38 minutes', now() - interval '38 minutes', now() - interval '20 minutes') returning id`,
      [
        org,
        enviada.conversation_id,
        sessao,
        enviada.contact_id,
        `Proposta: ${enviada.titulo}`,
        u("manager"),
      ],
    );
    await q(
      `update crm_proposals set message_id = $2, sent_at = now() - interval '38 minutes' where id = $1`,
      [enviada.id, m!.id],
    );
  });

  // ── operação ──
  await passo("campanhas", async () => {
    const campanhas: Array<[string, string, number, number]> = [
      ["Reativação de clientes", "completed", 240, 228],
      ["Lançamento do plano anual", "scheduled", 180, 172],
      ["Pesquisa de satisfação", "draft", 0, 0],
      ["Promoção de fim de mês", "paused", 320, 301],
    ];
    for (const [i, [nome, status, total, elegiveis]] of campanhas.entries()) {
      await q(
        `insert into campaigns (organization_id, name, description, status, channel_session_id, message_body, base_legal, snapshot_total, snapshot_eligible,
                                snapshot_excluded, scheduled_at, started_at, completed_at, paused_at, created_by, created_at)
         values ($1, $2, $3, $4, $5, $6, 'consent', $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          org,
          nome,
          "Clientes com compra nos últimos 12 meses.",
          status,
          sessao,
          "Olá, {{primeiro_nome}}! Temos uma condição especial para você este mês.",
          total,
          elegiveis,
          total - elegiveis,
          status === "scheduled" ? daqui(2 * DIA) : null,
          ["completed", "paused"].includes(status) ? iso(3 * DIA) : null,
          status === "completed" ? iso(2 * DIA) : null,
          status === "paused" ? iso(DIA) : null,
          dono,
          iso((i + 4) * DIA),
        ],
      );
    }
  });

  await passo("cadências", async () => {
    // Passos no formato de `lib/cadencias/tipos.ts` (o construtor de
    // `/app/cadencias/:id` quebra com outro formato), na árvore do protótipo
    // `#/cadencias/c1`: e-mail, espera, ramo "abriu" com tarefa / e-mail + WhatsApp.
    const passos = [
      { id: "p1", tipo: "email", assunto: "{{primeiro_nome}}, uma ideia para você", corpo: "Oi {{primeiro_nome}}, tudo bem?", mesmaConversa: false },
      { id: "p2", tipo: "espera", diasUteis: 3 },
      {
        id: "p3",
        tipo: "ramo",
        condicao: { tipo: "abriu", vezes: 1, dentroDeDias: 4 },
        sim: [{ id: "p4", tipo: "tarefa", titulo: "Ligar para o lead", prazoDias: 1 }],
        nao: [
          { id: "p5", tipo: "email", assunto: "", corpo: "Só para não se perder: {{primeiro_nome}}, faz sentido conversarmos?", mesmaConversa: true },
          { id: "p6", tipo: "whatsapp", mensagem: "Oi {{primeiro_nome}}, ..." },
        ],
      },
    ];
    // A primeira inserida é a que a foto do detalhe abre: a do protótipo, ativa.
    for (const [nome, status] of [
      ["Papel e celulose — primeira abordagem", "ativa"],
      ["Boas-vindas", "rascunho"],
      ["Retorno de proposta", "pausada"],
    ] as const) {
      await q(
        `insert into email_cadences (organization_id, name, status, passos, configuracao, created_by) values ($1, $2, $3, $4, $5, $6)`,
        [org, nome, status, JSON.stringify(status === "rascunho" ? [] : passos), JSON.stringify(configuracaoPadrao()), dono],
      );
    }
  });

  // Frente operação (22/12): a tabela de `/app/automacoes` (protótipo
  // `#/webhooks/automacoes`) só aparece com regras; sem elas a foto mostra o vazio.
  await passo("automações", async () => {
    const regras: Array<[string, string, boolean, Array<{ type: string; config: Record<string, unknown> }>]> = [
      ["Boas-vindas a quem chega pelo formulário", "lead.created", true, [
        { type: "send_whatsapp_message", config: { text: "Olá! Recebemos seu contato." } },
        { type: "add_tag", config: { tag: "formulario" } },
      ]],
      ["Negócio ganho vira tarefa de pós-venda", "lead.won", true, [
        { type: "create_task", config: { title: "Ligar para o cliente" } },
        { type: "add_tag", config: { tag: "cliente" } },
        { type: "notify_team", config: { text: "Negócio ganho" } },
      ]],
      ["Mensagem não entregue avisa a equipe", "message.failed", false, [
        { type: "notify_team", config: { text: "Mensagem não entregue" } },
      ]],
      ["Lead parado lembra o responsável", "lead.stage_stale", false, [
        { type: "create_task", config: { title: "Retomar o contato" } },
        { type: "notify_team", config: { text: "Lead parado" } },
      ]],
    ];
    for (const [nome, gatilho, ativa, acoes] of regras) {
      await q(
        `insert into automation_rules (organization_id, name, trigger_event, actions, is_active, created_by_user_id)
         values ($1, $2, $3, $4, $5, $6)`,
        [org, nome, gatilho, JSON.stringify(acoes), ativa, dono],
      );
    }
  });

  // Cold call: o funil marcado em `settings.cold_call` (o mesmo que o botão
  // "Criar funil de cold call" cria) e quatro leads na fila, para a foto de
  // `/app/cold-call` (protótipo `#/cold-call`) não ficar no estado sem funil.
  await passo("cold call", async () => {
    const etapasDoColdCall = [
      ["Na fila", "na-fila", false, false],
      ["Não atendeu", "nao-atendeu", false, false],
      ["Caixa postal", "caixa-postal", false, false],
      ["Follow-up", "follow-up", false, false],
      ["Reunião pedida", "reuniao-pedida", false, false],
      ["Ganho", "ganho", true, false],
      ["Perdido", "perdido", false, true],
    ] as const;
    const [p] = await q(
      `insert into crm_pipelines (organization_id, name, slug, is_default, position, settings)
       values ($1, 'Cold Call', 'fotos-cold-call', false, 900, $2) returning id`,
      [org, JSON.stringify({ cold_call: { ativo: true, roteiro: "Apresente-se, confirme se fala com a pessoa certa e pergunte se pode tomar dois minutos." } })],
    );
    const ids: Record<string, string> = {};
    for (const [i, [nome, slug, ganho, perdido]] of etapasDoColdCall.entries()) {
      const [s] = await q(
        `insert into crm_stages (organization_id, pipeline_id, name, slug, position, is_won, is_lost) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [org, p!.id, nome, slug, (i + 1) * 1000, ganho, perdido],
      );
      ids[slug] = s!.id;
    }
    const fila: Array<[number, string, string]> = [
      [2, "na-fila", "Ligação de apresentação"],
      [3, "nao-atendeu", "Ligação de apresentação"],
      [4, "reuniao-pedida", "Ligação de apresentação"],
      [5, "caixa-postal", "Ligação de apresentação"],
    ];
    for (const [i, [c, etapa, titulo]] of fila.entries()) {
      if (!contatos[c]) continue;
      await q(
        `insert into crm_leads (organization_id, pipeline_id, stage_id, contact_id, title, status, owner_user_id, position_in_stage, created_at, created_by_user_id)
         values ($1, $2, $3, $4, $5, 'open', $6, $7, $8, $9)`,
        [org, p!.id, ids[etapa], contatos[c], titulo, dono, 1000 + i * 10, iso((i + 1) * DIA), dono],
      );
    }
  });

  // Fontes de webhook: a grade de `/app/automacoes/webhooks` (protótipo `#/webhooks`).
  await passo("fontes de webhook", async () => {
    if (!funil || !etapas[0]) throw new Error("sem funil");
    const fontes: Array<[string, boolean, string | null]> = [
      ["Formulário do site", true, iso(2 * HORA)],
      ["Página de inscrição", false, iso(13 * DIA)],
      ["Formulário de anúncio", true, null],
    ];
    for (const [i, [nome, ativa, ultimo]] of fontes.entries()) {
      await q(
        `insert into webhook_sources (organization_id, name, path_token, default_pipeline_id, default_stage_id, is_active, last_received_at, created_by_user_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [org, nome, `fotos-fonte-${i}-${org.slice(0, 8)}`, funil, etapas[0], ativa, ultimo, dono],
      );
    }
  });

  // Chamadas (voz SIP): a lista de `/app/calls` (protótipo `#/chamadas`). Só o
  // banco das fotos: a linha nasce como o histórico de uma ligação já encerrada.
  await passo("chamadas", async () => {
    const chamadas: Array<[number | null, string, "outbound" | "inbound", string, string | null, string, number | null, number]> = [
      [0, "+5511987650101", "outbound", "ended", "user_ended", "ai", 252_000, 2 * HORA],
      [null, "+554130309988", "inbound", "ended", "timeout", "ai", null, 6 * HORA],
      [2, "+5531987650103", "outbound", "ended", "busy", "ai", 0, DIA + 3 * HORA],
      [3, "+5541987650104", "inbound", "ended", "user_ended", "human", 167_000, DIA + 9 * HORA],
      [4, "+5551987650105", "outbound", "ended", "failed", "ai", null, 2 * DIA + 4 * HORA],
    ];
    for (const [c, tel, direcao, status, motivo, quem, duracao, atras] of chamadas) {
      const atendida = motivo === "user_ended";
      await q(
        `insert into voice_calls (organization_id, provider, direction, status, end_reason, peer_phone, contact_id, handled_by, started_at, answered_at, ended_at, duration_ms, created_by)
         values ($1, 'sip', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          org,
          direcao,
          status,
          motivo,
          tel,
          c === null ? null : (contatos[c] ?? null),
          quem,
          iso(atras),
          atendida ? iso(atras - 5_000) : null,
          iso(atras - (duracao ?? 0) - 5_000),
          duracao,
          dono,
        ],
      );
    }
  });

  // Honorários: um contrato fixo + êxito com 6 parcelas, 2 pagas, para a tabela
  // e o cartão de parcelas de `/app/honorarios` (protótipo `#/honorarios`).
  await passo("honorários", async () => {
    // Negócio próprio (no fim da primeira etapa), para o nome do
    // contrato não mexer no título dos negócios que as outras telas fotografam.
    let lead: string | null = null;
    if (funil && etapas[0]) {
      const [l] = await q(
        `insert into crm_leads (organization_id, pipeline_id, stage_id, contact_id, title, status, owner_user_id, position_in_stage, created_at, created_by_user_id)
         values ($1, $2, $3, $4, 'Consultoria Horizonte', 'open', $5, 99999, $6, $5) returning id`,
        [org, funil, etapas[0], contatos[6] ?? null, dono, iso(40 * DIA)],
      );
      lead = l?.id ?? null;
    }
    const [c] = await q(
      `insert into honorarios_contratos (organization_id, lead_id, modelo, valor_fixo_cents, percentual_exito)
       values ($1, $2, 'misto', 600000, 10) returning id`,
      [org, lead],
    );
    for (let n = 1; n <= 6; n++) {
      const venc = new Date(Date.now() + (n - 3) * 30 * DIA);
      await q(
        `insert into honorarios_parcelas (organization_id, contrato_id, numero, vencimento, valor_cents, status)
         values ($1, $2, $3, $4, 100000, $5)`,
        [org, c!.id, n, venc.toISOString().slice(0, 10), n <= 2 ? "pago" : "pendente"],
      );
    }
  });

  // Conexões com banco externo: a lista de `/app/integracao-dados` (protótipo
  // `#/integracao-dados`). A senha é lixo cifrado de propósito: a tela não a lê,
  // e "Testar" no banco das fotos não alcança host nenhum.
  await passo("conexões de dados externos", async () => {
    const lixo = (n: number) => Buffer.alloc(n, 7);
    await q(
      `insert into external_db_connections (organization_id, label, host, port, database_name, username, password_encrypted, password_iv, password_tag, ssl_mode, db_type, source_mode, sources, last_tested_at, last_test_ok, last_test_aviso, created_by)
       values ($1, 'ERP Marcenaria', 'erp.casalume.local', 5432, 'producao', 'crm_leitura', $2, $3, $4, 'require', 'postgres', 'list', $5::jsonb, $6, true, $7, $8)`,
      [
        org,
        lixo(32),
        lixo(12),
        lixo(16),
        JSON.stringify([
          { schema: "public", tabela: "pedidos", colunas: null, descricao: "" },
          { schema: "public", tabela: "clientes", colunas: null, descricao: "" },
          { schema: "public", tabela: "produtos", colunas: null, descricao: "" },
        ]),
        iso(3 * HORA),
        "Este usuário lê o banco inteiro. Libere só as tabelas e views que o assistente deve ver.",
        dono,
      ],
    );
    await q(
      `insert into external_db_connections (organization_id, label, host, port, database_name, username, password_encrypted, password_iv, password_tag, ssl_mode, db_type, source_mode, sources, created_by)
       values ($1, 'WordPress do site', 'db.casalume.com.br', 3306, 'wp_site', 'crm_leitura', $2, $3, $4, 'require', 'mysql', 'list', '[]'::jsonb, $5)`,
      [org, lixo(32), lixo(12), lixo(16), dono],
    );
  });

  await passo("empresas e pessoas", async () => {
    const empresas: Array<[string, string, string, string]> = [
      ["Aroeira Serviços Integrados Ltda", "Aroeira Serviços", "São Paulo", "SP"],
      ["Jatobá Comércio de Equipamentos Ltda", "Jatobá Equipamentos", "Belo Horizonte", "MG"],
      ["Cedro Engenharia Ltda", "Cedro Engenharia", "Curitiba", "PR"],
      ["Delta Distribuidora S.A.", "Delta Distribuidora", "Recife", "PE"],
    ];
    const pessoas: Array<[string, string, number]> = [
      ["Celina Rangel", "Compras", 0],
      ["Ricardo Pimentel", "Diretor", 0],
      ["Odete Barreto", "Financeiro", 1],
      ["Joaquim Quintela", "Engenharia", 2],
      ["Yara Lacerda", "Operações", 3],
    ];
    const ids: string[] = [];
    for (const [razao, fantasia, cidade, uf] of empresas) {
      const [c] = await q(
        `insert into companies (organization_id, legal_name, trade_name, city, state, email, enrichment_status, created_by)
         values ($1, $2, $3, $4, $5, $6, 'completed', $7) returning id`,
        [
          org,
          razao,
          fantasia,
          cidade,
          uf,
          `contato@${fantasia.toLowerCase().split(" ")[0]}.com.br`,
          dono,
        ],
      );
      ids.push(c!.id);
    }
    for (const [nome, cargo, e] of pessoas) {
      const [p] = await q(
        `insert into people (organization_id, full_name) values ($1, $2) returning id`,
        [org, nome],
      );
      await q(
        `insert into company_people (organization_id, company_id, person_id, job_title, is_primary) values ($1, $2, $3, $4, $5)`,
        [org, ids[e], p!.id, cargo, cargo === "Compras" || cargo === "Financeiro"],
      );
    }
  });

  // ── funil-contatos-b (fidelidade 22/12/2026) ── o que as telas de Empresas,
  // Pessoas, Contatos duplicados e Funil arquivado do protótipo mostram e o
  // banco das fotos não tinha. Idempotente: cada parte confere antes de gravar.
  await passo("empresas com cadastro e enriquecimento (funil-contatos-b)", async () => {
    const dados: Array<[string, string, string, string, string, string, string, string]> = [
      // [razão social, situação, rua, número, bairro, CEP, abertura, capital]
      ["Aroeira Serviços Integrados Ltda", "ATIVA", "Rua Augusta", "1200", "Consolação", "01304-001", "2011-03-01", "800000"],
      ["Jatobá Comércio de Equipamentos Ltda", "ATIVA", "Av. Afonso Pena", "3500", "Funcionários", "30130-009", "2015-08-12", "350000"],
      ["Cedro Engenharia Ltda", "BAIXADA", "Rua XV de Novembro", "700", "Centro", "80020-310", "2008-05-20", "120000"],
      ["Delta Distribuidora S.A.", "ATIVA", "Av. Boa Viagem", "2100", "Boa Viagem", "51020-000", "2004-11-02", "2500000"],
    ];
    for (const [razao, situacao, rua, numero, bairro, cep, abertura, capital] of dados) {
      await q(
        `update companies set registration_status = $3, company_size = 'Empresa de pequeno porte',
                main_cnae_code = '4120-4/00', main_cnae_description = 'Construção de edifícios',
                street = $4, number = $5, district = $6, zip_code = $7, opened_at = $8::date, share_capital = $9::numeric
          where organization_id = $1 and legal_name = $2 and registration_status is null`,
        [org, razao, situacao, rua, numero, bairro, cep, abertura, capital],
      );
    }
  });

  await passo("pessoas com e-mail, decisor e contato (funil-contatos-b)", async () => {
    const pessoas: Array<[string, string, boolean, string | null]> = [
      // [nome, e-mail, decisor, telefone do contato ligado]
      ["Celina Rangel", "celina.rangel@aroeira.com.br", false, "+5511987650201"],
      ["Ricardo Pimentel", "ricardo.pimentel@aroeira.com.br", true, "+5511987650202"],
      ["Odete Barreto", "odete.barreto@jatoba.com.br", true, null],
    ];
    for (const [nome, email, decisor, telefone] of pessoas) {
      const [p] = await q(`select id from people where organization_id = $1 and full_name = $2 limit 1`, [org, nome]);
      if (!p) continue;
      await q(`update people set email = $3 where organization_id = $1 and id = $2 and email is null`, [org, p.id, email]);
      if (decisor) {
        await q(`update company_people set is_decision_maker = true where organization_id = $1 and person_id = $2`, [org, p.id]);
      }
      if (!telefone) continue;
      const ja = await q(`select id from contacts where organization_id = $1 and phone_number = $2`, [org, telefone]);
      if (ja.length) continue;
      await q(
        `insert into contacts (organization_id, name, display_name, email, phone_number, person_id, source, created_by_user_id)
         values ($1, $2, $2, $3, $4, $5, 'manual', $6)`,
        [org, nome, nome === "Celina Rangel" ? email : null, telefone, p.id, dono],
      );
    }
  });

  await passo("contatos duplicados (funil-contatos-b)", async () => {
    // Forte: o mesmo celular sem o nono dígito (grafia que o WhatsApp entrega).
    // Parecido: nome com as mesmas palavras, telefones diferentes.
    const novos: Array<[string, string]> = [
      ["Iolanda S.", "+553187650103"],
      ["Construtora Horizonte", "+5511987650301"],
      ["Horizonte Construtora Ltda", "+5511987650302"],
    ];
    for (const [nome, telefone] of novos) {
      const ja = await q(`select id from contacts where organization_id = $1 and phone_number = $2`, [org, telefone]);
      if (ja.length) continue;
      await q(
        `insert into contacts (organization_id, name, display_name, phone_number, source, created_by_user_id)
         values ($1, $2, $2, $3, 'manual', $4)`,
        [org, nome, telefone, dono],
      );
    }
    await q(
      `update organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{crm}',
              coalesce(settings -> 'crm', '{}'::jsonb) || '{"duplicados_por_nome": true}'::jsonb) where id = $1`,
      [org],
    );
  });

  await passo("funil arquivado (funil-contatos-b)", async () => {
    // Só pula quando o funil já tem os leads (um preparo que parou no meio refaz).
    const ja = await q(
      `select p.id from crm_pipelines p where p.organization_id = $1 and p.slug = 'fotos-arquivado'
         and exists (select 1 from crm_leads l where l.pipeline_id = p.id)`,
      [org],
    );
    if (ja.length) return;
    await q(`delete from crm_pipelines where organization_id = $1 and slug = 'fotos-arquivado'`, [org]);
    const [p] = await q(
      `insert into crm_pipelines (organization_id, name, slug, is_default, position, is_archived)
       values ($1, 'Funil antigo', 'fotos-arquivado', false, 90, true) returning id`,
      [org],
    );
    const ids: string[] = [];
    for (const [i, [nome, slug]] of ([["Contato", "contato"], ["Proposta", "proposta"]] as const).entries()) {
      const [st] = await q(
        `insert into crm_stages (organization_id, pipeline_id, name, slug, position, color) values ($1, $2, $3, $4, $5, '#4a5568') returning id`,
        [org, p!.id, nome, slug, (i + 1) * 1000],
      );
      ids.push(st!.id);
    }
    const leads: Array<[string, number, "open" | "lost", number, number]> = [
      ["Reforma da fachada", 1, "open", 18_000, 40],
      ["Manutenção anual", 0, "lost", 6_500, 75],
    ];
    for (const [i, [titulo, etapa, status, reais, dias]] of leads.entries()) {
      await q(
        `insert into crm_leads (organization_id, pipeline_id, stage_id, title, status, lost_reason, closed_at, value_cents, currency,
                                position_in_stage, created_at, last_activity_at, created_by_user_id)
         values ($1, $2, $3, $4, $5, case when $5 = 'lost' then 'price' end,
                 case when $5 = 'lost' then $8::timestamptz end, $6, 'BRL', $7, $8, $8, $9)`,
        [org, p!.id, ids[etapa], titulo, status, reais * 100, 1000 + i * 10, iso(dias * DIA), dono],
      );
    }
  });

  await passo("importações", async () => {
    // Linhas com empresa, erro e dono (protótipo `#/importacoes/i1`: Linha ·
    // Empresa · Status · Erro · De quem é).
    const lotes: Array<[string, string, string, number, number, number, number]> = [
      ["clientes-2026.csv", "contacts", "completed", 120, 116, 1, 3],
      ["empresas-parceiras.csv", "companies_people", "completed", 45, 43, 1, 1],
    ];
    const linhas: Array<[number, string, string, string | null, boolean]> = [
      [14, "Lume Arquitetura", "conflict", "Já cadastrado como Lume Arquitetura Ltda", true],
      [88, "Casa Bela", "failed", "Telefone inválido", false],
      [90, "Studio Marcenaria", "success", null, false],
      [91, "Ateliê Pinho", "success", null, false],
    ];
    for (const [arquivo, tipo, status, total, ok, conflito, ruim] of lotes) {
      const [b] = await q(
        `insert into import_batches (organization_id, kind, filename, status, total_rows, processed_rows, successful_rows, conflict_rows, failed_rows, created_by, completed_at)
         values ($1, $2, $3, $4, $5, $5, $6, $7, $8, $9, now() - interval '1 day') returning id`,
        [org, tipo, arquivo, status, total, ok, conflito, ruim, dono],
      );
      for (const [n, empresa, st, erro, comDono] of linhas) {
        await q(
          `insert into import_rows (organization_id, batch_id, row_number, status, error, normalized_data) values ($1, $2, $3, $4, $5, $6)`,
          [org, b!.id, n, st, erro, JSON.stringify({ company_name: empresa, ...(comDono ? { dono_id: dono } : {}) })],
        );
      }
    }
  });

  // ── faturamento ── (tabelas do módulo `financeiro`, instalado lá em cima)
  await passo("faturamento: contas, categorias, lançamentos e comandas", async () => {
    const [caixa] = await q(
      `insert into financial_accounts (organization_id, name, kind, opening_balance_cents) values ($1, 'Caixa da loja', 'cash', 150000) returning id`,
      [org],
    );
    const [banco] = await q(
      `insert into financial_accounts (organization_id, name, kind, opening_balance_cents) values ($1, 'Conta corrente', 'bank', 2500000) returning id`,
      [org],
    );
    const categorias: Array<[string, "in" | "out"]> = [
      ["Vendas de produtos", "in"],
      ["Serviços prestados", "in"],
      ["Fornecedores", "out"],
      ["Aluguel", "out"],
      ["Marketing", "out"],
    ];
    const plano: Record<string, string> = {};
    for (const [nome, direcao] of categorias) {
      const [c] = await q(
        `insert into account_plans (organization_id, name, direction) values ($1, $2, $3) returning id`,
        [org, nome, direcao],
      );
      plano[nome] = c!.id;
    }
    const [pix] = await q(
      `insert into payment_methods (organization_id, name, account_id) values ($1, 'Pix', $2) returning id`,
      [org, banco!.id],
    );
    await q(
      `insert into payment_methods (organization_id, name, account_id) values ($1, 'Dinheiro', $2)`,
      [org, caixa!.id],
    );

    // Datas dentro do mês corrente (no fuso da organização), do dia 1 até hoje.
    const hojeSp = new Date(Date.now() - 3 * HORA);
    const diaDoMes = hojeSp.getUTCDate();
    const noMes = (dia: number) =>
      new Date(
        Date.UTC(
          hojeSp.getUTCFullYear(),
          hojeSp.getUTCMonth(),
          Math.max(1, Math.min(dia, diaDoMes)),
          15,
        ),
      )
        .toISOString()
        .slice(0, 10);
    const lancamentos: Array<
      [string, "in" | "out", number, string, number, "paid" | "pending", string]
    > = [
      [
        "Serviços prestados",
        "in",
        520_000,
        "Contrato de manutenção — parcela",
        2,
        "paid",
        banco!.id,
      ],
      ["Vendas de produtos", "in", 189_000, "Venda de kits de reposição", 5, "paid", caixa!.id],
      ["Serviços prestados", "in", 320_000, "Instalação na filial", 9, "pending", banco!.id],
      ["Fornecedores", "out", 210_000, "Compra de peças", 3, "paid", banco!.id],
      ["Aluguel", "out", 450_000, "Aluguel do galpão", 5, "paid", banco!.id],
      ["Marketing", "out", 80_000, "Anúncios do mês", 12, "pending", banco!.id],
    ];
    for (const [categoria, direcao, valor, descricao, dia, status, conta] of lancamentos) {
      await q(
        `insert into financial_entries (organization_id, account_id, account_plan_id, direction, amount_cents, description, entry_date, status, paid_at, created_by_user_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, case when $8 = 'paid' then $7::date + time '15:00' end, $9)`,
        [org, conta, plano[categoria], direcao, valor, descricao, noMes(dia), status, dono],
      );
    }

    // Comandas: três finalizadas (com o lançamento de entrada de cada uma) e uma aberta.
    const comandas: Array<[number, Array<[string, number, number]>, "finalized" | "open"]> = [
      [
        1,
        [
          ["Manutenção preventiva", 1, 35_000],
          ["Kit de reposição", 2, 18_900],
        ],
        "finalized",
      ],
      [2, [["Instalação padrão", 1, 52_000]], "finalized"],
      [
        3,
        [
          ["Acessório de fixação", 4, 4_500],
          ["Manutenção preventiva", 1, 35_000],
        ],
        "finalized",
      ],
      [4, [["Kit de reposição", 1, 18_900]], "open"],
    ];
    for (const [k, [numero, itens, status]] of comandas.entries()) {
      const total = itens.reduce((t, [, qt, preco]) => t + qt * preco, 0);
      const quando = noMes(diaDoMes - k * 2);
      const [venda] = await q(
        `insert into sales (organization_id, number, contact_id, attendant_user_id, status, total_cents, payment_method_id, finalized_at, created_by_user_id, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, case when $5 = 'finalized' then $8::date + time '16:00' end, $9, $8::date + time '14:00') returning id`,
        [
          org,
          numero,
          contatos[k] ?? null,
          u(k % 2 ? "agent" : "manager"),
          status,
          total,
          status === "finalized" ? pix!.id : null,
          quando,
          dono,
        ],
      );
      for (const [descricao, qt, preco] of itens) {
        await q(
          `insert into sale_items (organization_id, sale_id, description, attendant_user_id, quantity, unit_price_cents, total_cents)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [org, venda!.id, descricao, u("manager"), qt, preco, qt * preco],
        );
      }
      if (status === "finalized") {
        await q(
          `insert into financial_entries (organization_id, account_id, account_plan_id, sale_id, direction, amount_cents, description, entry_date, status, paid_at, origin, created_by_user_id)
           values ($1, $2, $3, $4, 'in', $5, $6, $7, 'paid', $7::date + time '16:00', 'sale', $8)`,
          [
            org,
            banco!.id,
            plano["Vendas de produtos"],
            venda!.id,
            total,
            `Comanda ${numero}`,
            quando,
            dono,
          ],
        );
      }
    }
  });

  // ── conexão Meta de conversões FICTÍCIA ── só para a foto de
  // /app/settings/conversoes mostrar os cartões que dependem de conexão
  // (identidade da Página/WhatsApp Business e regras por etapa). Sem token
  // (`access_token_encrypted` nulo) e desligada: nada sai para a Meta.
  await passo("conexão Meta de conversões (fictícia)", async () => {
    await q(
      `insert into ad_platform_connections (organization_id, platform, dataset_id, access_token_encrypted, enabled)
       values ($1, 'meta_ads', '000000000000000', null, false)
       on conflict (organization_id, platform) do nothing`,
      [org],
    );
  });

  await passo("negócios ganhos no mês", async () => {
    if (!funil || !etapas[4]) throw new Error("sem funil");
    const ganhos: Array<[number, string, number, number]> = [
      [5, "Fornecimento trimestral", 16_800, 2],
      [7, "Pacote de manutenção", 9_400, 6],
      [1, "Ampliação do contrato", 12_300, 11],
    ];
    for (const [c, titulo, reais, horas] of ganhos) {
      await q(
        `insert into crm_leads (organization_id, pipeline_id, stage_id, contact_id, title, status, value_cents, currency, owner_user_id,
                                closed_at, stage_changed_at, created_at, created_by_user_id)
         values ($1, $2, $3, $4, $5, 'won', $6, 'BRL', $7, now() - make_interval(hours => $8), now() - make_interval(hours => $8),
                 now() - interval '20 days', $9)`,
        [
          org,
          funil,
          etapas[4],
          contatos[c] ?? null,
          titulo,
          reais * 100,
          u("manager"),
          horas,
          dono,
        ],
      );
    }
  });

  // ── funil-contatos-ficha (fidelidade 22/12/2026) ── a ficha do 1º contato da
  // lista (`/app/contacts/:id`) com o que os cartões do protótipo mostram:
  // cidade e bairro, nome na agenda, nascimento, origem de anúncio com campanha,
  // conjunto e anúncio, links, diagnóstico, um telefone extra que veio da junção
  // de fichas e uma compra ganha.
  await passo("ficha do contato completa (funil-contatos-ficha)", async () => {
    const c = contatos[0];
    if (!c) throw new Error("sem contato");
    await q(
      `update contacts set
         city = 'Belo Horizonte', district = 'Savassi', state = 'MG',
         street = 'Rua Pernambuco', number = '1200',
         address_book_name = 'Renata (pedidos)',
         birthdate = '1988-05-14',
         phone_type = 'celular', phone_whatsapp = 'sim',
         source = 'meta_ads',
         source_metadata = $3::jsonb,
         custom_fields = coalesce(custom_fields, '{}'::jsonb) || $4::jsonb
       where organization_id = $1 and id = $2`,
      [
        org,
        c,
        JSON.stringify({
          ad_platform: "meta_ads",
          utm_source: "instagram",
          campaign_name: "Reposição — Dezembro",
          adset_name: "Belo Horizonte 25–45",
          ad_name: "Vídeo do catálogo",
          utm_placement: "reels",
        }),
        JSON.stringify({
          link_instagram: "https://instagram.com/renata.valadares",
          link_site: "https://valadares.exemplo.com.br",
          segmento: "Varejo de utilidades",
          diag_resumo: "Loja com duas unidades; repõe estoque todo mês e compra à vista.",
          diag_oferta: "Pedido trimestral com 6% à vista.",
          diag_observacoes: "Prefere falar pela manhã.",
          diag_por: `usuario:${u("manager")}`,
          diag_em: iso(2 * DIA),
        }),
      ],
    );
    await q(
      `insert into contact_phones (organization_id, contact_id, phone_number, tipo, whatsapp, rotulo, origem)
       select $1, $2, '+553132221100', 'fixo', 'nao_sei', 'Loja', 'fusao'
       where not exists (select 1 from contact_phones where organization_id = $1 and contact_id = $2)`,
      [org, c],
    );
    // Dois campos do CONTATO no funil padrão (escopo `contato`): o cartão
    // "Campos personalizados" do protótipo, editável na ficha.
    if (funil) {
      await q(
        `update crm_pipelines set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{fields}',
                coalesce(settings -> 'fields', '[]'::jsonb) || $3::jsonb)
          where organization_id = $1 and id = $2`,
        [
          org,
          funil,
          JSON.stringify([
            {
              key: "canal_preferido",
              label: "Canal preferido",
              type: "select",
              escopo: "contato",
              options: [
                { value: "whatsapp", label: "WhatsApp" },
                { value: "telefone", label: "Telefone" },
                { value: "email", label: "E-mail" },
              ],
            },
            { key: "proxima_reposicao", label: "Próxima reposição", type: "date", escopo: "contato" },
          ]),
        ],
      );
      await q(
        `update contacts set custom_fields = coalesce(custom_fields, '{}'::jsonb) || $3::jsonb
          where organization_id = $1 and id = $2`,
        [org, c, JSON.stringify({ canal_preferido: "whatsapp", proxima_reposicao: "2027-01-20" })],
      );
    }
    if (funil && etapas[4]) {
      await q(
        `insert into crm_leads (organization_id, pipeline_id, stage_id, contact_id, title, status, value_cents, currency, owner_user_id,
                                closed_at, stage_changed_at, created_at, created_by_user_id)
         values ($1, $2, $3, $4, 'Reposição de outubro', 'won', 620000, 'BRL', $5,
                 now() - interval '40 days', now() - interval '40 days', now() - interval '60 days', $6)`,
        [org, funil, etapas[4], c, u("manager"), dono],
      );
    }
  });

  // ── a conta suspensa ── uma SEGUNDA organização, com usuário próprio. A
  // principal nunca é suspensa (todas as outras fotos dependem dela).
  // Prospecção (`/app/prospecting`, protótipo `#/prospeccao`): a chave da busca, a
  // voz, e duas campanhas — uma pausada e já configurada (id fixo, aberta pela
  // foto `?campanha=`) e um rascunho com a busca pronta (a mais nova, que a tela
  // abre sozinha com "2. Preparar a abordagem" e "3. Acompanhar resultados").
  await passo("prospecção", async () => {
    if (!funil || etapas.length < 4) throw new Error("sem funil");
    await q(
      `insert into prospecting_settings (organization_id, credential_encrypted) values ($1, decode('00', 'hex'))
       on conflict (organization_id) do nothing`,
      [org],
    );
    await q(
      `update organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{prospeccao}', $2::jsonb) where id = $1`,
      [
        org,
        JSON.stringify({
          vendedor_nome: "Armando",
          vendedor_apresentacao: "Atendimento e vendas pelo WhatsApp",
          vendedor_diferencial: "Resposta no mesmo dia",
          vocabulario: { contabilidade: "fechamento do mês" },
        }),
      ],
    );
    const site = (classe: string, tem: string[], falta: string[]) => ({
      ver: 1,
      classe,
      problemas: [],
      checklist: { tem, falta },
      final_url: null,
      http_status: classe === "sem-site" ? null : 200,
      tempo_ms: 900,
      conteudo_resumo: null,
      pagespeed: null,
      verificado_em: iso(3 * HORA),
      provisorio: false,
      tentativas: 1,
    });
    const empresa = (
      nome: string,
      categoria: string,
      endereco: string,
      website: string | null,
      nota: number,
      avaliacoes: number,
      classe: string,
    ) => ({
      name: nome,
      category: categoria,
      address: endereco,
      website,
      maps_url: null,
      rating: nota,
      reviews: avaliacoes,
      emails: [],
      socials: website ? [`https://instagram.com/${nome.toLowerCase().replace(/\W+/g, "")}`] : [],
      site: site(classe, website ? ["telefone", "endereço"] : [], website ? ["WhatsApp"] : []),
    });
    const campanhas: Array<{
      id: string | null;
      nome: string;
      nicho: string;
      local: string;
      status: string;
      config: unknown;
      atras: number;
      pulados: number;
      empresas: Array<[ReturnType<typeof empresa>, string, string, boolean]>;
    }> = [
      {
        id: "0b5e55ed-0000-4000-8000-00000000a001",
        nome: "Escritórios de contabilidade · Londrina",
        nicho: "escritórios de contabilidade",
        local: "Londrina",
        status: "paused",
        atras: 5 * DIA,
        pulados: 4,
        config: {
          agent_id: agentes[0]?.id,
          channel_session_id: sessao,
          pipeline_id: funil,
          stage_id: etapas[0],
          qualified_stage_id: etapas[3],
          instruction: "Apresente o atendimento pelo WhatsApp e pergunte como o escritório responde os clientes hoje.",
          qualification: "Confirmou que quer responder mais rápido e aceita conversar com a equipe.",
          ofertas: ["site"],
          daily_limit: 40,
          interval_minutes: 8,
          janela: { dias: [1, 2, 3, 4, 5], inicio: 9, fim: 18 },
          legal_basis_ref: "Avaliação de legítimo interesse 2026-01",
          funnel_entry: "on_send",
          exit_offer: "first_message",
          fonte_da_abordagem: "estrategia",
        },
        empresas: [
          [empresa("Contábil Horizonte", "Escritório de contabilidade", "Av. Higienópolis, 1200, Londrina", "https://contabilhorizonte.com.br", 4.7, 86, "site-ok"), "+5543999110001", "sent", true],
          [empresa("Balanço Certo Contadores", "Escritório de contabilidade", "R. Sergipe, 455, Londrina", "https://balancocerto.com.br", 4.4, 31, "site-ruim"), "+5543999110002", "queued", true],
          [empresa("Pereira & Lima Assessoria", "Contador", "R. Pernambuco, 88, Londrina", null, 4.9, 12, "sem-site"), "+5543999110003", "queued", false],
        ],
      },
      {
        id: null,
        nome: "Clínicas de estética · Curitiba",
        nicho: "clínicas de estética",
        local: "Curitiba",
        status: "draft",
        atras: 2 * HORA,
        pulados: 3,
        config: null,
        empresas: [
          [empresa("Clínica Bem Viver", "Clínica de estética", "R. XV de Novembro, 700, Curitiba", "https://clinicabemviver.com.br", 4.8, 210, "site-ok"), "+5541999220001", "new", true],
          [empresa("Espaço Pele Leve", "Clínica de estética", "Al. Dr. Carlos de Carvalho, 1500, Curitiba", "https://espacopeleleve.com.br", 4.5, 64, "site-ruim"), "+5541999220002", "new", true],
          [empresa("Studio Corpo e Forma", "Centro de estética", "R. Padre Anchieta, 2050, Curitiba", null, 4.2, 18, "sem-site"), "+5541999220003", "new", false],
        ],
      },
    ];
    for (const c of campanhas) {
      const [linha] = await q(
        `insert into prospecting_campaigns (id, organization_id, request_id, name, search, config, status, search_status, cost_usd, result_count, skipped_count,
                                            channel_session_id, created_at, updated_at)
         values (coalesce($1::uuid, gen_random_uuid()), $2, gen_random_uuid(), $3, $4, $5, $6, 'succeeded', 0.42, $7, $8, $9, $10, $10) returning id`,
        [
          c.id,
          org,
          c.nome,
          JSON.stringify({ name: c.nome, niche: c.nicho, location: c.local, limit: 20, budget_usd: 1, enrich: true, avaliar_site: true, gerar_previa: false }),
          c.config ? JSON.stringify(c.config) : null,
          c.status,
          c.empresas.length,
          c.pulados,
          c.config ? sessao : null,
          iso(c.atras),
        ],
      );
      for (const [i, [dados, telefone, status, marcada]] of c.empresas.entries()) {
        await q(
          `insert into prospecting_candidates (organization_id, campaign_id, place_id, phone, data, status, selected, attempted_at, automatic_sends, created_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            org,
            linha!.id,
            `fotos-place-${telefone}`,
            telefone,
            JSON.stringify({ key: `fotos-place-${telefone}`, phone: telefone, ...dados }),
            status,
            marcada,
            status === "sent" ? iso(DIA) : null,
            status === "sent" ? 1 : 0,
            iso(c.atras - (i + 1) * MIN),
          ],
        );
      }
    }
  });

  await passo("organização suspensa com usuário próprio", async () => {
    const senha = (JSON.parse(fs.readFileSync(CREDS, "utf8")) as { password?: string }).password;
    if (!senha) throw new Error("sem password no .e2e-creds.json");
    const email = "fotos-suspensa@deskcomm.test";
    const { data: criado, error } = await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { full_name: "Cícero Brandão" },
    });
    if (error || !criado?.user) throw new Error(`usuário da suspensa: ${error?.message}`);
    const [o] = await q(
      `insert into organizations (slug, legal_name, display_name, timezone, locale, onboarded_at)
       values ('fotos-suspensa', 'Teodoro Comércio Ltda', 'Teodoro Comércio', 'America/Sao_Paulo', 'pt-BR', now()) returning id`,
      [],
    );
    await q(
      `insert into user_organizations (user_id, organization_id, role, accepted_at) values ($1, $2, 'admin', now())`,
      [criado.user.id, o!.id],
    );
    await q(
      `select public.fn_suspender_organizacao($1, 'administrativa', 'Conta suspensa para as fotos', $2)`,
      [o!.id, dono],
    );
    const atual = JSON.parse(fs.readFileSync(CREDS, "utf8")) as Creds;
    atual.fotos_suspensa = { email, org_id: o!.id };
    fs.writeFileSync(CREDS, JSON.stringify(atual, null, 2));
  });

  // Uma conta à parte (usuário admin + organização própria) para as telas que
  // dependem de um estado que a organização principal não pode ter. Grava o
  // e-mail no .e2e-creds.json na `chave` que a spec lê (OUTRAS_CONTAS).
  async function contaAParte(
    chave: string,
    email: string,
    nomeDaPessoa: string,
    org: { slug: string; legal: string; nome: string; onboarded: boolean },
  ): Promise<string> {
    const senha = (JSON.parse(fs.readFileSync(CREDS, "utf8")) as { password?: string }).password;
    if (!senha) throw new Error("sem password no .e2e-creds.json");
    const { data: criado, error } = await admin.auth.admin.createUser({
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { full_name: nomeDaPessoa },
    });
    if (error || !criado?.user) throw new Error(`usuário de ${chave}: ${error?.message}`);
    const [o] = await q(
      `insert into organizations (slug, legal_name, display_name, timezone, locale, onboarded_at)
       values ($1, $2, $3, 'America/Sao_Paulo', 'pt-BR', case when $4 then now() else null end) returning id`,
      [org.slug, org.legal, org.nome, org.onboarded],
    );
    await q(
      `insert into user_organizations (user_id, organization_id, role, accepted_at) values ($1, $2, 'admin', now())`,
      [criado.user.id, o!.id],
    );
    const atual = JSON.parse(fs.readFileSync(CREDS, "utf8")) as Creds;
    atual[chave] = { email, org_id: o!.id };
    fs.writeFileSync(CREDS, JSON.stringify(atual, null, 2));
    return o!.id;
  }

  // ── a contratação em aberto (/cobranca/contratar) ── organização que assinou
  // um plano e ainda não pagou a entrada: suspensa por cobrança, com a
  // assinatura esperando o primeiro pagamento. O cliente já existe no provedor
  // (id fictício, nada é chamado no GET): a tela mostra "Retomar pagamento" e
  // "Já paguei", o estado do protótipo.
  await passo("organização com contratação em aberto", async () => {
    const orgId = await contaAParte("fotos_contratar", "fotos-contratar@deskcomm.test", "Otávio Lins", {
      slug: "fotos-contratar",
      legal: "Ribeira Estofados Ltda",
      nome: "Ribeira Estofados",
      onboarded: true,
    });
    const [plano] = await q(
      `insert into cobranca_planos (nome, preco_cents, moeda, intervalo, trial_dias)
       values ('Essencial', 24900, 'BRL', 'mes', 0) returning id`,
      [],
    );
    await q(
      `insert into cobranca_assinaturas (organization_id, plano_id, estado, pagamento_inicial_pendente, provedor, provedor_cliente_id)
       values ($1, $2, 'trial', true, 'asaas', 'cus_fotos_contratar')`,
      [orgId, plano!.id],
    );
    await q(`select public.fn_suspender_organizacao($1, 'cobranca', 'Aguardando o primeiro pagamento', $2)`, [orgId, dono]);
  });

  // ── o onboarding (/onboarding) ── organização nova, sem onboarding concluído.
  await passo("organização com onboarding por fazer", async () => {
    const orgId = await contaAParte("fotos_onboarding", "fotos-onboarding@deskcomm.test", "Helena Prado", {
      slug: "fotos-onboarding",
      legal: "Prado Molduras Ltda",
      nome: "Prado Molduras",
      onboarded: false,
    });
    // "Ver ele atender": um atendente publicado e um ensaio JÁ GRAVADO (a
    // pergunta e a resposta em `ai_agent_runs`, como o ensaio de verdade grava).
    // Nenhuma IA é chamada: a linha nasce pronta. Sem credencial e sem número —
    // o atendente só existe para a tela mostrar a conversa do último ensaio.
    const prompt = 'Você é o atendente "Atendente IA" da empresa. Seja claro e cordial.';
    const [a] = await q(
      `insert into ai_agents (organization_id, name, description, kind, model, system_prompt, is_active, is_default, priority)
       values ($1, 'Atendente IA', 'Atende os clientes da empresa.', 'mcp_agent', 'claude-sonnet-4-6', $2, true, true, 10) returning id`,
      [orgId, prompt],
    );
    const [v] = await q(
      `insert into ai_agent_versions (organization_id, agent_id, version_number, system_prompt, provider, model, credential_id, channel_session_id, status, published_at, knowledge_source_ids)
       values ($1, $2, 1, $3, 'anthropic', 'claude-sonnet-4-6', null, null, 'published', now(), '{}') returning id`,
      [orgId, a!.id, prompt],
    );
    await q(`update ai_agents set published_version_id = $2 where id = $1`, [a!.id, v!.id]);
    await q(
      `insert into ai_agent_runs (organization_id, agent_id, agent_version_id, status, is_dry_run, started_at, completed_at, latency_ms, input_text, output_text)
       values ($1, $2, $3, 'completed', true, now() - interval '2 minutes', now() - interval '2 minutes', 1800, $4, $5)`,
      [
        orgId,
        a!.id,
        v!.id,
        "Oi! Vocês fazem moldura sob medida? Quanto fica uma de 50 x 70?",
        "Oi! Fazemos sim. O valor depende do perfil e do vidro escolhidos. Posso te mandar as opções com os preços?",
      ],
    );
  });

  // A spec acha a conversa e o funil por aqui.
  // A tela de Comentários (Instagram e Facebook) só mostra comentário guardado
  // por uma conexão direta em modo "Registrando". Uma conexão de cada rede e
  // alguns comentários recentes, para a foto não sair só com o vazio.
  await passo("comentários do Instagram e do Facebook", async () => {
    const jaTem = await q<{ n: number }>(
      `select count(*)::int as n from social_comments where organization_id = $1`,
      [org],
    );
    if ((jaTem[0]?.n ?? 0) > 0) return;
    const conexoes: Array<{ rede: "instagram" | "facebook"; nome: string; usuario: string }> = [
      { rede: "instagram", nome: "Instagram da loja", usuario: "solar.comercio" },
      { rede: "facebook", nome: "Página da loja", usuario: "solar.comercio" },
    ];
    const comentarios: Record<string, Array<[string, string, string, number, string]>> = {
      instagram: [
        ["carla.menezes", "Carla Menezes", "Tem pronta entrega do kit de 6 placas?", 12, "novo"],
        ["rodrigo.f", "Rodrigo Fontes", "Qual o valor com instalação em Contagem?", 47, "novo"],
        ["ju.prado", "Juliana Prado", "Amei o resultado! Vocês atendem BH?", 180, "respondido"],
      ],
      facebook: [
        ["marcos.lima", "Marcos Lima", "Fazem orçamento pelo WhatsApp?", 25, "novo"],
        ["ana.beatriz", "Ana Beatriz", "Parcelam em quantas vezes?", 300, "sem_acao"],
      ],
    };
    const numero = () => String(Math.floor(1e15 + Math.random() * 9e15));
    for (const c of conexoes) {
      const linha = await q(
        `insert into channel_sessions
           (organization_id, provider, meta_social_account_id, meta_social_page_id,
            meta_social_token_encrypted, webhook_secret_encrypted, webhook_path_token,
            display_name, status, metadata)
         values ($1, 'meta_social', $2, $3, extensions.gen_random_bytes(32), extensions.gen_random_bytes(32),
                 encode(extensions.gen_random_bytes(24), 'hex'), $4, 'WORKING', $5::jsonb)
         returning id`,
        [
          org,
          numero(),
          numero(),
          c.nome,
          JSON.stringify({
            social_platform: c.rede,
            meta_page_name: c.nome,
            comentarios_modo: "registrar",
            ...(c.rede === "instagram" ? { instagram_username: c.usuario } : {}),
          }),
        ],
      );
      const canal = linha[0]?.id;
      if (!canal) continue;
      const midia = numero();
      for (const [usuario, nome, texto, minutos, estado] of comentarios[c.rede] ?? []) {
        await q(
          `insert into social_comments
             (organization_id, channel_session_id, comment_id, media_id, media_product_type, rede,
              author_id, author_username, author_name, text, commented_at, estado)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() - make_interval(mins => $11::int), $12)`,
          [
            org,
            canal,
            numero(),
            midia,
            c.rede === "instagram" ? "REELS" : "FEED",
            c.rede,
            numero(),
            usuario,
            nome,
            texto,
            minutos,
            estado,
          ],
        );
      }
    }
  });

  await passo("registro no .e2e-creds.json", async () => {
    const atual = JSON.parse(fs.readFileSync(CREDS, "utf8")) as Creds;
    atual.fotos = {
      conversation_id: conversas[0] ?? null,
      pipeline_id: funil,
      lead_id: negocios[0] ?? null,
    };
    fs.writeFileSync(CREDS, JSON.stringify(atual, null, 2));
  });

  fs.mkdirSync(SAIDA, { recursive: true });
  fs.writeFileSync(path.join(SAIDA, "preparo-falhas.json"), JSON.stringify(falhas, null, 2));
  console.info(`[seed-fotos] fim: ${falhas.length} bloco(s) com falha`);
  await pool.end();
}

main().catch(async (erro: unknown) => {
  console.error("[seed-fotos] parou:", erro);
  fs.mkdirSync(SAIDA, { recursive: true });
  falhas.push({ rota: "preparo", largura: 0, erro: String(erro).slice(0, 300) });
  fs.writeFileSync(path.join(SAIDA, "preparo-falhas.json"), JSON.stringify(falhas, null, 2));
  await pool.end().catch(() => undefined);
  // Nunca derruba a câmera: as fotos saem com o que houver.
});
