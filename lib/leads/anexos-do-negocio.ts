/**
 * O ANEXO DO NEGÓCIO — a regra, fora da rota.
 *
 * Duas portas anexam documento a um negócio: a tela
 * (`app/api/v1/leads/[id]/attachments`, upload por sessão de usuário) e o agente
 * (`lib/mcp/tools/anexos-do-negocio.ts`, token de API ou agente nativo, a partir
 * de uma mídia que já está no CRM). O token não entra na rota REST, então a
 * segunda porta precisa das MESMAS travas da primeira — e trava copiada é trava
 * que diverge: uma das portas passaria a aceitar um formato, um tamanho ou um
 * campo que a outra recusa.
 *
 * O que as duas fazem igual, e por isso mora aqui:
 *
 *  - o que é aceito (`MIMES_ACEITOS_NO_ANEXO`, `TAMANHO_MAXIMO_DO_ANEXO`);
 *  - onde o arquivo pode entrar: só num campo `file` do NEGÓCIO que o funil
 *    daquele lead declara (`campoDeArquivoDoNegocio`);
 *  - o caminho no Storage, sempre sob `<organização>/leads/<negócio>/`;
 *  - a linha em `crm_lead_attachments`, a auditoria e a linha na timeline.
 *
 * O arquivo chega como BYTES: a tela os lê do multipart, o agente os lê do
 * Storage do próprio CRM. Este módulo nunca busca nada na rede.
 *
 * ─── OS ANEXOS DE UM NEGÓCIO — LISTAR E LER (upstream #4544, item 2) ───────
 *
 * ─── O defeito que este arquivo fecha ───────────────────────────────────────
 *
 * `crm_propose_lead_fields_from_document` já aceitava `attachment_id`, mas um
 * agente que roda pelo MCP não tinha como DESCOBRIR esse id nem LER o conteúdo
 * do PDF. Na prática: a apólice estava anexada no card, e o card continuava sem
 * o número da apólice — o único jeito era uma pessoa abrir o arquivo e digitar.
 *
 * ─── Um só caminho de leitura de arquivo ────────────────────────────────────
 *
 * A leitura daqui NÃO abre caminho próprio. Ela repete, passo a passo, o que a
 * rota de mídia do anexo já faz (`app/api/v1/leads/[id]/attachments/[attachmentId]/media/route.ts`):
 *
 *   1. o negócio precisa existir na ORGANIZAÇÃO de quem pede (mesma query);
 *   2. a linha em `crm_lead_attachments` é buscada por id + negócio + organização;
 *   3. `isLeadAttachmentPathOwnedBy` (`lib/messaging/media/upload-validation.ts`)
 *      confere que o objeto mora sob `{org}/leads/{lead}/` — um `storage_path`
 *      adulterado não vira leitura de arquivo alheio;
 *   4. os bytes saem de `internal-media` por `extrairTextoDoArquivo`
 *      (`lib/ai/rag/ingest/documento.ts`), a MESMA extração do acervo de
 *      conhecimento: um único leitor de PDF no produto (pdfjs-dist), nunca dois.
 *
 * ─── Escopo ─────────────────────────────────────────────────────────────────
 *
 * Quem não vê o negócio não vê o anexo. Três cercas, todas no BANCO, nunca na
 * boa-fé do chamador: `organization_id` nas duas queries; o contato do turno
 * (quando o turno atende alguém, só o negócio DESSE contato); e a posse do
 * caminho no Storage. Id de outra empresa, de outro cliente ou inexistente
 * recebem a MESMA recusa — um uuid não vira oráculo de existência.
 *
 * ─── Teto ───────────────────────────────────────────────────────────────────
 *
 * O arquivo tem o teto do upload (`TETO_DE_BYTES_DO_ANEXO`, 50 MB: é o limite
 * que a rota de anexos já impõe, e uma linha acima disso é corrupção, não uso).
 * O TEXTO entregue tem `TETO_DE_CARACTERES_DO_ANEXO` (24 000 caracteres, a
 * mesma régua de `ler_documento`) e volta PARCIAL com o motivo escrito — corte
 * mudo faria o modelo afirmar o que só estaria no fim do documento.
 *
 * ─── Imagem e binário ───────────────────────────────────────────────────────
 *
 * Não devolve base64 e não transcreve imagem: um voucher de 3 MB em base64
 * custa mais token do que o turno inteiro e o MCP não tem caminho de visão. A
 * resposta traz `conteudo: null`, `legivel_como_texto: false`, o motivo em
 * português e `caminho_da_midia` (a rota autenticada que a pessoa abre) — quem
 * lê o resultado sabe que precisa de gente, em vez de receber string vazia.
 *
 * ─── O link curto (#4544, o que faltava) ────────────────────────────────────
 *
 * `caminho_da_midia` resolve para quem tem sessão no produto — o agente do MCP
 * não abre e não repassa: ele mandava "peça a uma pessoa", e para o voucher que
 * o cliente pediu isso é um beco. A leitura assina, então, uma URL de
 * `url_assinada` com validade de MINUTOS (`VALIDADE_DA_URL_ASSINADA_DO_ANEXO_S`,
 * 300 s): dá para terminar o turno e alguém clicar, e não existe link eterno
 * guardado em log, mensagem ou transcrição. A assinatura NÃO abre régua nova —
 * acontece DEPOIS das mesmas cercas da leitura (organização, negócio do turno,
 * posse do caminho), com o cliente admin, exatamente como a rota de mídia faz.
 */
import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolverExtensao, extrairTextoDoArquivo } from "@/lib/ai/rag/ingest/documento";
import type { Actor } from "@/lib/api/handlers/types";
import { audit } from "@/lib/audit";
import { EVENTO_ANEXO_ADICIONADO, emitirEventoDaSuperficie } from "@/lib/automation/eventos-de-saida";
import { caminhoDaMidiaDoAnexo } from "@/lib/kanban/anexos-no-card";
import { emitLeadActivity } from "@/lib/leads/activity-emitter";
import { camposDoFunil, escopoDoCampo } from "@/lib/leads/campos-do-funil";
import { settingsDoFunil } from "@/lib/leads/campos-exigidos";
import { isLeadAttachmentPathOwnedBy } from "@/lib/messaging/media/upload-validation";
import { MAX_MEDIA_BYTES, MAX_MEDIA_MB } from "@/lib/messaging/media/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
/** O bucket privado dos documentos do negócio. */
export const BUCKET_DOS_ANEXOS = "internal-media";

export const TAMANHO_MAXIMO_DO_ANEXO = MAX_MEDIA_BYTES; // 50 MB — o MESMO teto do bucket (`lib/messaging/media/types.ts`)

export const MIMES_ACEITOS_NO_ANEXO: ReadonlySet<string> = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/jpg",
]);

/** A validade do link assinado que abre o arquivo, em segundos. */
export const VALIDADE_DO_LINK_DO_ANEXO_S = 60;

export interface LeadAttachment {
  id: string;
  name: string;
  path: string;
  size: number;
  type: string;
  url: string;
  created_at?: string;
  uploaded_at?: string;
}

/** As colunas de `crm_lead_attachments` que a lista devolve. */
export const COLUNAS_DO_ANEXO = "id, file_name, storage_path, file_size, mime_type, created_at";

/** As mesmas, mais o campo do funil a que o arquivo pertence — o que a lista do agente devolve. */
export const COLUNAS_DO_ANEXO_COM_CAMPO = `${COLUNAS_DO_ANEXO}, field_key`;

export interface LinhaDoAnexo {
  id: string;
  file_name: string;
  storage_path: string;
  file_size: number | string;
  mime_type: string;
  created_at: string;
  /** Só vem quando a consulta pede `COLUNAS_DO_ANEXO_COM_CAMPO`. */
  field_key?: string;
}

export function nomeSeguroDoArquivo(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function serializarAnexo(row: LinhaDoAnexo, leadId: string): LeadAttachment {
  return {
    id: row.id,
    name: row.file_name,
    path: row.storage_path,
    size: Number(row.file_size) || 0,
    type: row.mime_type,
    url: `/api/v1/leads/${leadId}/attachments/${row.id}/media`,
    created_at: row.created_at,
    uploaded_at: row.created_at,
  };
}

/**
 * As extensões que o NOME do arquivo pode ter — as dos formatos aceitos.
 *
 * O tipo (MIME) é dito por quem envia, e o nome também: sem esta lista,
 * `foo.exe` declarado como `application/pdf` passava, e a extensão dele ia
 * para o caminho do objeto no Storage (revisão de 20/11, item 2.15). Nome SEM
 * extensão continua aceito — o objeto é guardado como `.bin`.
 */
export const EXTENSOES_ACEITAS_NO_ANEXO: ReadonlySet<string> = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "jfif",
  "webp",
]);

/** A extensão do nome, em minúsculas e sem o ponto; `null` quando o nome não tem. */
export function extensaoDoNome(nome: string): string | null {
  const limpo = nome.trim();
  const ponto = limpo.lastIndexOf(".");
  if (ponto < 0 || ponto === limpo.length - 1) return null;
  return limpo.slice(ponto + 1).toLowerCase();
}

/**
 * O nome do arquivo como vai para a AUDITORIA: o tamanho e a extensão, nunca o
 * texto. Nome de arquivo é escrito pelo cliente e costuma trazer dado dele
 * ("RG_Maria_Souza.pdf"); a auditoria guarda quem anexou, quando e de que
 * formato — o nome fica na linha do anexo e na timeline do negócio, que têm a
 * mesma proteção do resto do cadastro (revisão de 20/11, item 2.15).
 */
export function nomeDoArquivoParaAuditoria(nome: string): string {
  const extensao = extensaoDoNome(nome);
  const sufixo = extensao && EXTENSOES_ACEITAS_NO_ANEXO.has(extensao) ? `.${extensao}` : "";
  return `[${nome.length} caracteres]${sufixo}`;
}

/** Por que o arquivo não serve — antes de tocar o Storage. */
export type RecusaDoArquivo = "grande_demais" | "tipo_nao_aceito" | "extensao_nao_aceita";

export function recusaDoArquivo(arquivo: {
  tipo: string;
  tamanho: number;
  /** O nome com que o arquivo será gravado. Ausente = só tipo e tamanho são conferidos. */
  nome?: string | null;
}): RecusaDoArquivo | null {
  if (arquivo.tamanho > TAMANHO_MAXIMO_DO_ANEXO) return "grande_demais";
  if (!MIMES_ACEITOS_NO_ANEXO.has(arquivo.tipo.toLowerCase())) return "tipo_nao_aceito";
  if (arquivo.nome) {
    const extensao = extensaoDoNome(arquivo.nome);
    if (extensao !== null && !EXTENSOES_ACEITAS_NO_ANEXO.has(extensao)) return "extensao_nao_aceita";
  }
  return null;
}

/** Um campo `file` do negócio, como o funil o declara. */
export interface CampoDeArquivo {
  key: string;
  label?: string;
}

/** Os campos `file` do NEGÓCIO que o funil declara (arquivo de contato fica de fora). */
export async function camposDeArquivoDoNegocio(
  supabase: SupabaseClient,
  pipelineId: string,
  /** Fonte confiável: no ramo do token o cliente é service role e a RLS não filtra o funil. */
  organizationId: string,
): Promise<CampoDeArquivo[]> {
  const settings = await settingsDoFunil(supabase, pipelineId, organizationId);
  return camposDoFunil(settings as Record<string, unknown> | null)
    .filter((c) => c.type === "file" && escopoDoCampo(c) === "negocio")
    .map((c) => ({ key: c.key, ...(c.label ? { label: c.label } : {}) }));
}

/** Só se anexa a um campo `file` do NEGÓCIO que o funil deste lead declara. */
export async function campoDeArquivoDoNegocio(
  supabase: SupabaseClient,
  pipelineId: string,
  organizationId: string,
  fieldKey: string,
): Promise<CampoDeArquivo | null> {
  const campos = await camposDeArquivoDoNegocio(supabase, pipelineId, organizationId);
  return campos.find((c) => c.key === fieldKey) ?? null;
}

export interface AuditoriaDoAnexo {
  actorUserId: string | null;
  actorApiTokenId?: string | null;
  requestId: string;
  metadata?: Record<string, unknown>;
}

export type DesfechoDoAnexo =
  | { ok: true; anexo: LinhaDoAnexo }
  | { ok: false; recusa: "falha_no_armazenamento" | "falha_no_registro" };

/**
 * Sobe os bytes e grava a linha do anexo.
 *
 * Quem chama já conferiu o negócio (organização de fonte confiável), o campo
 * (`campoDeArquivoDoNegocio`) e o arquivo (`recusaDoArquivo`). Aqui só a
 * escrita: Storage primeiro, tabela depois, e o arquivo é removido se a linha
 * não entrar — para não sobrar objeto que nenhuma lista alcança.
 */
export async function gravarAnexoDoNegocio(entrada: {
  /** Sessão (RLS) ou admin: a linha leva a organização nos dois casos. */
  supabase: SupabaseClient;
  /** Service role — o Storage do bucket privado só aceita escrita por ele. */
  admin: SupabaseClient;
  organizationId: string;
  /** O id do negócio COMO O BANCO O DEVOLVE (minúsculo): o caminho confere contra ele. */
  leadId: string;
  /**
   * O contato do negócio. Vai para `crm_lead_activities.contact_id`: é por ele
   * que o histórico do contato é apagado junto com o contato (LGPD, migration 9466).
   */
  contactId: string | null;
  campo: CampoDeArquivo;
  arquivo: { nome: string; tipo: string; tamanho: number; bytes: Uint8Array };
  /** `crm_lead_attachments.created_by` (FK para `auth.users`): `null` quando não foi uma pessoa. */
  criadoPor: string | null;
  ator: Actor;
  auditoria: AuditoriaDoAnexo;
  /** Somado ao `payload` da linha da timeline (ex.: de qual mensagem veio). */
  origem?: Record<string, unknown>;
}): Promise<DesfechoDoAnexo> {
  const { supabase, admin, organizationId, leadId, campo, arquivo, auditoria } = entrada;
  const fieldKey = campo.key;

  const safeName = nomeSeguroDoArquivo(arquivo.nome);
  const attachmentId = randomUUID();
  const ext = safeName.includes(".") ? safeName.split(".").pop() : "bin";
  const storagePath = `${organizationId}/leads/${leadId}/${fieldKey}/${attachmentId}.${ext}`;

  const { error: uploadError } = await admin.storage
    .from(BUCKET_DOS_ANEXOS)
    .upload(storagePath, arquivo.bytes, { contentType: arquivo.tipo, upsert: false });

  if (uploadError) {
    logger.error("[leads/attachments] upload falhou", {
      detalhe: uploadError.message,
      requestId: auditoria.requestId,
    });
    return { ok: false, recusa: "falha_no_armazenamento" };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("crm_lead_attachments")
    .insert({
      id: attachmentId,
      organization_id: organizationId,
      lead_id: leadId,
      field_key: fieldKey,
      file_name: arquivo.nome,
      file_size: arquivo.tamanho,
      mime_type: arquivo.tipo,
      storage_path: storagePath,
      created_by: entrada.criadoPor,
    })
    .select(COLUNAS_DO_ANEXO)
    .single();

  if (insertError || !inserted) {
    logger.error("[leads/attachments] insert falhou", {
      detalhe: insertError?.message,
      requestId: auditoria.requestId,
    });
    // Tenta limpar o arquivo enviado para não deixar lixo no Storage
    await admin.storage.from(BUCKET_DOS_ANEXOS).remove([storagePath]).catch(() => null);
    return { ok: false, recusa: "falha_no_registro" };
  }

  await audit({
    action: "lead.attachment_uploaded",
    organizationId,
    actorUserId: auditoria.actorUserId,
    actorApiTokenId: auditoria.actorApiTokenId ?? null,
    resourceType: "crm_leads",
    resourceId: leadId,
    metadata: {
      attachment_id: attachmentId,
      field_key: fieldKey,
      // Nunca o nome cru: ver `nomeDoArquivoParaAuditoria`.
      file_name: nomeDoArquivoParaAuditoria(arquivo.nome),
      file_size: arquivo.tamanho,
      mime_type: arquivo.tipo,
      ...auditoria.metadata,
    },
    requestId: auditoria.requestId,
  });

  // A LINHA DO TEMPO (#3316): sem ela, o documento existe no card e some da
  // história do negócio — quem abre o card uma semana depois não vê quando o
  // voucher chegou nem que arquivo sustenta a proposta que a IA leu dele.
  // Fire-and-forget como todo emissor: a timeline não derruba o upload que ela
  // descreve. O payload é NOME e TIPO do arquivo — nunca o conteúdo.
  void emitLeadActivity(supabase, {
    organizationId,
    leadId,
    contactId: entrada.contactId,
    type: "document_attached",
    sourceModule: "leads/attachments",
    sourceId: attachmentId,
    actor: entrada.ator,
    reason: `Documento anexado ao campo ${campo.label ?? fieldKey}`,
    payload: {
      field_key: fieldKey,
      file_name: arquivo.nome,
      mime_type: arquivo.tipo,
      ...entrada.origem,
    },
  }).catch(() => null);

  // O evento para sistemas de fora: nome, tipo e tamanho do arquivo, nunca o
  // conteúdo nem link (o link assinado vence em segundos; quem quer baixar
  // pede por `crm_list_lead_attachments`).
  await emitirEventoDaSuperficie(supabase, {
    tipo: EVENTO_ANEXO_ADICIONADO,
    organizationId,
    entidadeId: leadId,
    payload: {
      lead_id: leadId,
      attachment_id: attachmentId,
      field_key: fieldKey,
      file_name: arquivo.nome,
      mime_type: arquivo.tipo,
      file_size: arquivo.tamanho,
    },
    requestId: auditoria.requestId,
  });

  return { ok: true, anexo: inserted as LinhaDoAnexo };
}

/** O bucket onde o anexo de campo do negócio mora (o mesmo do upload). */
export const BUCKET_DO_ANEXO_DO_NEGOCIO = "internal-media";

/** O teto de BYTES do arquivo — o MESMO da rota de anexos, sem cópia do número. */
export const TETO_DE_BYTES_DO_ANEXO = TAMANHO_MAXIMO_DO_ANEXO;

/**
 * O teto de caracteres entregues por leitura — a MESMA régua de
 * `TETO_DE_CARACTERES_DO_DOCUMENTO` (`lib/agent-engine/agent/ler-documento.ts`):
 * ~6,8k tokens. Uma apólice de 40 páginas não cabe num turno de atendimento; o
 * que passa disso volta parcial e dizendo por quê.
 */
export const TETO_DE_CARACTERES_DO_ANEXO = 24_000;

/**
 * A validade da URL ASSINADA que a leitura devolve — cinco minutos, e não os
 * 60 s da rota de mídia: aquela é um 302 consumido na hora, esta atravessa o
 * resto do turno do agente e o clique de quem recebe o link. Curta o bastante
 * para não virar link permanente guardado em log, mensagem ou transcrição.
 *
 * O TTL é o MESMO nos testes e na descrição da ferramenta (que o modelo lê):
 * um número escrito à mão em dois lugares divergiria no primeiro ajuste.
 */
export const VALIDADE_DA_URL_ASSINADA_DO_ANEXO_S = 5 * 60;

/**
 * A linha de `crm_lead_attachments` como a listagem e a leitura DO AGENTE
 * precisam dela. Nome próprio porque `LinhaDoAnexo` (exportada acima) é a da
 * rota e do upload, com outro formato.
 */
interface LinhaDoAnexoDoAgente {
  id: string;
  lead_id: string;
  field_key: string | null;
  file_name: string;
  file_size: number | string | null;
  mime_type: string | null;
  created_at: string | null;
  storage_path?: string | null;
}

/** O anexo como o agente vê na listagem. */
export interface AnexoDoNegocio {
  id: string;
  lead_id: string;
  /** O campo `file` do funil onde o arquivo foi anexado (a chave, não o rótulo). */
  campo: string | null;
  nome: string;
  /** MIME gravado no upload (`application/pdf`, `image/jpeg`…). */
  tipo: string;
  tamanho_bytes: number;
  criado_em: string | null;
  /** A rota autenticada do arquivo — o mesmo link que o card usa. */
  caminho_da_midia: string;
}

/** O anexo lido: a listagem + o texto extraído (ou o motivo de não haver texto). */
export interface AnexoLido extends AnexoDoNegocio {
  /** Texto legível do documento; `null` quando é imagem/binário ou não há texto. */
  conteudo: string | null;
  /** A leitura NÃO cobriu o documento inteiro. */
  truncado: boolean;
  /** Por que não há texto (ou por que está incompleto). `null` = inteiro. */
  motivo: string | null;
  /** `true` só quando `conteudo` traz texto extraído de verdade. */
  legivel_como_texto: boolean;
  /**
   * URL ASSINADA do arquivo, de vida curta (`VALIDADE_DA_URL_ASSINADA_DO_ANEXO_S`)
   * — é o que o agente consegue repassar para uma pessoa abrir. `null` quando o
   * Storage não assinou: o anexo continua legível pelo texto, sem link.
   */
  url_assinada: string | null;
  /** Quando a URL acima expira (ISO). `null` junto com `url_assinada: null`. */
  url_expira_em: string | null;
}

export type CodigoDeRecusaDeAnexo =
  | "negocio_nao_encontrado"
  | "negocio_fora_da_conversa"
  | "anexo_nao_encontrado"
  | "anexo_grande_demais"
  | "internal_error";

export interface RecusaDeAnexo {
  ok: false;
  erro: {
    codigo: CodigoDeRecusaDeAnexo;
    /** Frase de gente — é o que o modelo lê e repete para o cliente. */
    mensagem: string;
  };
}

export type ListaDeAnexos = { ok: true; anexos: AnexoDoNegocio[] };
export type LeituraDeAnexo = { ok: true; anexo: AnexoLido };

export interface EscopoDoNegocio {
  organizationId: string;
  leadId: string;
  /**
   * O contato que o turno atende. Ausente nos ingressos de fora do turno (rota
   * MCP externa, automação) — e a ausência não amplia nada: a organização
   * continua valendo. Presente, só o negócio DESTE contato é visível.
   */
  contatoDoTurno?: string | null;
}

/**
 * A recusa de negócio é UMA só: inexistente, de outra organização ou de outro
 * cliente do turno respondem igual. Distinguir transformaria a ferramenta num
 * verificador de uuids.
 */
const NEGOCIO_INVISIVEL: RecusaDeAnexo = {
  ok: false,
  erro: {
    codigo: "negocio_nao_encontrado",
    mensagem:
      "não encontrei esse negócio nesta conta — confira o id do negócio; " +
      "não cite nem abra nada por um id que não veio da listagem.",
  },
};

const ANEXO_INVISIVEL: RecusaDeAnexo = {
  ok: false,
  erro: {
    codigo: "anexo_nao_encontrado",
    mensagem:
      "não há anexo com esse id neste negócio — use o id que a listagem de anexos devolveu.",
  },
};

const FORA_DA_CONVERSA: RecusaDeAnexo = {
  ok: false,
  erro: {
    codigo: "negocio_fora_da_conversa",
    mensagem:
      "esta conversa é com outra pessoa — um negócio que não é deste cliente não é seu para ver; " +
      "siga a conversa com quem está falando.",
  },
};

const FALHA_INTERNA: RecusaDeAnexo = {
  ok: false,
  erro: {
    codigo: "internal_error",
    mensagem: "não consegui ler os anexos deste negócio agora — siga com o que você já sabe e não invente.",
  },
};

/**
 * O negócio existe, é da organização de quem pede e está no escopo do turno?
 * A query é a MESMA da rota de mídia (`select id`, `id`, `organization_id`).
 */
async function negocioVisivel(
  db: SupabaseClient,
  escopo: EscopoDoNegocio,
): Promise<RecusaDeAnexo | null> {
  const { data: lead, error } = await db
    .from("crm_leads")
    .select("id, contact_id")
    .eq("id", escopo.leadId)
    .eq("organization_id", escopo.organizationId)
    .maybeSingle();

  if (error) {
    logger.error("[anexos-do-negocio] erro ao buscar negócio", {
      erro: error.message,
      lead_id: escopo.leadId,
    });
    return FALHA_INTERNA;
  }
  if (!lead) return NEGOCIO_INVISIVEL;

  const contato = (lead as { contact_id?: string | null }).contact_id ?? null;
  if (escopo.contatoDoTurno && contato !== escopo.contatoDoTurno) return FORA_DA_CONVERSA;

  return null;
}

function paraAnexo(row: LinhaDoAnexoDoAgente, leadId: string): AnexoDoNegocio {
  return {
    id: row.id,
    lead_id: row.lead_id,
    campo: row.field_key ?? null,
    nome: row.file_name,
    tipo: row.mime_type ?? "",
    tamanho_bytes: Number(row.file_size) || 0,
    criado_em: row.created_at ?? null,
    caminho_da_midia: caminhoDaMidiaDoAnexo(leadId, row.id),
  };
}

/** Os anexos de um negócio, do mais antigo ao mais novo. Quem chama já conferiu o negócio. */
async function listarLinhasDosAnexos(
  supabase: SupabaseClient,
  organizationId: string,
  leadId: string,
  fieldKey?: string | null,
  colunas: string = COLUNAS_DO_ANEXO,
): Promise<{ ok: true; linhas: LinhaDoAnexo[] } | { ok: false; erro: string }> {
  let query = supabase
    .from("crm_lead_attachments")
    .select(colunas)
    .eq("lead_id", leadId)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: true });

  if (fieldKey) {
    query = query.eq("field_key", fieldKey);
  }

  const { data: rows, error } = await query;
  if (error) return { ok: false, erro: error.message };
  return { ok: true, linhas: (rows ?? []) as unknown as LinhaDoAnexo[] };
}

/**
 * LISTA os anexos do negócio — id, nome, tipo, tamanho e data, na ordem em que
 * foram anexados (a mesma da rota e do card). `campo` filtra pelo campo `file`
 * do funil, como a rota faz com `field_key`.
 */
async function listarAnexosParaOAgente(
  db: SupabaseClient,
  escopo: EscopoDoNegocio & { campo?: string | null },
): Promise<ListaDeAnexos | RecusaDeAnexo> {
  const recusa = await negocioVisivel(db, escopo);
  if (recusa) return recusa;

  let query = db
    .from("crm_lead_attachments")
    .select("id, lead_id, field_key, file_name, file_size, mime_type, created_at")
    .eq("lead_id", escopo.leadId)
    .eq("organization_id", escopo.organizationId)
    .order("created_at", { ascending: true });

  if (escopo.campo) query = query.eq("field_key", escopo.campo);

  const { data: rows, error } = await query;
  if (error) {
    logger.error("[anexos-do-negocio] erro ao listar anexos", {
      erro: error.message,
      lead_id: escopo.leadId,
    });
    return FALHA_INTERNA;
  }

  return {
    ok: true,
    anexos: ((rows ?? []) as LinhaDoAnexoDoAgente[]).map((r) => paraAnexo(r, escopo.leadId)),
  };
}

/**
 * LISTAR — duas portas com o MESMO nome, porque os dois lados do merge com o
 * upstream (1.141) criaram este arquivo e cada um chama a sua forma:
 *
 *  - `(supabase, organizationId, leadId, fieldKey?, colunas?)` — a forma da ROTA
 *    e do anexo por agente do ArvisX: devolve as LINHAS cruas; quem chama já
 *    conferiu o negócio.
 *  - `(db, escopo)` — a forma do upstream (#4544): confere o negócio (organização
 *    e contato do turno) e devolve o anexo pronto para o agente, ou a recusa.
 *
 * As assinaturas não se confundem: a segunda recebe um OBJETO onde a primeira
 * recebe a organização (texto).
 */
export async function listarAnexosDoNegocio(
  supabase: SupabaseClient,
  organizationId: string,
  leadId: string,
  fieldKey?: string | null,
  colunas?: string,
): Promise<{ ok: true; linhas: LinhaDoAnexo[] } | { ok: false; erro: string }>;
export async function listarAnexosDoNegocio(
  db: SupabaseClient,
  escopo: EscopoDoNegocio & { campo?: string | null },
): Promise<ListaDeAnexos | RecusaDeAnexo>;
export async function listarAnexosDoNegocio(
  db: SupabaseClient,
  orgOuEscopo: string | (EscopoDoNegocio & { campo?: string | null }),
  leadId?: string,
  fieldKey?: string | null,
  colunas: string = COLUNAS_DO_ANEXO,
): Promise<
  | { ok: true; linhas: LinhaDoAnexo[] }
  | { ok: false; erro: string }
  | ListaDeAnexos
  | RecusaDeAnexo
> {
  if (typeof orgOuEscopo === "string") {
    return listarLinhasDosAnexos(db, orgOuEscopo, leadId ?? "", fieldKey, colunas);
  }
  return listarAnexosParaOAgente(db, orgOuEscopo);
}

/** O bucket das mídias de conversa — de onde o agente pode trazer um arquivo já recebido. */
export const BUCKET_DAS_MIDIAS_DE_CONVERSA = "whatsapp-media";

/** Os buckets do próprio CRM de onde um anexo pode ser copiado. Nenhum outro. */
const BUCKETS_DE_ORIGEM: ReadonlySet<string> = new Set([
  BUCKET_DAS_MIDIAS_DE_CONVERSA,
  BUCKET_DOS_ANEXOS,
]);

/**
 * Lê uma URL ASSINADA DO PRÓPRIO CRM e devolve QUAL objeto ela aponta — sem
 * nunca buscar a URL.
 *
 * ⚠️ Esta função é a trava contra SSRF do anexo por agente. O agente entrega um
 * texto; se o servidor fizesse `fetch` dele, o texto escolheria para onde o
 * servidor liga (metadados da nuvem, serviço interno, outra máquina da rede).
 * Aqui a URL é só LIDA: confere-se que o host é o do Storage desta instalação,
 * que o caminho é o de um objeto assinado, que o bucket é um dos dois do CRM e
 * que o objeto mora sob o prefixo da organização do token. Quem baixa depois é
 * o cliente do Storage, pelo par (bucket, caminho) — a URL não é usada de novo,
 * e o token dela não é conferido nem necessário.
 *
 * Devolve `null` para qualquer coisa fora disso; quem chama recusa.
 */
export function objetoDaUrlAssinada(
  url: string,
  baseDoStorage: string | undefined,
  organizationId: string,
): { bucket: string; caminho: string } | null {
  if (!baseDoStorage) return null;
  let alvo: URL;
  let base: URL;
  try {
    alvo = new URL(url);
    base = new URL(baseDoStorage);
  } catch {
    return null;
  }
  if (alvo.protocol !== "https:" && alvo.protocol !== "http:") return null;
  if (alvo.protocol !== base.protocol || alvo.host !== base.host) return null;
  if (alvo.username || alvo.password) return null;

  const prefixo = "/storage/v1/object/sign/";
  if (!alvo.pathname.startsWith(prefixo)) return null;
  const resto = alvo.pathname.slice(prefixo.length);
  const barra = resto.indexOf("/");
  if (barra <= 0) return null;

  const bucket = resto.slice(0, barra);
  if (!BUCKETS_DE_ORIGEM.has(bucket)) return null;

  let caminho: string;
  try {
    caminho = decodeURIComponent(resto.slice(barra + 1));
  } catch {
    return null;
  }
  // A mesma régua de `isMediaPathInOrganization`: primeiro segmento = a
  // organização, e nenhum segmento vazio, `.` ou `..` depois de decodificar.
  const segmentos = caminho.split("/");
  if (segmentos.length < 2 || segmentos[0] !== organizationId) return null;
  if (/[%\?#\p{Cc}]/u.test(caminho)) return null;
  if (segmentos.some((s) => s === "" || s === "." || s === "..")) return null;

  return { bucket, caminho };
}

export interface DependenciasDaLeituraDeAnexo {
  /** Injeção para teste: a extração real fala com o Storage. */
  extrair?: typeof extrairTextoDoArquivo;
  /** Injeção para teste: assinatura da URL curta (o padrão fala com o Storage). */
  assinar?: (caminho: string, validadeEmSegundos: number) => Promise<string | null>;
  /** Injeção para teste: o instante do cálculo de `url_expira_em`. */
  agora?: () => number;
}

/**
 * A assinatura REAL do link — cliente admin, como a rota de mídia faz. O
 * caminho já passou pela posse (`isLeadAttachmentPathOwnedBy`) antes daqui:
 * esta função não decide nada sobre autorização, só assina o que foi autorizado.
 */
async function assinarNoStorage(caminho: string, validadeEmSegundos: number): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .storage.from(BUCKET_DO_ANEXO_DO_NEGOCIO)
    .createSignedUrl(caminho, validadeEmSegundos);

  if (error || !data?.signedUrl) {
    // Sem link NÃO é recusa da leitura: o texto (quando há) continua valendo.
    logger.warn("[anexos-do-negocio] Storage não assinou a URL do anexo", {
      erro: error?.message ?? "sem signedUrl",
    });
    return null;
  }
  return data.signedUrl;
}

/** O par `url_assinada` / `url_expira_em` — os dois sempre andam juntos. */
async function linkCurtoDoAnexo(
  caminho: string,
  deps: DependenciasDaLeituraDeAnexo,
): Promise<{ url_assinada: string | null; url_expira_em: string | null }> {
  const assinar = deps.assinar ?? assinarNoStorage;
  const agora = deps.agora ?? Date.now;

  try {
    const url = await assinar(caminho, VALIDADE_DA_URL_ASSINADA_DO_ANEXO_S);
    if (!url) return { url_assinada: null, url_expira_em: null };
    return {
      url_assinada: url,
      url_expira_em: new Date(agora() + VALIDADE_DA_URL_ASSINADA_DO_ANEXO_S * 1000).toISOString(),
    };
  } catch (err) {
    logger.warn("[anexos-do-negocio] falha ao assinar a URL do anexo", {
      erro: err instanceof Error ? err.message : "erro desconhecido",
    });
    return { url_assinada: null, url_expira_em: null };
  }
}

/**
 * LÊ um anexo do negócio pelo id — o texto do documento quando ele é documento.
 *
 * A ordem das recusas é a da rota de mídia e não é arbitrária: primeiro o
 * NEGÓCIO (organização + escopo do turno), depois a LINHA do anexo presa ao
 * negócio e à organização, depois a POSSE do caminho. Só então o Storage é
 * tocado — nenhum byte sai antes das três cercas.
 */
export async function lerAnexoDoNegocio(
  db: SupabaseClient,
  escopo: EscopoDoNegocio & { attachmentId: string },
  deps: DependenciasDaLeituraDeAnexo = {},
): Promise<LeituraDeAnexo | RecusaDeAnexo> {
  const recusa = await negocioVisivel(db, escopo);
  if (recusa) return recusa;

  // Id do anexo, do negócio e da organização na MESMA cláusula: um id válido de
  // outro negócio não é encontrado aqui, então não vira oráculo nem vazamento.
  const { data: row, error } = await db
    .from("crm_lead_attachments")
    .select("id, lead_id, field_key, file_name, file_size, mime_type, created_at, storage_path")
    .eq("id", escopo.attachmentId)
    .eq("lead_id", escopo.leadId)
    .eq("organization_id", escopo.organizationId)
    .maybeSingle();

  if (error) {
    logger.error("[anexos-do-negocio] erro ao buscar anexo", {
      erro: error.message,
      attachment_id: escopo.attachmentId,
    });
    return FALHA_INTERNA;
  }
  if (!row) return ANEXO_INVISIVEL;

  const linha = row as LinhaDoAnexoDoAgente;
  const anexo = paraAnexo(linha, escopo.leadId);

  // A posse do caminho é a mesma cerca da rota de mídia: o objeto tem de morar
  // sob `{org}/leads/{lead}/`. Caminho adulterado responde como inexistente.
  if (
    !linha.storage_path ||
    !isLeadAttachmentPathOwnedBy(linha.storage_path, escopo.organizationId, escopo.leadId)
  ) {
    logger.warn("[anexos-do-negocio] caminho fora do negócio; nada lido", {
      attachment_id: escopo.attachmentId,
    });
    return ANEXO_INVISIVEL;
  }

  if (anexo.tamanho_bytes > TETO_DE_BYTES_DO_ANEXO) {
    return {
      ok: false,
      erro: {
        codigo: "anexo_grande_demais",
        mensagem:
          `este anexo tem ${anexo.tamanho_bytes} bytes e o limite de leitura é ` +
          `${TETO_DE_BYTES_DO_ANEXO} (${MAX_MEDIA_MB} MB) — peça para anexarem uma versão menor.`,
      },
    };
  }

  // O link curto sai DEPOIS das três cercas — assinar não é uma quarta régua de
  // autorização, é o mesmo arquivo já autorizado virando algo que o agente
  // consegue entregar. Sem assinatura, o anexo continua vindo pelo texto, com
  // `url_assinada: null`: o link é conveniência, nunca condição da leitura.
  const link = await linkCurtoDoAnexo(linha.storage_path, deps);

  // Imagem/binário: a MESMA régua de extensões do acervo decide o que é texto.
  if (resolverExtensao(anexo.nome, anexo.tipo) === null) {
    return {
      ok: true,
      anexo: {
        ...anexo,
        ...link,
        conteudo: null,
        truncado: false,
        legivel_como_texto: false,
        motivo:
          "este anexo é imagem ou binário — não transcrevo imagem aqui. " +
          (link.url_assinada
            ? `O arquivo está no negócio: url_assinada é o link do próprio documento e expira em ` +
              `${VALIDADE_DA_URL_ASSINADA_DO_ANEXO_S / 60} minutos — mande esse link a uma pessoa e ` +
              "use só o que ela confirmar; não invente o conteúdo."
            : "Peça a uma pessoa para abrir pelo caminho_da_midia e digite apenas o que ela confirmar; " +
              "não invente o conteúdo."),
      },
    };
  }

  const extrair = deps.extrair ?? extrairTextoDoArquivo;

  let texto: string;
  try {
    ({ texto } = await extrair(linha.storage_path, anexo.tipo || undefined, {
      bucket: BUCKET_DO_ANEXO_DO_NEGOCIO,
    }));
  } catch (err) {
    const motivo =
      err instanceof Error && err.message !== ""
        ? err.message
        : "não consegui abrir este arquivo — o conteúdo dele não foi lido.";
    return {
      ok: true,
      anexo: { ...anexo, ...link, conteudo: null, truncado: false, legivel_como_texto: false, motivo },
    };
  }

  const limpo = texto.trim();
  if (limpo === "") {
    return {
      ok: true,
      anexo: {
        ...anexo,
        ...link,
        conteudo: null,
        truncado: false,
        legivel_como_texto: false,
        motivo:
          "o documento abriu e não tem texto legível (é digitalizado como imagem?) — " +
          "não afirme nada sobre o conteúdo dele.",
      },
    };
  }

  if (limpo.length > TETO_DE_CARACTERES_DO_ANEXO) {
    return {
      ok: true,
      anexo: {
        ...anexo,
        ...link,
        conteudo: limpo.slice(0, TETO_DE_CARACTERES_DO_ANEXO),
        truncado: true,
        legivel_como_texto: true,
        motivo:
          `o documento tem ${limpo.length} caracteres e a leitura entregou os primeiros ` +
          `${TETO_DE_CARACTERES_DO_ANEXO}; o restante não foi lido — não afirme o que só estaria lá.`,
      },
    };
  }

  return {
    ok: true,
    anexo: { ...anexo, ...link, conteudo: limpo, truncado: false, legivel_como_texto: true, motivo: null },
  };
}
