/**
 * A CONVERSA DE UM NÚMERO EXCLUÍDO — por onde a resposta sai.
 *
 * ─── O defeito ──────────────────────────────────────────────────────────────
 *
 * Uma conversa vive presa ao número em que nasceu (índice único por
 * organização + contato + sessão). Quando o número é excluído da Central de
 * Conexões (`channel_sessions.archived_at`, migration 0106), a linha continua
 * como âncora do histórico — e é exatamente o que uma importação de histórico
 * faz de propósito: milhares de conversas presas a uma sessão que nunca
 * enviou nada e nunca vai enviar.
 *
 * Quem abria uma dessas conversas e respondia via a mensagem falhar com
 * `channel_archived` ("Esse número foi excluído da Central de Conexões"). Mover
 * as conversas no banco não serve: o contato quase sempre já tem conversa no
 * número novo, e o índice único recusa a segunda.
 *
 * ─── O conserto: a resposta vai para a conversa do mesmo contato no número certo
 *
 * O envio humano numa conversa de número excluído é levado para a conversa do
 * MESMO contato num número vivo — reaberta se existe, criada se não. O
 * histórico continua onde está; a mensagem nova sai por um número que envia.
 * Nunca por um número excluído: os candidatos são os mesmos da conversa nova
 * (`candidatosParaConversaNova` + `elegiveisParaConversaNova`).
 *
 * ─── Qual é o número certo — a regra, em degraus ────────────────────────────
 *
 * Nenhum degrau nomeia empresa, funil ou número: cada um lê uma configuração
 * que a instalação JÁ tem e já mostra em tela. Cada degrau só ESTREITA a lista;
 * quando sobra um, é ele. Degrau que não casa ninguém é pulado.
 *
 *  1. **Escolhido pelo operador** — o seletor da tela, quando havia mais de um.
 *  2. **Funil do negócio aberto** — o número cujo funil de entrada
 *     (`channel_sessions.entry_pipeline_id`, migration 9430, em Conexões) é o
 *     funil do negócio aberto do contato. Sem número com esse funil, saem da
 *     lista os números DEDICADOS a outro funil: o número de vendas não é o do
 *     negócio que está no funil de serviço.
 *  3. **Dono do negócio** — o número de que o dono do negócio é responsável
 *     ("Quem atende cada número", `channel_routing_responsibles`).
 *  4. **Última conversa** — o número da conversa mais recente do contato.
 *  5. **Único** — sobrou um número só.
 *
 * Sobrando mais de um, quem decide é o operador: a resposta é `escolher`, com
 * as opções, e a tela mostra o seletor. Adivinhar entre dois números de
 * pessoas diferentes seria falar com o cliente pelo WhatsApp errado.
 *
 * ─── Quem é redirecionado ───────────────────────────────────────────────────
 *
 * Só o envio de uma PESSOA (o compositor do Inbox, ou quem envia por ela). A
 * automação e o agente seguem recebendo `channel_archived`: começar conversa
 * num outro número por conta própria é decisão que ninguém tomou.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { ARCHIVED_AT, isArchivedColumnMissing, isColumnMissing } from "./archived";
import {
  candidatosParaConversaNova,
  elegiveisParaConversaNova,
  rotuloDoTipoDeCanal,
  type CanalObservado,
} from "./conversa-nova";

/** Coluna do funil de entrada do número (migration 9430). */
const ENTRY_PIPELINE_ID = "entry_pipeline_id";

/** Código da recusa quando há mais de um número possível e ninguém escolheu. */
export const CODIGO_ESCOLHER_NUMERO = "numero_de_envio_a_escolher" as const;

export type RegraDoNumero =
  | "escolhido"
  | "funil_do_negocio"
  | "dono_do_negocio"
  | "ultima_conversa"
  | "unico_numero";

export type DecisaoDoNumero =
  | { tipo: "numero"; canalId: string; regra: RegraDoNumero }
  | { tipo: "escolher"; opcoes: string[] }
  | { tipo: "sem_numero" };

/** O que a decisão precisa saber — já lido, sem banco. */
export interface QuadroDoNumeroDeEnvio {
  /** Os números que podem enviar agora, em qualquer ordem. */
  elegiveis: ReadonlyArray<{ id: string; entry_pipeline_id?: string | null }>;
  /** O funil do negócio aberto do contato, quando há. */
  funilDoNegocio: string | null;
  /** Os números de que o dono do negócio é responsável. */
  numerosDoDono: readonly string[];
  /** Os números das conversas do contato, da mais recente para a mais antiga. */
  numerosDasConversas: readonly string[];
  /** O número que o operador escolheu no seletor, quando escolheu. */
  escolhido?: string | null;
}

/**
 * A decisão, e só ela. Pura: recebe o quadro pronto.
 *
 * A ordem dos degraus é a regra (ver o cabeçalho). Um número escolhido que não
 * está entre os elegíveis é ignorado — a tela pode estar velha, e o número
 * pode ter caído —, e a decisão segue como se ninguém tivesse escolhido.
 */
export function decidirNumeroDeEnvio(q: QuadroDoNumeroDeEnvio): DecisaoDoNumero {
  let lista = [...q.elegiveis];
  if (lista.length === 0) return { tipo: "sem_numero" };

  if (q.escolhido && lista.some((c) => c.id === q.escolhido)) {
    return { tipo: "numero", canalId: q.escolhido, regra: "escolhido" };
  }

  /** Estreita a lista; devolve o número quando sobra um só. */
  const estreitar = (casa: (c: (typeof lista)[number]) => boolean): string | null => {
    const casados = lista.filter(casa);
    if (casados.length === 1) return casados[0]!.id;
    if (casados.length > 1) lista = casados;
    return null;
  };

  if (q.funilDoNegocio) {
    const funil = q.funilDoNegocio;
    const temNumeroDoFunil = lista.some((c) => c.entry_pipeline_id === funil);
    const doFunil = temNumeroDoFunil
      ? estreitar((c) => c.entry_pipeline_id === funil)
      : // Nenhum número tem este funil de entrada: os dedicados a OUTRO funil
        // não são o número deste negócio.
        estreitar((c) => !c.entry_pipeline_id);
    if (doFunil) return { tipo: "numero", canalId: doFunil, regra: "funil_do_negocio" };
  }

  if (q.numerosDoDono.length > 0) {
    const doDono = estreitar((c) => q.numerosDoDono.includes(c.id));
    if (doDono) return { tipo: "numero", canalId: doDono, regra: "dono_do_negocio" };
  }

  const ultima = q.numerosDasConversas.find((id) => lista.some((c) => c.id === id));
  if (ultima) return { tipo: "numero", canalId: ultima, regra: "ultima_conversa" };

  if (lista.length === 1) return { tipo: "numero", canalId: lista[0]!.id, regra: "unico_numero" };
  return { tipo: "escolher", opcoes: lista.map((c) => c.id) };
}

/** Um número oferecível na tela — sem nome de provedor, só o rótulo do tipo. */
export interface OpcaoDeNumero {
  id: string;
  display_name: string | null;
  phone_number: string | null;
  tipo: string | null;
}

export type NumeroDaConversaExcluida =
  | { arquivada: false }
  | {
      arquivada: true;
      /** O número excluído em que a conversa está. */
      numeroExcluido: { id: string; display_name: string | null };
      contactId: string | null;
      decisao: DecisaoDoNumero;
      /** Os números que podem receber a resposta (o seletor). */
      opcoes: OpcaoDeNumero[];
      /** O número decidido, quando há um, e a conversa que já existe nele. */
      destino: (OpcaoDeNumero & { regra: RegraDoNumero; conversation_id: string | null }) | null;
    };

type LinhaDeCanal = CanalObservado & { display_name?: string | null; entry_pipeline_id?: string | null };

/** O apelido do NÚMERO (não de contato) como a tela recebe: ausente vira `null`. */
function nomeOuNulo(apelido: string | null | undefined): string | null {
  return typeof apelido === "string" ? apelido : null;
}

const COLUNAS_DO_CANAL = "id, display_name, phone_number, provider, status, metadata, waha_session_name";

/**
 * Os números vivos da organização. Tolera as duas colunas que chegaram depois
 * do código (`archived_at`, 0106; `entry_pipeline_id`, 9430): sem a coluna,
 * nada está arquivado / nenhum número tem funil de entrada — e a consulta sem
 * ela é a consulta exata (ver `./archived`).
 */
async function lerNumerosVivos(db: SupabaseClient, organizationId: string): Promise<LinhaDeCanal[]> {
  let comFunil = true;
  let comArquivo = true;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    let q = db
      .from("channel_sessions")
      .select(`${COLUNAS_DO_CANAL}${comFunil ? `, ${ENTRY_PIPELINE_ID}` : ""}`)
      .eq("organization_id", organizationId);
    if (comArquivo) q = q.is(ARCHIVED_AT, null);
    const { data, error } = await q;
    if (!error) return (data ?? []) as unknown as LinhaDeCanal[];
    if (comFunil && isColumnMissing(error, ENTRY_PIPELINE_ID)) {
      comFunil = false;
      continue;
    }
    if (comArquivo && isArchivedColumnMissing(error)) {
      comArquivo = false;
      continue;
    }
    throw new Error(error.message);
  }
  throw new Error("channel_sessions_indisponivel");
}

/** O funil e o dono do negócio aberto mais recente do contato. */
async function lerNegocioAberto(
  db: SupabaseClient,
  organizationId: string,
  contactId: string,
): Promise<{ pipelineId: string | null; donoId: string | null }> {
  const { data, error } = await db
    .from("crm_leads")
    .select("pipeline_id, owner_user_id")
    .eq("organization_id", organizationId)
    .eq("contact_id", contactId)
    .eq("status", "open")
    .order("last_activity_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const linha = data as { pipeline_id?: string | null; owner_user_id?: string | null } | null;
  return { pipelineId: linha?.pipeline_id ?? null, donoId: linha?.owner_user_id ?? null };
}

/** Os números de que a pessoa é responsável em "Quem atende cada número". */
async function lerNumerosDoDono(
  db: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<string[]> {
  const { data: meus, error } = await db
    .from("channel_routing_responsibles")
    .select("policy_id")
    .eq("organization_id", organizationId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  const policies = (meus ?? []).map((r) => String((r as { policy_id: string }).policy_id));
  if (policies.length === 0) return [];
  const { data: politicas, error: erroPoliticas } = await db
    .from("channel_routing_policies")
    .select("channel_session_id")
    .eq("organization_id", organizationId)
    .in("id", policies);
  if (erroPoliticas) throw new Error(erroPoliticas.message);
  return (politicas ?? []).map((r) => String((r as { channel_session_id: string }).channel_session_id));
}

/**
 * A pergunta barata do caminho quente: a conversa está num número excluído?
 * Uma leitura só, feita pelo client de quem chama (no envio, o da sessão da
 * pessoa). Só quando a resposta é `true` o envio paga a leitura completa.
 * Banco sem a coluna (0106): nada está excluído.
 */
export async function conversaEmNumeroExcluido(
  db: SupabaseClient,
  organizationId: string,
  conversationId: string,
): Promise<boolean> {
  const { data, error } = await db
    .from("conversations")
    .select(`id, channel_sessions:channel_session_id(${ARCHIVED_AT})`)
    .eq("organization_id", organizationId)
    .eq("id", conversationId)
    .maybeSingle();
  if (isArchivedColumnMissing(error)) return false;
  if (error) throw new Error(error.message);
  const sessao = (data as { channel_sessions?: { archived_at?: string | null } | null } | null)?.channel_sessions;
  return Boolean(sessao?.archived_at);
}

/**
 * Lê tudo e decide. `{ arquivada: false }` para conversa em número vivo — o
 * caso de toda conversa comum, e custa UMA leitura (a da própria conversa).
 *
 * Lança em erro de leitura: quem chama decide (o envio falha fechado, a tela
 * não mostra aviso).
 */
export async function numeroDaConversaExcluida(
  db: SupabaseClient,
  organizationId: string,
  conversationId: string,
  escolhido?: string | null,
): Promise<NumeroDaConversaExcluida | null> {
  const resposta = await db
    .from("conversations")
    .select(
      `id, contact_id, is_group, channel_session_id, channel_sessions:channel_session_id(id, display_name, ${ARCHIVED_AT})`,
    )
    .eq("organization_id", organizationId)
    .eq("id", conversationId)
    .maybeSingle();
  // Banco sem a 0106: nada está arquivado.
  if (isArchivedColumnMissing(resposta.error)) return { arquivada: false };
  if (resposta.error) throw new Error(resposta.error.message);
  if (!resposta.data) return null;

  const conversa = resposta.data as unknown as {
    contact_id: string | null;
    is_group: boolean | null;
    channel_sessions: { id: string; display_name: string | null; archived_at?: string | null } | null;
  };
  const sessao = conversa.channel_sessions;
  if (!sessao?.archived_at) return { arquivada: false };

  const numeroExcluido = { id: sessao.id, display_name: nomeOuNulo(sessao.display_name) };
  // Grupo não tem "o mesmo contato em outro número": o grupo é do número.
  if (conversa.is_group || !conversa.contact_id) {
    return {
      arquivada: true,
      numeroExcluido,
      contactId: conversa.contact_id,
      decisao: { tipo: "sem_numero" },
      opcoes: [],
      destino: null,
    };
  }
  const contactId = conversa.contact_id;

  const vivos = await lerNumerosVivos(db, organizationId);
  const elegiveis = elegiveisParaConversaNova(candidatosParaConversaNova(vivos));
  const ids = elegiveis.map((c) => c.id);

  const [negocio, conversas] = await Promise.all([
    lerNegocioAberto(db, organizationId, contactId),
    ids.length === 0
      ? Promise.resolve([] as Array<{ id: string; channel_session_id: string }>)
      : db
          .from("conversations")
          .select("id, channel_session_id")
          .eq("organization_id", organizationId)
          .eq("contact_id", contactId)
          .in("channel_session_id", ids)
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .then(({ data, error }) => {
            if (error) throw new Error(error.message);
            return (data ?? []) as Array<{ id: string; channel_session_id: string }>;
          }),
  ]);
  const numerosDoDono = negocio.donoId ? await lerNumerosDoDono(db, organizationId, negocio.donoId) : [];

  const decisao = decidirNumeroDeEnvio({
    elegiveis,
    funilDoNegocio: negocio.pipelineId,
    numerosDoDono,
    numerosDasConversas: conversas.map((c) => c.channel_session_id),
    escolhido: escolhido ?? null,
  });

  const opcao = (c: LinhaDeCanal): OpcaoDeNumero => ({
    id: c.id,
    display_name: nomeOuNulo(c.display_name),
    phone_number: c.phone_number ?? null,
    tipo: rotuloDoTipoDeCanal(c.provider),
  });
  const decidido = decisao.tipo === "numero" ? elegiveis.find((c) => c.id === decisao.canalId) : undefined;
  return {
    arquivada: true,
    numeroExcluido,
    contactId,
    decisao,
    opcoes: (decisao.tipo === "escolher" ? elegiveis.filter((c) => decisao.opcoes.includes(c.id)) : elegiveis).map(
      opcao,
    ),
    destino:
      decisao.tipo === "numero" && decidido
        ? {
            ...opcao(decidido),
            regra: decisao.regra,
            conversation_id: conversas.find((c) => c.channel_session_id === decidido.id)?.id ?? null,
          }
        : null,
  };
}

/**
 * Os números excluídos da organização, para `trocaPelaDeNumeroVivo`.
 * Sem a coluna (banco sem a 0106) nada está excluído. Erro devolve vazio: o
 * atalho volta a ser "a mais recente", que é o comportamento de antes.
 */
export async function numerosExcluidosDaOrganizacao(
  db: SupabaseClient,
  organizationId: string,
): Promise<Set<string>> {
  try {
    const { data, error } = await db
      .from("channel_sessions")
      .select("id")
      .eq("organization_id", organizationId)
      .not(ARCHIVED_AT, "is", null);
    if (error) return new Set();
    return new Set((data ?? []).map((r) => String((r as { id: string }).id)));
  } catch {
    return new Set();
  }
}

/**
 * A troca que o atalho faz linha a linha: a conversa já guardada para o
 * contato cede lugar à seguinte só quando a guardada é de número excluído e a
 * seguinte não é. As linhas chegam da mais recente para a mais antiga.
 */
export function trocaPelaDeNumeroVivo(
  guardada: { channel_session_id?: string | null } | undefined,
  candidata: { channel_session_id?: string | null },
  numerosExcluidos: ReadonlySet<string>,
): boolean {
  if (!guardada) return true;
  const excluida = (id?: string | null) => Boolean(id && numerosExcluidos.has(id));
  return excluida(guardada.channel_session_id) && !excluida(candidata.channel_session_id);
}
