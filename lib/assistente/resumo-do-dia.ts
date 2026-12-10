/**
 * O RESUMO DO DIA do Vix (protótipo aprovado em 07/12/2026, cenas 6 e 7 de
 * `docs/arvisx/prototipo/vix-painel/missao-pronto-resumo.html`).
 *
 * Os números que importam para o PAPEL da pessoa, cada um com a tela que o
 * mostra, e UMA sugestão de por onde começar. Só leitura e só fatos do banco:
 * nada é estimado. O texto é montado no painel (com `t()` em cada literal); daqui
 * saem chaves e valores, nunca frase pronta.
 *
 *  - dono (admin): fila, negócios parados, fechado na semana, tarefas atrasadas;
 *  - gerente (manager): fila, atendentes disponíveis, negócios parados, tarefas atrasadas;
 *  - atendente (agent/viewer): minhas conversas, tarefas de hoje, meus negócios parados.
 *
 * A Fila é a mesma da tela (`comandosDaFila` + `awaiting_since`), para o número
 * do resumo nunca discordar da aba que ele abre.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { diaLocalISO, instanteDe } from "@/lib/agenda/fuso";
import { orgTemAutomatico } from "@/lib/ai/agents/org-tem-automatico";
import { nomeDoContato as nomeDoContatoNaTela } from "@/lib/contacts/rotulo-do-contato";
import { comandosDaFila } from "@/lib/inbox/comando-da-conversa";
import { getQueueStatus } from "@/lib/routing/queue";
import { fusoUtilizavel } from "@/lib/tempo/fusos";

export type PapelDoResumo = "dono" | "gerente" | "atendente";

export type ChaveDoNumero =
  | "fila"
  | "parados"
  | "fechado_semana"
  | "tarefas_atrasadas"
  | "atendentes_online"
  | "minhas_conversas"
  | "tarefas_hoje"
  | "meus_parados";

export interface NumeroDoResumo {
  chave: ChaveDoNumero;
  valor: number;
  /** Quando o número é dinheiro: em centavos, com a moeda. */
  moeda?: string;
  /** Um dado de apoio (minutos da espera mais antiga, valor em jogo, quantos esperando você…). */
  apoio?: { tipo: "minutos" | "centavos" | "quantidade" | "percentual"; valor: number; moeda?: string } | null;
  /** Pede atenção (âmbar). */
  alerta: boolean;
  href: string;
}

export type FocoDoResumo =
  | { tipo: "conversa_esperando"; nome: string; minutos: number; href: string }
  | { tipo: "conversa_sem_dono"; nome: string; minutos: number; href: string }
  | { tipo: "negocio_parado"; titulo: string; etapa: string; dias: number; centavos: number | null; moeda: string; href: string }
  | { tipo: "tarefa_atrasada"; titulo: string; href: string };

export interface ResumoDoDia {
  papel: PapelDoResumo;
  /** O dia local da empresa (`YYYY-MM-DD`): o painel lembra "já mostrei hoje" por ele. */
  dia: string;
  numeros: NumeroDoResumo[];
  foco: FocoDoResumo | null;
}

const DIA_MS = 86_400_000;
/** Negócio aberto sem trocar de etapa há mais que isto está parado (o mesmo corte do protótipo). */
export const DIAS_PARADO = 7;
const ABERTAS_DO_ATENDENTE = ["humano", "aguardando"];

export function papelDoResumo(role: string): PapelDoResumo {
  if (role === "admin") return "dono";
  if (role === "manager") return "gerente";
  return "atendente";
}

const minutosDesde = (iso: string | null | undefined, agora: Date) =>
  iso ? Math.max(0, Math.round((agora.getTime() - new Date(iso).getTime()) / 60_000)) : 0;

const nomeDoContato = (c: unknown): string => {
  const contato = (Array.isArray(c) ? c[0] : c) as { display_name?: string | null; name?: string | null } | null;
  return nomeDoContatoNaTela(contato) ?? "";
};

/** O fim do dia local da empresa, como instante (tarefas "para hoje" vencem até ele). */
function fimDoDia(agora: Date, fuso: string): Date {
  const [ano = 1970, mes = 1, dia = 1] = diaLocalISO(agora, fuso).split("-").map(Number);
  return new Date(instanteDe({ ano, mes, dia, hora: 0, minuto: 0, segundo: 0 }, fuso).getTime() + DIA_MS);
}

export async function lerResumoDoDia(
  db: SupabaseClient,
  args: { orgId: string; userId: string; role: string; agora?: Date },
): Promise<ResumoDoDia> {
  const agora = args.agora ?? new Date();
  const papel = papelDoResumo(args.role);
  const { orgId, userId } = args;

  const { data: org } = await db.from("organizations").select("timezone").eq("id", orgId).maybeSingle();
  const fuso = fusoUtilizavel((org as { timezone?: string | null } | null)?.timezone);
  const dia = diaLocalISO(agora, fuso);
  const corteParado = new Date(agora.getTime() - DIAS_PARADO * DIA_MS).toISOString();

  /** Negócios abertos parados (todos, ou só os da pessoa). O mais valioso vira o foco. */
  const parados = async (soMeus: boolean) => {
    let q = db
      .from("crm_leads")
      .select("id, title, value_cents, currency, stage_changed_at, crm_stages!crm_leads_stage_id_fkey(name)")
      .eq("organization_id", orgId)
      .eq("status", "open")
      .lt("stage_changed_at", corteParado);
    if (soMeus) q = q.eq("owner_user_id", userId);
    const { data } = await q.limit(500);
    const linhas = (data ?? []) as Array<{
      id: string;
      title: string | null;
      value_cents: number | null;
      currency: string | null;
      stage_changed_at: string;
      crm_stages: { name: string | null } | { name: string | null }[] | null;
    }>;
    const emJogo = linhas.reduce((s, l) => s + (l.value_cents ?? 0), 0);
    const moeda = linhas.find((l) => l.currency)?.currency ?? "BRL";
    const topo = [...linhas].sort(
      (a, b) => (b.value_cents ?? 0) - (a.value_cents ?? 0) || a.stage_changed_at.localeCompare(b.stage_changed_at),
    )[0];
    const etapa = topo ? (Array.isArray(topo.crm_stages) ? topo.crm_stages[0] : topo.crm_stages)?.name ?? "" : "";
    return {
      total: linhas.length,
      emJogo,
      moeda,
      foco: topo
        ? ({
            tipo: "negocio_parado",
            titulo: topo.title?.trim() || "",
            etapa,
            dias: Math.floor((agora.getTime() - new Date(topo.stage_changed_at).getTime()) / DIA_MS),
            centavos: topo.value_cents,
            moeda: topo.currency ?? moeda,
            href: `/app/leads/${topo.id}`,
          } satisfies FocoDoResumo)
        : null,
    };
  };

  /** Tarefas abertas vencidas antes de agora (da organização ou da pessoa). */
  const atrasadas = async (soMinhas: boolean) => {
    let q = db
      .from("crm_tasks")
      .select("id, title, due_date", { count: "exact" })
      .eq("organization_id", orgId)
      .in("status", ["pending", "in_progress"])
      .lt("due_date", agora.toISOString())
      .order("due_date", { ascending: true })
      .limit(1);
    if (soMinhas) q = q.eq("assigned_to", userId);
    const { data, count } = await q;
    const primeira = (data ?? [])[0] as { title: string | null } | undefined;
    return { total: count ?? 0, primeira: primeira?.title?.trim() || null };
  };

  if (papel === "atendente") {
    const [minhas, hoje, atras, meus] = await Promise.all([
      db
        .from("conversations")
        .select("id, awaiting_since, contacts(name, display_name)")
        .eq("organization_id", orgId)
        .eq("assigned_to_user_id", userId)
        .eq("is_group", false)
        .in("comando_da_conversa", ABERTAS_DO_ATENDENTE)
        .order("awaiting_since", { ascending: true, nullsFirst: false })
        .limit(500),
      db
        .from("crm_tasks")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("assigned_to", userId)
        .in("status", ["pending", "in_progress"])
        .lt("due_date", fimDoDia(agora, fuso).toISOString()),
      atrasadas(true),
      parados(true),
    ]);
    const conversas = (minhas.data ?? []) as Array<{ id: string; awaiting_since: string | null; contacts: unknown }>;
    const esperando = conversas.filter((c) => c.awaiting_since);
    const maisAntiga = esperando[0];
    const numeros: NumeroDoResumo[] = [
      {
        chave: "minhas_conversas",
        valor: conversas.length,
        apoio: { tipo: "quantidade", valor: esperando.length },
        alerta: esperando.length > 0,
        href: "/app/inbox?filter=mine",
      },
      {
        chave: "tarefas_hoje",
        valor: hoje.count ?? 0,
        apoio: { tipo: "quantidade", valor: atras.total },
        alerta: atras.total > 0,
        href: "/app/tasks?assigned_to=me",
      },
      {
        chave: "meus_parados",
        valor: meus.total,
        apoio: meus.emJogo > 0 ? { tipo: "centavos", valor: meus.emJogo, moeda: meus.moeda } : null,
        alerta: meus.total > 0,
        href: "/app/kanban",
      },
    ];
    const foco: FocoDoResumo | null = maisAntiga
      ? {
          tipo: "conversa_esperando",
          nome: nomeDoContato(maisAntiga.contacts),
          minutos: minutosDesde(maisAntiga.awaiting_since, agora),
          href: `/app/inbox?filter=mine&id=${maisAntiga.id}`,
        }
      : atras.primeira
        ? { tipo: "tarefa_atrasada", titulo: atras.primeira, href: "/app/tasks?assigned_to=me" }
        : meus.foco;
    return { papel, dia, numeros, foco };
  }

  // Dono e gerente: a fila da organização (a mesma régua da aba Fila).
  const naFila = comandosDaFila(await orgTemAutomatico(db, orgId));
  const fila = await db
    .from("conversations")
    .select("id, awaiting_since, contacts(name, display_name)", { count: "exact" })
    .eq("organization_id", orgId)
    .in("comando_da_conversa", naFila)
    .order("awaiting_since", { ascending: true, nullsFirst: false })
    .order("id", { ascending: true })
    .limit(1);
  const naFrente = ((fila.data ?? [])[0] ?? null) as { id: string; awaiting_since: string | null; contacts: unknown } | null;
  const tamanhoDaFila = fila.count ?? 0;
  const esperaMaisAntiga = minutosDesde(naFrente?.awaiting_since, agora);
  const numeroDaFila: NumeroDoResumo = {
    chave: "fila",
    valor: tamanhoDaFila,
    apoio: tamanhoDaFila > 0 ? { tipo: "minutos", valor: esperaMaisAntiga } : null,
    alerta: tamanhoDaFila > 0,
    href: "/app/inbox?filter=unassigned",
  };
  const focoDaFila: FocoDoResumo | null = naFrente
    ? {
        tipo: "conversa_sem_dono",
        nome: nomeDoContato(naFrente.contacts),
        minutos: esperaMaisAntiga,
        href: `/app/inbox?filter=unassigned&id=${naFrente.id}`,
      }
    : null;

  const [todosParados, atras] = await Promise.all([parados(false), atrasadas(false)]);
  const numeroDosParados: NumeroDoResumo = {
    chave: "parados",
    valor: todosParados.total,
    apoio: todosParados.emJogo > 0 ? { tipo: "centavos", valor: todosParados.emJogo, moeda: todosParados.moeda } : null,
    alerta: todosParados.total > 0,
    href: "/app/kanban",
  };
  const numeroDasAtrasadas: NumeroDoResumo = {
    chave: "tarefas_atrasadas",
    valor: atras.total,
    alerta: atras.total > 0,
    href: "/app/tasks",
  };

  if (papel === "gerente") {
    const status = await getQueueStatus(db, orgId, agora).catch(() => null);
    const numeros: NumeroDoResumo[] = [
      numeroDaFila,
      {
        chave: "atendentes_online",
        valor: status?.online_eligible_count ?? 0,
        alerta: tamanhoDaFila > 0 && (status?.online_eligible_count ?? 0) === 0,
        href: "/app/team",
      },
      numeroDosParados,
      numeroDasAtrasadas,
    ];
    return { papel, dia, numeros, foco: focoDaFila ?? todosParados.foco };
  }

  // Dono: o que fechou na semana, contra a semana anterior.
  const seteDias = new Date(agora.getTime() - 7 * DIA_MS).toISOString();
  const quatorzeDias = new Date(agora.getTime() - 14 * DIA_MS).toISOString();
  const { data: ganhos } = await db
    .from("crm_leads")
    .select("value_cents, currency, closed_at")
    .eq("organization_id", orgId)
    .eq("status", "won")
    .gte("closed_at", quatorzeDias)
    .limit(2000);
  const linhasGanhas = (ganhos ?? []) as Array<{ value_cents: number | null; currency: string | null; closed_at: string }>;
  const estaSemana = linhasGanhas.filter((l) => l.closed_at >= seteDias).reduce((s, l) => s + (l.value_cents ?? 0), 0);
  const semanaPassada = linhasGanhas.filter((l) => l.closed_at < seteDias).reduce((s, l) => s + (l.value_cents ?? 0), 0);
  const numeros: NumeroDoResumo[] = [
    numeroDaFila,
    numeroDosParados,
    {
      chave: "fechado_semana",
      valor: estaSemana,
      moeda: linhasGanhas.find((l) => l.currency)?.currency ?? "BRL",
      apoio:
        semanaPassada > 0 ? { tipo: "percentual", valor: Math.round(((estaSemana - semanaPassada) / semanaPassada) * 100) } : null,
      alerta: false,
      href: "/app/kanban",
    },
    numeroDasAtrasadas,
  ];
  // O dono começa pelo dinheiro parado; sem nada parado, pela fila.
  return { papel, dia, numeros, foco: todosParados.foco ?? focoDaFila };
}
