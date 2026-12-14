/**
 * As sessões da conexão DIRETA (Instagram e Messenger sem parceiro) — gravar,
 * ler e desfazer.
 *
 * Uma sessão por (rede, conta): a página do Facebook vira uma sessão
 * `facebook`, e a conta profissional do Instagram ligada a ela vira OUTRA
 * sessão `instagram`. É o mesmo desenho do canal por parceiro (uma linha por
 * conta, `metadata.social_platform` dizendo a rede), e é o que deixa todo o
 * resto do produto — Inbox, IA por canal, pausa, renomear, plano — funcionar
 * sem saber que a porta mudou.
 *
 * O token da página fica cifrado (`fn_encrypt_oauth`) em
 * `meta_social_token_encrypted`; nunca volta à tela. Desconectar desassina o
 * app na página (best-effort), APAGA o token e arquiva a linha — as conversas
 * ficam, como em todo canal.
 *
 * `organization_id` vem SEMPRE de quem chama, que o tirou da sessão
 * autenticada (rota) ou da própria linha achada pela conta (webhook).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

import { metadataInicialDoCanal } from "@/lib/ai/elegibilidade/pre-go-live";
import { lerLimiteEstourado } from "@/lib/cobranca/limites";
import { fecharAvisoDePausaDoCanalArquivado } from "@/lib/channels/central-de-pausa";
import { resolverSaudeDaConexaoRemovida } from "@/lib/channels/health";
import { logger } from "@/lib/logger";
import { decryptWebhookSecret, encryptWebhookSecret } from "@/lib/webhooks/secrets";

import { CHANNEL_PROVIDER_SOCIAL_DIRETO } from "../capabilities";
import {
  CHAVE_DO_MODO_DE_COMENTARIOS,
  CHAVE_DO_USUARIO_DO_INSTAGRAM,
  lerModoDeComentarios,
  type ModoDeComentarios,
} from "./comentarios";
import { ErroDaGraph } from "./graph";
import {
  ESCOPOS_DE_COMENTARIOS_POR_REDE,
  assinarAppNaPagina,
  desassinarAppDaPagina,
  type PaginaAutorizada,
} from "./oauth";
import type { RedeDireta } from "./webhook";

export class ErroDaConexaoDireta extends Error {
  constructor(
    message: string,
    public status = 422,
    public code = "invalid_request",
  ) {
    super(message);
  }
}

export interface SessaoDireta {
  id: string;
  organizationId: string;
  rede: RedeDireta;
  conta: string;
  pageId: string;
  displayName: string | null;
  status: string;
  metadata: Record<string, unknown>;
}

const COLUNAS =
  "id, organization_id, meta_social_account_id, meta_social_page_id, display_name, status, metadata";

interface LinhaDaSessao {
  id: string;
  organization_id: string;
  meta_social_account_id: string;
  meta_social_page_id: string | null;
  display_name: string | null;
  status: string;
  metadata: Record<string, unknown> | null;
}

function paraSessao(l: LinhaDaSessao): SessaoDireta | null {
  const rede = l.metadata?.social_platform;
  if (rede !== "facebook" && rede !== "instagram") return null;
  return {
    id: l.id,
    organizationId: l.organization_id,
    rede,
    conta: l.meta_social_account_id,
    pageId: l.meta_social_page_id ?? l.meta_social_account_id,
    displayName: l.display_name,
    status: l.status,
    metadata: l.metadata ?? {},
  };
}

/** As conexões diretas ATIVAS da organização. */
export async function conexoesDiretas(db: SupabaseClient, org: string): Promise<SessaoDireta[]> {
  const { data, error } = await db
    .from("channel_sessions")
    .select(COLUNAS)
    .eq("organization_id", org)
    .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
    .is("archived_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new ErroDaConexaoDireta("Não foi possível ler as conexões.", 500, "internal_error");
  return ((data ?? []) as LinhaDaSessao[]).map(paraSessao).filter((s): s is SessaoDireta => s !== null);
}

/**
 * A sessão ATIVA que responde por esta conta — de qualquer organização.
 *
 * É o roteamento do webhook: a conta (`entry.id`) só existe numa sessão ativa
 * (índice único entre ativas), e a organização sai DELA, não do corpo.
 */
export async function sessaoPelaConta(db: SupabaseClient, conta: string): Promise<SessaoDireta | null> {
  // Mesmo desenho de `entrada-da-instalacao.ts`: SEM organização de antemão
  // (é o webhook único da instalação que pergunta), então nada de
  // `maybeSingle()` — com duas linhas ele devolveria `null` + PGRST116 e a
  // mensagem sumiria calada. `limit(2)` e recusa explícita da ambiguidade, que
  // o índice único entre ativas (migration 9800) já impede no banco.
  const ativas = () =>
    db
      .from("channel_sessions")
      .select(COLUNAS)
      .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
      .is("archived_at", null);
  const { data, error } = await ativas().eq("meta_social_account_id", conta).limit(2);
  if (error) throw new Error(`meta_social_session_lookup_failed: ${error.message}`);
  const linhas = (data ?? []) as LinhaDaSessao[];
  if (linhas.length > 1) {
    logger.warn("[meta-social] conta em mais de uma sessão ativa; evento descartado", {
      sessoes: linhas.map((l) => l.id),
    });
    return null;
  }
  return linhas[0] ? paraSessao(linhas[0]) : null;
}

/**
 * UMA conexão direta ATIVA desta organização, pelo id. `null` quando não
 * existe, é de outra organização ou foi desconectada.
 */
export async function sessaoPorId(db: SupabaseClient, org: string, sessionId: string): Promise<SessaoDireta | null> {
  const { data, error } = await db
    .from("channel_sessions")
    .select(COLUNAS)
    .eq("organization_id", org)
    .eq("id", sessionId)
    .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new ErroDaConexaoDireta("Não foi possível ler a conexão.", 500, "internal_error");
  return data ? paraSessao(data as LinhaDaSessao) : null;
}

/** O token da página desta sessão, decifrado. `null` = desconectada ou cifra indisponível. */
export async function tokenDaSessao(
  db: SupabaseClient,
  org: string,
  conta: string,
): Promise<{ token: string; pageId: string; rede: RedeDireta } | null> {
  const { data, error } = await db
    .from("channel_sessions")
    .select("meta_social_token_encrypted, meta_social_page_id, meta_social_account_id, metadata")
    .eq("organization_id", org)
    .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
    .eq("meta_social_account_id", conta)
    .is("archived_at", null)
    .maybeSingle();
  if (error || !data) return null;
  const linha = data as {
    meta_social_token_encrypted: string | null;
    meta_social_page_id: string | null;
    meta_social_account_id: string;
    metadata: Record<string, unknown> | null;
  };
  if (!linha.meta_social_token_encrypted) return null;
  const token = await decryptWebhookSecret(db, linha.meta_social_token_encrypted);
  const rede = linha.metadata?.social_platform;
  if (!token || (rede !== "facebook" && rede !== "instagram")) return null;
  return { token, pageId: linha.meta_social_page_id ?? linha.meta_social_account_id, rede };
}

export interface PedidoDeConexao {
  organizationId: string;
  pagina: PaginaAutorizada;
  redes: readonly RedeDireta[];
  appSecret: string;
  /** O id da pessoa no app, para o pedido de exclusão de dados achar a sessão. */
  metaUserId: string | null;
  conectadoPor: string;
  /**
   * As permissões que a pessoa concedeu neste login. `null`/ausente = não deu
   * para perguntar à Meta: a conexão segue, e o que estava gravado fica.
   */
  escoposConcedidos?: readonly string[] | null;
}

export interface ConexaoGravada {
  channelSessionId: string;
  rede: RedeDireta;
  conta: string;
  nome: string;
  jaExistia: boolean;
}

/**
 * Grava (ou reconecta) as sessões da página escolhida e assina o app nela.
 *
 * A ordem é a ordem em que dá errado:
 *   1. a conta já ativa em OUTRA organização recusa antes de qualquer efeito —
 *      o webhook é um só e roteia pela conta;
 *   2. as sessões são gravadas ANTES da assinatura: a primeira entrega procura a
 *      sessão pela conta, e uma entrega sem sessão é descartada;
 *   3. a assinatura falhando deixa as sessões `FAILED` e devolve a frase da
 *      Meta — reconectar refaz tudo, idempotente.
 */
export async function conectarPagina(db: SupabaseClient, pedido: PedidoDeConexao): Promise<ConexaoGravada[]> {
  const { pagina } = pedido;
  const alvos: { rede: RedeDireta; conta: string; nome: string }[] = [];
  if (pedido.redes.includes("facebook")) alvos.push({ rede: "facebook", conta: pagina.id, nome: pagina.nome });
  if (pedido.redes.includes("instagram")) {
    if (!pagina.instagram) {
      throw new ErroDaConexaoDireta(
        "Esta página não tem uma conta profissional do Instagram ligada. Ligue a conta à página no Instagram (Configurações › Conta › Página do Facebook) e conecte de novo.",
        422,
        "instagram_nao_vinculado",
      );
    }
    alvos.push({
      rede: "instagram",
      conta: pagina.instagram.id,
      nome: pagina.instagram.username ? `@${pagina.instagram.username}` : pagina.nome,
    });
  }
  if (alvos.length === 0) throw new ErroDaConexaoDireta("Escolha ao menos uma rede para conectar.", 400, "validation_failed");

  for (const alvo of alvos) {
    const dono = await sessaoPelaConta(db, alvo.conta);
    if (dono && dono.organizationId !== pedido.organizationId) {
      throw new ErroDaConexaoDireta(
        "Esta conta já está conectada em outra empresa deste sistema. Desconecte por lá antes de conectar aqui.",
        409,
        "state_conflict",
      );
    }
  }

  const tokenCifrado = await encryptWebhookSecret(db, pagina.token);
  if (!tokenCifrado) {
    throw new ErroDaConexaoDireta(
      "A cifra desta instalação não está disponível, então nada foi gravado. Avise quem administra a instalação.",
      503,
      "encryption_unavailable",
    );
  }

  // `webhook_secret_encrypted` é NOT NULL em toda sessão. A entrada desta
  // conexão é conferida pelo App Secret da instalação (X-Hub-Signature-256),
  // não por segredo por sessão — então o valor é aleatório e não é publicado
  // em lugar nenhum; existe porque a coluna o exige.
  const segredoCifrado = await encryptWebhookSecret(db, randomBytes(32).toString("hex"));
  if (!segredoCifrado) {
    throw new ErroDaConexaoDireta(
      "A cifra desta instalação não está disponível, então nada foi gravado. Avise quem administra a instalação.",
      503,
      "encryption_unavailable",
    );
  }

  const gravadas: ConexaoGravada[] = [];
  for (const alvo of alvos) {
    const existente = await sessaoPelaConta(db, alvo.conta);
    const metadata = {
      ...(existente?.metadata ?? metadataInicialDoCanal()),
      social_platform: alvo.rede,
      meta_page_name: pagina.nome,
      ...(pedido.metaUserId ? { meta_user_id: pedido.metaUserId } : {}),
      // O nome de usuário da conta: é a segunda barreira contra o CRM responder
      // ao próprio comentário (`usuarioDaConta`, em `./comentarios.ts`).
      ...(alvo.rede === "instagram" && pagina.instagram?.username
        ? { [CHAVE_DO_USUARIO_DO_INSTAGRAM]: pagina.instagram.username }
        : {}),
      conectado_por: pedido.conectadoPor,
      // O que a pessoa concedeu NESTE login substitui o que estava gravado: é
      // assim que reautorizar passa a liberar os comentários (ou deixa de). O
      // modo de comentários (`comentarios_modo`) NÃO é tocado aqui: ele vem do
      // metadata existente e só muda por `definirModoDeComentarios`.
      ...(pedido.escoposConcedidos ? { [CHAVE_DOS_ESCOPOS]: [...pedido.escoposConcedidos] } : {}),
    };
    if (existente) {
      const { error } = await db
        .from("channel_sessions")
        .update({
          meta_social_page_id: pagina.id,
          meta_social_token_encrypted: tokenCifrado,
          status: "STARTING",
          last_status_change_at: new Date().toISOString(),
          metadata,
        })
        .eq("organization_id", pedido.organizationId)
        .eq("id", existente.id);
      if (error) throw new ErroDaConexaoDireta("Não foi possível atualizar a conexão. Tente de novo.", 500, "internal_error");
      gravadas.push({ channelSessionId: existente.id, rede: alvo.rede, conta: alvo.conta, nome: alvo.nome, jaExistia: true });
      continue;
    }
    const { data, error } = await db
      .from("channel_sessions")
      .insert({
        organization_id: pedido.organizationId,
        provider: CHANNEL_PROVIDER_SOCIAL_DIRETO,
        meta_social_account_id: alvo.conta,
        meta_social_page_id: pagina.id,
        meta_social_token_encrypted: tokenCifrado,
        // Token próprio de caminho, como toda sessão: a entrada desta conexão é
        // o webhook ÚNICO da instalação, e este valor não é publicado em lugar
        // nenhum — existe porque a coluna o exige.
        webhook_path_token: randomBytes(24).toString("hex"),
        webhook_secret_encrypted: segredoCifrado,
        display_name: `${alvo.rede} · ${alvo.nome}`,
        status: "STARTING",
        metadata,
      })
      .select("id")
      .single();
    // Limite de canais do plano: sobe CRU para a rota dizer o número.
    if (lerLimiteEstourado(error)) throw error;
    if (error?.code === "23505") {
      throw new ErroDaConexaoDireta(
        "Esta conta acabou de ser conectada por outra pessoa. Atualize a lista.",
        409,
        "state_conflict",
      );
    }
    if (error || !data) throw new ErroDaConexaoDireta("Não foi possível criar a conexão. Tente de novo.", 500, "internal_error");
    gravadas.push({ channelSessionId: (data as { id: string }).id, rede: alvo.rede, conta: alvo.conta, nome: alvo.nome, jaExistia: false });
  }

  // A assinatura SUBSTITUI os campos: o `feed` (comentários da página) só
  // continua se a conexão do Facebook desta página está com os comentários
  // ligados — reconectar não pode desligá-los calado.
  const doFacebook = await sessaoPelaConta(db, pagina.id);
  const comComentariosDaPagina =
    doFacebook?.organizationId === pedido.organizationId &&
    doFacebook.rede === "facebook" &&
    lerModoDeComentarios(doFacebook.metadata) !== "off";
  try {
    await assinarAppNaPagina(pagina.id, pagina.token, pedido.appSecret, { comComentariosDaPagina });
  } catch (erro) {
    for (const g of gravadas) {
      await db
        .from("channel_sessions")
        .update({ status: "FAILED", status_reason: "assinatura_da_pagina_falhou" })
        .eq("organization_id", pedido.organizationId)
        .eq("id", g.channelSessionId);
    }
    throw new ErroDaConexaoDireta(
      erro instanceof ErroDaGraph
        ? erro.message
        : "A Meta não confirmou o recebimento das mensagens desta página. Tente conectar de novo.",
      502,
      "upstream_unavailable",
    );
  }

  const agora = new Date().toISOString();
  for (const g of gravadas) {
    await db
      .from("channel_sessions")
      .update({ status: "WORKING", status_reason: null, last_status_change_at: agora })
      .eq("organization_id", pedido.organizationId)
      .eq("id", g.channelSessionId);
  }
  return gravadas;
}

/** A chave, em `metadata`, das permissões concedidas no último login. */
export const CHAVE_DOS_ESCOPOS = "meta_escopos_concedidos";

export interface EstadoDosComentarios {
  modo: ModoDeComentarios;
  /**
   * A conexão tem as permissões de comentários? `false` também para conexão
   * feita antes de elas serem pedidas: ali elas nunca foram concedidas.
   */
  escopo_concedido: boolean;
  /** Dá para receber e responder comentário por esta conexão (as permissões da rede dela). */
  disponivel: boolean;
}

/**
 * O estado dos comentários de uma conexão — o que a tela e a API mostram. Pura.
 * As permissões conferidas são as da REDE da conexão (`ESCOPOS_DE_COMENTARIOS_POR_REDE`).
 */
export function estadoDosComentarios(sessao: Pick<SessaoDireta, "rede" | "metadata">): EstadoDosComentarios {
  const gravados = sessao.metadata[CHAVE_DOS_ESCOPOS];
  const concedidos = new Set(Array.isArray(gravados) ? gravados.filter((e) => typeof e === "string") : []);
  const escopo = ESCOPOS_DE_COMENTARIOS_POR_REDE[sessao.rede].every((e) => concedidos.has(e));
  return {
    modo: lerModoDeComentarios(sessao.metadata),
    escopo_concedido: escopo,
    disponivel: escopo,
  };
}

/**
 * Muda o modo de comentários de UMA conexão (Instagram ou página do Facebook).
 *
 * Só esta função escreve `comentarios_modo`: conectar e reautorizar preservam
 * o que estiver gravado. Quem chama é a rota, que confere o papel e audita.
 * Não exige as permissões de comentários: ligar `registrar` antes de
 * reautorizar não quebra nada — a Meta só não entrega o que não foi permitido.
 *
 * Na página do Facebook, ligar e desligar também mexe na ASSINATURA da página:
 * o campo `feed` entra quando o modo sai de `off` e sai quando volta a `off`
 * (`assinarAppNaPagina`). A ordem segue o lado seguro:
 *   - ligar: assina ANTES de gravar. A Meta recusando, o modo não muda e a
 *     frase dela volta (502) — gravar "ligado" sem receber nada enganaria;
 *   - desligar: grava `off` ANTES e desassina depois, como melhor esforço. Com
 *     `off` o comentário que ainda chegar é descartado, então a falha na Meta
 *     não reabre nada; ela só fica no log.
 * O Instagram não tem assinatura por conta: o campo é escolhido no painel do app.
 */
export async function definirModoDeComentarios(
  db: SupabaseClient,
  org: string,
  sessionId: string,
  modo: ModoDeComentarios,
  opcoes: { appSecret?: string | null } = {},
): Promise<{ anterior: ModoDeComentarios; atual: ModoDeComentarios }> {
  const { data, error } = await db
    .from("channel_sessions")
    .select(COLUNAS)
    .eq("organization_id", org)
    .eq("id", sessionId)
    .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new ErroDaConexaoDireta("Não foi possível ler a conexão.", 500, "internal_error");
  const sessao = data ? paraSessao(data as LinhaDaSessao) : null;
  if (!sessao) throw new ErroDaConexaoDireta("Conexão não encontrada.", 404, "not_found");
  const anterior = lerModoDeComentarios(sessao.metadata);
  if (anterior === modo) return { anterior, atual: modo };
  const muda = sessao.rede === "facebook" && (anterior === "off") !== (modo === "off");
  if (muda && modo !== "off") await assinarComentariosDaPagina(db, sessao, true, opcoes.appSecret ?? null);
  const { error: erroAoGravar } = await db
    .from("channel_sessions")
    .update({ metadata: { ...sessao.metadata, [CHAVE_DO_MODO_DE_COMENTARIOS]: modo } })
    .eq("organization_id", org)
    .eq("id", sessionId);
  if (erroAoGravar) {
    throw new ErroDaConexaoDireta("Não foi possível mudar o modo dos comentários. Tente de novo.", 500, "internal_error");
  }
  if (muda && modo === "off") {
    try {
      await assinarComentariosDaPagina(db, sessao, false, opcoes.appSecret ?? null);
    } catch (erro) {
      logger.warn("[meta-social] comentários da página desligados, mas o feed não saiu da assinatura", {
        organization_id: org,
        channel_session_id: sessionId,
        erro: erro instanceof Error ? erro.message : String(erro),
      });
    }
  }
  return { anterior, atual: modo };
}

/**
 * Refaz a assinatura da página da conexão do Facebook, com ou sem o `feed`.
 * Lança `ErroDaConexaoDireta` com a frase certa quando não dá.
 */
async function assinarComentariosDaPagina(
  db: SupabaseClient,
  sessao: SessaoDireta,
  comComentariosDaPagina: boolean,
  appSecret: string | null,
): Promise<void> {
  if (!appSecret) {
    throw new ErroDaConexaoDireta(
      "O app da Meta desta instalação ainda não está configurado. Quem administra a instalação precisa cadastrar o App ID e a chave secreta em Administração › API Oficial da Meta.",
      503,
      "meta_app_nao_configurado",
    );
  }
  const cred = await tokenDaSessao(db, sessao.organizationId, sessao.conta);
  if (!cred) {
    throw new ErroDaConexaoDireta(
      "Esta página está sem autorização da Meta. Reconecte em Conexões › Facebook / Instagram.",
      409,
      "canal_indisponivel",
    );
  }
  try {
    await assinarAppNaPagina(cred.pageId, cred.token, appSecret, { comComentariosDaPagina });
  } catch (erro) {
    throw new ErroDaConexaoDireta(
      erro instanceof ErroDaGraph
        ? erro.message
        : "A Meta não confirmou a assinatura dos comentários desta página. Tente de novo.",
      502,
      "upstream_unavailable",
    );
  }
}

/**
 * Desconecta UMA sessão: desassina a página (só quando nenhuma outra sessão
 * ativa da mesma página continua precisando dela), apaga o token e arquiva.
 *
 * A desassinatura é best-effort: token já revogado na Meta não pode impedir a
 * pessoa de tirar a conta do CRM. O que é obrigatório é apagar o token e
 * arquivar — isso é o que corta a entrada (o webhook só acha sessão ativa).
 */
export async function desconectarSessao(
  db: SupabaseClient,
  org: string,
  sessionId: string,
  appSecret: string | null,
): Promise<{ desassinada: "sim" | "outra_rede_ainda_usa" | "falhou" | "sem_token"; avisos: string }> {
  const { data, error } = await db
    .from("channel_sessions")
    .select("id, meta_social_page_id, meta_social_account_id, meta_social_token_encrypted")
    .eq("organization_id", org)
    .eq("id", sessionId)
    .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new ErroDaConexaoDireta("Não foi possível ler a conexão.", 500, "internal_error");
  if (!data) throw new ErroDaConexaoDireta("Conexão não encontrada.", 404, "not_found");
  const linha = data as {
    meta_social_page_id: string | null;
    meta_social_account_id: string;
    meta_social_token_encrypted: string | null;
  };
  const pageId = linha.meta_social_page_id ?? linha.meta_social_account_id;

  const desassinada = await desfazerNaMeta(db, org, sessionId, pageId, linha.meta_social_token_encrypted, appSecret);
  // A página continua assinada (o Instagram dela segue conectado), mas a
  // conexão do Facebook sai: o `feed` sai da assinatura junto, senão a página
  // continuaria mandando cada post e cada comentário para nada. Melhor esforço.
  if (desassinada === "outra_rede_ainda_usa" && linha.meta_social_account_id === pageId && appSecret) {
    try {
      const token = linha.meta_social_token_encrypted
        ? await decryptWebhookSecret(db, linha.meta_social_token_encrypted)
        : null;
      if (token) await assinarAppNaPagina(pageId, token, appSecret, { comComentariosDaPagina: false });
    } catch (erro) {
      logger.warn("[meta-social] a página segue assinada com o feed depois de desconectar o Facebook", {
        organization_id: org,
        channel_session_id: sessionId,
        erro: erro instanceof Error ? erro.message : String(erro),
      });
    }
  }

  const agora = new Date().toISOString();
  const { error: erroArquivo } = await db
    .from("channel_sessions")
    .update({
      archived_at: agora,
      status: "STOPPED",
      last_status_change_at: agora,
      meta_social_token_encrypted: null,
      webhook_path_token: randomBytes(24).toString("hex"),
    })
    .eq("organization_id", org)
    .eq("id", sessionId);
  if (erroArquivo) throw new ErroDaConexaoDireta("Não foi possível desconectar. Tente de novo.", 500, "internal_error");

  let avisos = "sem_mudanca";
  try {
    avisos = await resolverSaudeDaConexaoRemovida(db, { id: sessionId, organization_id: org, status: "STOPPED" });
  } catch (erro) {
    avisos = "falhou";
    logger.warn("[meta-social] avisos da conexão removida não fechados", {
      organization_id: org,
      channel_session_id: sessionId,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
  }
  await fecharAvisoDePausaDoCanalArquivado(db, { id: sessionId, organization_id: org });
  return { desassinada, avisos };
}

/**
 * Desassina o app na página — só quando esta é a ÚLTIMA sessão ativa daquela
 * página nesta organização (Instagram e Messenger da mesma página dividem a
 * mesma assinatura). Nunca lança.
 */
export async function desfazerNaMeta(
  db: SupabaseClient,
  org: string,
  sessionId: string,
  pageId: string,
  tokenCifrado: string | null,
  appSecret: string | null,
): Promise<"sim" | "outra_rede_ainda_usa" | "falhou" | "sem_token"> {
  const { data: irmas } = await db
    .from("channel_sessions")
    .select("id")
    .eq("organization_id", org)
    .eq("provider", CHANNEL_PROVIDER_SOCIAL_DIRETO)
    .eq("meta_social_page_id", pageId)
    .is("archived_at", null)
    .neq("id", sessionId);
  if (((irmas as { id: string }[] | null) ?? []).length > 0) return "outra_rede_ainda_usa";
  if (!tokenCifrado || !appSecret) return "sem_token";
  const token = await decryptWebhookSecret(db, tokenCifrado);
  if (!token) return "sem_token";
  try {
    await desassinarAppDaPagina(pageId, token, appSecret);
    return "sim";
  } catch (erro) {
    logger.warn("[meta-social] desassinatura da página falhou; a conexão sai do CRM assim mesmo", {
      organization_id: org,
      channel_session_id: sessionId,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
    return "falhou";
  }
}
