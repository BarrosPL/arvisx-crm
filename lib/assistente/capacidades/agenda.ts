/**
 * O VIX CONFIGURA A AGENDA (onda 1, C1 e C2 da análise de 21/12/2026).
 *
 *  - `agenda_tipo_criar` / `agenda_tipo_editar`: tipos de agendamento (nome,
 *    duração, onde acontece: presencial, online ou por telefone, e o detalhe);
 *  - `agenda_horarios_definir`: a jornada semanal de uma pessoa (os horários em
 *    que a agenda oferece horário livre);
 *  - `agenda_dia_fechar`: fechar (feriado, férias) ou abrir um dia fora da rotina;
 *  - `agenda_prazos_alterar`: os prazos de confirmação da agenda.
 *
 * NENHUMA marca, remarca nem cancela compromisso: isso chega ao cliente final e
 * é recusado em código (`../cliente-final.ts`). O lembrete ao cliente (canal,
 * texto, ligar) também fica de fora de propósito: ligar um lembrete é ligar uma
 * mensagem ao cliente, e isso é feito pela tela.
 *
 * Todas executam pelo MESMO código da tela (`lib/agenda/**`,
 * `lib/routing/gravar-disponibilidade.ts`), com a pessoa logada como ator. O
 * modelo só PROPÕE; quem executa é o clique no cartão (`../confirmar.ts`).
 *
 * Chave de serviço: só nos tipos de agendamento, porque a rota da tela grava com
 * ela (`alterarTipoDeAgendamento` confere canal e modelo do lembrete com o
 * cliente de serviço), sempre com a organização da SESSÃO no filtro.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { criarExcecaoDaAgenda } from "@/lib/agenda/excecoes";
import { gravarPrazosDaAgenda } from "@/lib/agenda/prazos";
import {
  alterarSchema,
  alterarTipoDeAgendamento,
  criarTipoDeAgendamento,
  type AtorDoTipoDeAgendamento,
} from "@/lib/agenda/tipos-de-agendamento";
import { traduzir } from "@/lib/i18n/dicionario";
import { gravarDisponibilidade } from "@/lib/routing/gravar-disponibilidade";
import { agendaSettingsSchema, agendaSettingsWriteSchema } from "@/lib/schemas/settings";
import { availabilityScheduleSchema } from "@/lib/schemas/routing";
import { createAdminClient } from "@/lib/supabase/admin";

import { capacidade, RANK_DO_PAPEL, type Capacidade, type ContextoDoAssistente } from "../tipos";

export const TESTE_DA_AGENDA = "tests/unit/assistente-agenda.test.ts";

// ───────────────────────── tipos de agendamento ─────────────────────────

/** Onde acontece, na palavra da pessoa → o valor da coluna `location_kind`. */
export const ONDE = {
  presencial: "in_person",
  online_google_meet: "google_meet",
  online_microsoft_teams: "microsoft_teams",
  online_link_proprio: "video_link",
  telefone: "phone",
  whatsapp: "whatsapp",
} as const;
type Onde = keyof typeof ONDE;
const ONDE_POR_LOCAL = Object.fromEntries(Object.entries(ONDE).map(([k, v]) => [v, k])) as Record<string, Onde>;

const ROTULO_DO_ONDE: Record<Onde, string> = {
  presencial: "Presencial",
  online_google_meet: "Online (Google Meet)",
  online_microsoft_teams: "Online (Microsoft Teams)",
  online_link_proprio: "Online (link próprio)",
  telefone: "Por telefone",
  whatsapp: "Pelo WhatsApp",
};

const CATEGORIAS = [
  "consulta",
  "procedimento",
  "retorno",
  "visita",
  "vistoria",
  "reuniao",
  "call",
  "orcamento",
  "demonstracao",
  "outro",
] as const;

/** Qual conexão de agenda gera o link sozinho para cada tipo online. */
const CONEXAO_QUE_GERA_O_LINK: Partial<Record<Onde, { provedor: string; nome: string }>> = {
  online_google_meet: { provedor: "google_calendar", nome: "Google" },
  online_microsoft_teams: { provedor: "microsoft_calendar", nome: "Microsoft" },
};

interface DependenciasDaAgenda {
  /** O cliente da gravação dos tipos (o mesmo da rota da tela). */
  clienteDosTipos: () => SupabaseClient;
}
const dependenciasDeProducao: DependenciasDaAgenda = { clienteDosTipos: () => createAdminClient() };
let dependencias: DependenciasDaAgenda = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDaAgenda(d: Partial<DependenciasDaAgenda> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

function atorDoTipo(ctx: ContextoDoAssistente): AtorDoTipoDeAgendamento {
  return {
    organizationId: ctx.orgId,
    actor: { type: "user", id: ctx.userId, role: ctx.papel },
    apiTokenId: null,
    t: (texto) => traduzir(texto, ctx.idioma),
  };
}

const duracaoTexto = (min: number) =>
  min % 60 === 0 ? `${min / 60} h` : min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;

/** Aviso do cartão quando o tipo online depende de uma conexão de agenda que a empresa não tem. */
async function avisoDoLink(onde: Onde | undefined, ctx: ContextoDoAssistente, t: (s: string) => string): Promise<string | null> {
  const conexao = onde ? CONEXAO_QUE_GERA_O_LINK[onde] : undefined;
  if (!conexao) return null;
  const { count, error } = await ctx.db
    .from("calendar_connections")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", ctx.orgId)
    .eq("provider", conexao.provedor);
  if (error || (count ?? 0) > 0) return null;
  return conexao.nome === "Google"
    ? t("Atenção: nenhuma agenda do Google está conectada. Sem ela, o compromisso fica sem link de reunião. Conecte pela tela Agenda antes de usar este tipo.")
    : t("Atenção: nenhuma agenda do Microsoft está conectada. Sem ela, o compromisso fica sem link de reunião. Conecte pela tela Agenda antes de usar este tipo.");
}

const entradaDoTipoNovo = z.object({
  nome: z.string().trim().min(2).max(80),
  duracao_minutos: z.number().int().min(5).max(1440),
  onde: z.enum(Object.keys(ONDE) as [Onde, ...Onde[]]),
  /** Endereço (presencial), link fixo (online com link próprio) ou instrução curta. */
  detalhe: z.string().trim().max(300).optional(),
  descricao: z.string().trim().max(500).optional(),
  categoria: z.enum(CATEGORIAS).optional(),
});

const agendaTipoCriar = capacidade({
  nome: "agenda_tipo_criar",
  descricao:
    "Propõe criar um TIPO DE AGENDAMENTO (o que o cliente pode marcar: 'Consulta inicial', 'Visita ao imóvel'...), com `nome`, `duracao_minutos` e `onde`: presencial, online (Google Meet, Microsoft Teams ou um link próprio), por telefone ou pelo WhatsApp. `detalhe` é o endereço do presencial, o link fixo ou uma instrução curta; `categoria` é opcional. NÃO marca compromisso nenhum: só cria o tipo que a agenda e o agente de agendamento passam a oferecer. Use só o que a pessoa disse. Nada é criado até ela confirmar no cartão. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/agenda/tipos", metodo: "POST" },
  entrada: entradaDoTipoNovo,
  temInverso: { parcial: "o tipo é desativado ou editado pela tela da Agenda; o Vix também edita" },
  teste: TESTE_DA_AGENDA,
  origem: { tipo: "tela", handler: "lib/agenda/tipos-de-agendamento.ts#criarTipoDeAgendamento" },
  preparar: async ({ nome, duracao_minutos, onde, detalhe }, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const { data: mesmos, error } = await ctx.db
      .from("calendar_event_types")
      .select("id")
      .eq("organization_id", ctx.orgId)
      .ilike("name", nome)
      .limit(1);
    if (error) throw new Error("falha_ao_ler_os_tipos");
    if ((mesmos ?? []).length > 0) throw new Error("tipo_com_esse_nome");
    const linhas = [
      `${t("Criar o tipo de agendamento")} “${nome}”:`,
      `- ${t("Duração")}: ${duracaoTexto(duracao_minutos)}`,
      `- ${t("Onde")}: ${t(ROTULO_DO_ONDE[onde])}${detalhe ? ` (${detalhe})` : ""}`,
      t("Nenhum compromisso é marcado: o tipo só passa a aparecer para quem marca pela agenda."),
    ];
    const aviso = await avisoDoLink(onde, ctx, t);
    if (aviso) linhas.push(aviso);
    return { resumo: linhas.join("\n"), itens: [{ id: "tipo", rotulo: nome }] };
  },
  executar: async ({ nome, duracao_minutos, onde, detalhe, descricao, categoria }, ctx) => {
    const r = await criarTipoDeAgendamento(dependencias.clienteDosTipos(), atorDoTipo(ctx), {
      name: nome,
      duration_minutes: duracao_minutos,
      location_kind: ONDE[onde],
      location_details: detalhe ?? null,
      description: descricao ?? null,
      category: categoria ?? "outro",
    });
    if (!r.ok) return { criado: false, aviso: r.message };
    return { criado: true, nome };
  },
});

const entradaDoTipoEditado = z.object({
  tipo_id: z.string().uuid(),
  nome: z.string().trim().min(2).max(80).optional(),
  duracao_minutos: z.number().int().min(5).max(1440).optional(),
  onde: z.enum(Object.keys(ONDE) as [Onde, ...Onde[]]).optional(),
  /** `null` apaga o detalhe. */
  detalhe: z.string().trim().max(300).nullable().optional(),
  descricao: z.string().trim().max(500).nullable().optional(),
});

interface TipoAtual {
  id: string;
  name: string;
  duration_minutes: number;
  location_kind: string;
  location_details: string | null;
  description: string | null;
}

async function tipoAtual(id: string, ctx: ContextoDoAssistente): Promise<TipoAtual> {
  const { data, error } = await ctx.db
    .from("calendar_event_types")
    .select("id, name, duration_minutes, location_kind, location_details, description")
    .eq("organization_id", ctx.orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("falha_ao_ler_o_tipo");
  if (!data) throw new Error("tipo_inexistente");
  return data as TipoAtual;
}

const agendaTipoEditar = capacidade({
  nome: "agenda_tipo_editar",
  descricao:
    "Propõe ALTERAR um tipo de agendamento existente (`tipo_id` vem de crm_list_event_types): `nome`, `duracao_minutos`, `onde` (presencial, online pelo Google Meet, Microsoft Teams ou link próprio, telefone, WhatsApp), `detalhe` (endereço ou link; null apaga) e `descricao`. Mande só o que muda. O cartão mostra cada campo de antes e depois. Não mexe em compromissos já marcados nem no lembrete ao cliente. Nada muda até a pessoa confirmar. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/agenda/tipos", metodo: "PATCH" },
  entrada: entradaDoTipoEditado,
  temInverso: { capacidade: "agenda_tipo_editar" },
  teste: TESTE_DA_AGENDA,
  origem: { tipo: "tela", handler: "lib/agenda/tipos-de-agendamento.ts#alterarTipoDeAgendamento" },
  preparar: async (e, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const atual = await tipoAtual(e.tipo_id, ctx);
    const mudancas: string[] = [];
    const de = (rotulo: string, antes: string, depois: string) => {
      if (antes !== depois) mudancas.push(`- ${rotulo}: ${antes || "—"} → ${depois || "—"}`);
    };
    if (e.nome !== undefined) de(t("Nome"), atual.name, e.nome);
    if (e.duracao_minutos !== undefined) de(t("Duração"), duracaoTexto(atual.duration_minutes), duracaoTexto(e.duracao_minutos));
    if (e.onde !== undefined) {
      const antes = ONDE_POR_LOCAL[atual.location_kind];
      de(t("Onde"), antes ? t(ROTULO_DO_ONDE[antes]) : atual.location_kind, t(ROTULO_DO_ONDE[e.onde]));
    }
    if (e.detalhe !== undefined) de(t("Detalhe"), atual.location_details ?? "", e.detalhe ?? "");
    if (e.descricao !== undefined) de(t("Descrição"), atual.description ?? "", e.descricao ?? "");
    if (mudancas.length === 0) throw new Error("nada_a_alterar");
    const linhas = [`${t("Alterar o tipo de agendamento")} “${atual.name}”:`, ...mudancas];
    linhas.push(t("Compromissos já marcados não mudam."));
    const aviso = await avisoDoLink(e.onde, ctx, t);
    if (aviso) linhas.push(aviso);
    return { resumo: linhas.join("\n"), itens: [{ id: e.tipo_id, rotulo: atual.name }] };
  },
  executar: async (e, ctx) => {
    // Pelo MESMO schema da rota: só os campos pedidos, lembrete intocado.
    const r = await alterarTipoDeAgendamento(dependencias.clienteDosTipos(), atorDoTipo(ctx), alterarSchema.parse({
      id: e.tipo_id,
      ...(e.nome !== undefined ? { name: e.nome } : {}),
      ...(e.duracao_minutos !== undefined ? { duration_minutes: e.duracao_minutos } : {}),
      ...(e.onde !== undefined ? { location_kind: ONDE[e.onde] } : {}),
      ...(e.detalhe !== undefined ? { location_details: e.detalhe } : {}),
      ...(e.descricao !== undefined ? { description: e.descricao } : {}),
    }));
    if (!r.ok) return { alterado: false, aviso: r.message };
    return { alterado: true };
  },
});

// ───────────────────────── horários de atendimento ─────────────────────────

/** Os dias, dia 0 = domingo; literais para o dicionário achar cada um. */
const diasDaSemana = (t: (s: string) => string) => [
  t("domingo"),
  t("segunda"),
  t("terça"),
  t("quarta"),
  t("quinta"),
  t("sexta"),
  t("sábado"),
];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const entradaDosHorarios = z.object({
  /** Ausente = a própria pessoa. Outra pessoa só para gerente. */
  pessoa_id: z.string().uuid().optional(),
  /** As faixas da semana; dia 0 = domingo … 6 = sábado. Substitui a jornada inteira. */
  faixas: z
    .array(
      z
        .object({ dia: z.number().int().min(0).max(6), inicio: z.string().regex(HHMM), fim: z.string().regex(HHMM) })
        .refine((f) => f.inicio < f.fim, { message: "o fim vem depois do início" }),
    )
    .min(1)
    .max(50),
  /** Fuso da jornada (ex.: America/Sao_Paulo). Ausente = o que a pessoa já tem. */
  fuso: z.string().trim().min(1).max(64).optional(),
});

type Faixa = { dow: number; start: string; end: string };

function semana(faixas: Faixa[], t: (s: string) => string): string[] {
  if (faixas.length === 0) return [t("sem horário definido (a agenda não restringe)")];
  return diasDaSemana(t).map((dia, i) => {
    const doDia = faixas.filter((f) => f.dow === i).sort((a, b) => a.start.localeCompare(b.start));
    return `${dia}: ${doDia.length === 0 ? t("fechado") : doDia.map((f) => `${f.start}–${f.end}`).join(", ")}`;
  });
}

async function jornadaAtual(alvoId: string, ctx: ContextoDoAssistente): Promise<{ timezone: string; windows: Faixa[] }> {
  const { data, error } = await ctx.db
    .from("attendant_availability")
    .select("schedule")
    .eq("organization_id", ctx.orgId)
    .eq("user_id", alvoId)
    .maybeSingle();
  if (error) throw new Error("falha_ao_ler_a_jornada");
  const lida = availabilityScheduleSchema.safeParse((data as { schedule?: unknown } | null)?.schedule ?? {});
  return lida.success ? lida.data : { timezone: "America/Sao_Paulo", windows: [] };
}

function alvoDosHorarios(pessoaId: string | undefined, ctx: ContextoDoAssistente): string {
  const alvo = pessoaId ?? ctx.userId;
  // A regra da rota da tela: a própria pessoa, ou gerente para outra.
  if (alvo !== ctx.userId && RANK_DO_PAPEL[ctx.papel] < RANK_DO_PAPEL.manager) throw new Error("so_gerente_altera_outra_pessoa");
  return alvo;
}

const agendaHorariosDefinir = capacidade({
  nome: "agenda_horarios_definir",
  descricao:
    "Propõe DEFINIR os horários de atendimento da semana de uma pessoa (a jornada que a agenda usa para oferecer horários livres, inclusive ao agente de agendamento). `faixas` substitui a semana INTEIRA: mande todas as faixas que devem valer (dia 0 = domingo … 6 = sábado, `inicio` e `fim` em HH:MM); o dia sem faixa fica fechado. Para mudar só um dia, leia antes o que existe e mande a semana completa. `pessoa_id` ausente = a própria pessoa; outra pessoa só gerente. O cartão mostra a semana antes e depois. Para um dia específico (feriado, férias, sábado excepcional), use agenda_dia_fechar.",
  nivel: "escrever",
  papelMinimo: "agent",
  rotaDaTela: { caminho: "/api/v1/attendants/availability", metodo: "PATCH" },
  entrada: entradaDosHorarios,
  temInverso: { capacidade: "agenda_horarios_definir" },
  teste: TESTE_DA_AGENDA,
  origem: { tipo: "tela", handler: "lib/routing/gravar-disponibilidade.ts#gravarDisponibilidade" },
  preparar: async ({ pessoa_id, faixas, fuso }, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const alvo = alvoDosHorarios(pessoa_id, ctx);
    const atual = await jornadaAtual(alvo, ctx);
    const nova = availabilityScheduleSchema.parse({
      timezone: fuso ?? atual.timezone,
      windows: faixas.map((f) => ({ dow: f.dia, start: f.inicio, end: f.fim })),
    });
    const quem = alvo === ctx.userId ? t("os seus horários de atendimento") : t("os horários de atendimento desta pessoa");
    return {
      resumo: [
        `${t("Trocar")} ${quem} (${t("fuso")} ${nova.timezone}).`,
        `${t("Hoje")}:`,
        ...semana(atual.windows, t).map((l) => `  ${l}`),
        `${t("Depois")}:`,
        ...semana(nova.windows, t).map((l) => `  ${l}`),
        t("Compromissos já marcados não mudam."),
      ].join("\n"),
      itens: [{ id: alvo, rotulo: t("Horários de atendimento") }],
    };
  },
  executar: async ({ pessoa_id, faixas, fuso }, ctx) => {
    const alvo = alvoDosHorarios(pessoa_id, ctx);
    const atual = await jornadaAtual(alvo, ctx);
    const schedule = availabilityScheduleSchema.parse({
      timezone: fuso ?? atual.timezone,
      windows: faixas.map((f) => ({ dow: f.dia, start: f.inicio, end: f.fim })),
    });
    const r = await gravarDisponibilidade(
      ctx.db,
      { organizationId: ctx.orgId, autorId: ctx.userId, alvoId: alvo, requestId: ctx.requestId, t: (s) => traduzir(s, ctx.idioma) },
      { schedule },
    );
    if (!r.ok) return { definido: false, aviso: r.message };
    return { definido: true, faixas: schedule.windows.length };
  },
});

// ───────────────────────── dia fora da rotina ─────────────────────────

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const entradaDoDia = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** `fechar` (feriado, férias, folga) ou `abrir` (um horário que a jornada não tem). */
  acao: z.enum(["fechar", "abrir"]),
  /** Ausentes = o dia inteiro (só para fechar). */
  inicio: z.string().regex(HHMM).optional(),
  fim: z.string().regex(HHMM).optional(),
  motivo: z.string().trim().max(200).optional(),
  pessoa_id: z.string().uuid().optional(),
});

function faixaDoDia(e: z.infer<typeof entradaDoDia>): { start: number; end: number } {
  if ((e.inicio === undefined) !== (e.fim === undefined)) throw new Error("informe_inicio_e_fim");
  if (e.inicio === undefined || e.fim === undefined) {
    if (e.acao === "abrir") throw new Error("abrir_pede_horario");
    return { start: 0, end: 1440 };
  }
  const faixa = { start: minutos(e.inicio), end: minutos(e.fim) };
  if (faixa.end <= faixa.start) throw new Error("fim_antes_do_inicio");
  return faixa;
}

const agendaDiaFechar = capacidade({
  nome: "agenda_dia_fechar",
  descricao:
    "Propõe FECHAR um dia da agenda (feriado, férias, folga) ou ABRIR um horário fora da rotina (o sábado excepcional), para uma pessoa (`pessoa_id` ausente = a própria; outra só gerente). `data` em AAAA-MM-DD; `inicio` e `fim` em HH:MM, ou ausentes para o dia inteiro (só para fechar). Um cartão por dia. Não cancela nem avisa compromissos já marcados nesse dia: se houver, diga à pessoa para conferir na Agenda. Nada muda até ela confirmar.",
  nivel: "escrever",
  papelMinimo: "agent",
  rotaDaTela: { caminho: "/api/v1/agenda/excecoes", metodo: "POST" },
  entrada: entradaDoDia,
  temInverso: { parcial: "o bloqueio é removido pela tela da Agenda; não há capacidade de remover no Vix" },
  teste: TESTE_DA_AGENDA,
  origem: { tipo: "tela", handler: "lib/agenda/excecoes.ts#criarExcecaoDaAgenda" },
  preparar: async (e, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const alvo = alvoDosHorarios(e.pessoa_id, ctx);
    const faixa = faixaDoDia(e);
    const [a, m, d] = e.data.split("-");
    const quando = faixa.start === 0 && faixa.end === 1440 ? t("o dia inteiro") : `${e.inicio}–${e.fim}`;
    const verbo = e.acao === "fechar" ? t("Fechar a agenda") : t("Abrir a agenda");
    const de = alvo === ctx.userId ? "" : ` ${t("desta pessoa")}`;
    return {
      resumo: [
        `${verbo}${de} ${t("em")} ${d}/${m}/${a}, ${quando}${e.motivo ? ` (${e.motivo})` : ""}.`,
        e.acao === "fechar" ? t("Compromissos já marcados nesse dia não são cancelados nem avisados.") : "",
      ]
        .filter(Boolean)
        .join("\n"),
      itens: [{ id: e.data, rotulo: `${d}/${m}/${a}` }],
    };
  },
  executar: async (e, ctx) => {
    const alvo = alvoDosHorarios(e.pessoa_id, ctx);
    const faixa = faixaDoDia(e);
    const r = await criarExcecaoDaAgenda(
      ctx.db,
      { organizationId: ctx.orgId, userId: ctx.userId, requestId: ctx.requestId, t: (s) => traduzir(s, ctx.idioma) },
      {
        exception_date: e.data,
        ...(alvo !== ctx.userId ? { user_id: alvo } : {}),
        is_unavailable: e.acao === "fechar",
        start_minute: faixa.start,
        end_minute: faixa.end,
        ...(e.motivo ? { reason: e.motivo } : {}),
      },
    );
    if (!r.ok) return { registrado: false, aviso: r.message };
    return { registrado: true, acao: e.acao };
  },
});

// ───────────────────────── prazos da agenda ─────────────────────────

const entradaDosPrazos = z.object({
  /** Quanto tempo o pedido espera a confirmação da equipe antes de avisar. */
  confirmacao_minutos: z.number().int().min(1).max(10080).optional(),
  /** Quanto tempo o horário fica protegido para quem ainda não respondeu. */
  protecao_minutos: z.number().int().min(1).max(10080).optional(),
  /** Quanto tempo um pedido não confirmado segura o horário. */
  pendente_expira_minutos: z.number().int().min(15).max(10080).optional(),
});

async function prazosAtuais(ctx: ContextoDoAssistente) {
  const { data, error } = await ctx.db.from("organizations").select("settings").eq("id", ctx.orgId).single();
  if (error) throw new Error("falha_ao_ler_os_prazos");
  return agendaSettingsSchema.parse((data as { settings?: { agenda?: unknown } } | null)?.settings?.agenda);
}

function prazosNovos(e: z.infer<typeof entradaDosPrazos>, atual: z.infer<typeof agendaSettingsSchema>) {
  const r = agendaSettingsWriteSchema.safeParse({
    confirmation_delay_minutes: e.confirmacao_minutos ?? atual.confirmation_delay_minutes,
    unknown_protection_minutes: e.protecao_minutos ?? atual.unknown_protection_minutes,
    pending_expires_after_minutes: e.pendente_expira_minutos ?? atual.pending_expires_after_minutes,
  });
  if (!r.success) throw new Error("prazos_invalidos: a proteção precisa ser maior ou igual à confirmação");
  return r.data;
}

const agendaPrazosAlterar = capacidade({
  nome: "agenda_prazos_alterar",
  descricao:
    "Propõe alterar os PRAZOS da agenda (tela de configurações da Agenda): `confirmacao_minutos`, `protecao_minutos` (maior ou igual ao de confirmação) e `pendente_expira_minutos` (no mínimo 15). Mande só o que muda. O cartão mostra antes e depois. Só gerente. Nada muda até a pessoa confirmar.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/agenda/configuracao", metodo: "PATCH" },
  entrada: entradaDosPrazos,
  temInverso: { capacidade: "agenda_prazos_alterar" },
  teste: TESTE_DA_AGENDA,
  origem: { tipo: "tela", handler: "lib/agenda/prazos.ts#gravarPrazosDaAgenda" },
  preparar: async (e, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const atual = await prazosAtuais(ctx);
    const novo = prazosNovos(e, atual);
    const linhas: string[] = [];
    const de = (rotulo: string, antes: number, depois: number) => {
      if (antes !== depois) linhas.push(`- ${rotulo}: ${duracaoTexto(antes)} → ${duracaoTexto(depois)}`);
    };
    de(t("Prazo de confirmação"), atual.confirmation_delay_minutes, novo.confirmation_delay_minutes);
    de(t("Prazo de proteção"), atual.unknown_protection_minutes, novo.unknown_protection_minutes);
    de(t("Validade do pedido pendente"), atual.pending_expires_after_minutes, novo.pending_expires_after_minutes);
    if (linhas.length === 0) throw new Error("nada_a_alterar");
    return { resumo: [`${t("Alterar os prazos da agenda")}:`, ...linhas].join("\n"), itens: [{ id: "prazos", rotulo: t("Prazos da agenda") }] };
  },
  executar: async (e, ctx) => {
    const novo = prazosNovos(e, await prazosAtuais(ctx));
    const r = await gravarPrazosDaAgenda(ctx.db, { organizationId: ctx.orgId, userId: ctx.userId, requestId: ctx.requestId }, novo);
    if (!r.ok) return { alterado: false, aviso: traduzir(r.message, ctx.idioma) };
    return { alterado: true };
  },
});

export const ESCRITAS_DA_AGENDA: readonly Capacidade[] = [
  agendaTipoCriar,
  agendaTipoEditar,
  agendaHorariosDefinir,
  agendaDiaFechar,
  agendaPrazosAlterar,
];
