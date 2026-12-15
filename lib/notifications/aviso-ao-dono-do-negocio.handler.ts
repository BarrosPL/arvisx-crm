/**
 * AVISO AO DONO DO NEGÓCIO — o cliente escreveu numa conversa SEM ATENDENTE.
 *
 * A conversa mostra o dono do negócio aberto como responsável (9846), mas
 * mostrar não é avisar: com a IA (ou um agente externo) respondendo, o dono só
 * descobria que o cliente falou quando abria a caixa. Aqui ele recebe UM aviso
 * na Central, pessoal (`para_user_id`), com o botão "Abrir conversa".
 *
 * ─── Só dentro do CRM ───────────────────────────────────────────────────────
 *
 * O kind `mensagem_sem_atendente` não está em `somDoAviso`
 * (`./sons-da-org.ts`): o `central.aviso_criado` que o insert dispara não vira
 * push no celular nem toca som. Nada sai para o WhatsApp. O aviso aparece no
 * sino e na lista da Central só para o dono.
 *
 * ─── Quando avisa ───────────────────────────────────────────────────────────
 *
 * 1. a conversa existe, é 1:1 e está SEM atendente (`assigned_to_user_id`
 *    nulo) — conversa assumida é de quem assumiu, e o aviso de mensagem dele já
 *    existe (`destinatarios-da-mensagem.ts`, regra 1);
 * 2. o contato não é pessoal;
 * 3. o contato tem negócio ABERTO com dono pessoa (`owner_user_id`), e o dono
 *    ainda é membro da organização com papel que atende (`donoQualificado`).
 *    Mais de um dono: cada um recebe o seu (mesma régua de
 *    `responsaveisDaConversa`: não há critério honesto para escolher um).
 *
 * Não depende de a IA estar atendendo: o objetivo é justamente o dono saber
 * que o cliente falou enquanto a IA conversa. Por isso a trava abaixo.
 *
 * ─── A trava anti-spam ──────────────────────────────────────────────────────
 *
 * Por (conversa, dono):
 *   - no máximo UM aviso aberto — enquanto ele não for resolvido, mensagens
 *     novas não geram outro (o índice parcial da 9847 fecha a corrida);
 *   - e nenhum aviso novo antes de `INTERVALO_MINIMO_MS` (1 hora) desde o
 *     anterior, mesmo que ele já tenha sido resolvido. Um cliente que manda dez
 *     mensagens em sequência gera um aviso; quem resolve o aviso e o cliente
 *     volta a escrever 5 minutos depois não é chamado de novo.
 *
 * A decisão é PURA (`decidirAvisoAoDono`); o handler só lê os fatos.
 *
 * ─── Organização em toda leitura ────────────────────────────────────────────
 *
 * O client é service-role e ignora RLS: `organization_id` junto em TODO `.eq`.
 */
import { donoQualificado } from "@/lib/carteira/dono";
import { canalDoEventoDesativado } from "@/lib/channels/desativado";
import type { EventHandler, EventRow, HandlerResult } from "@/lib/event-log/dispatcher";
import { traduzir } from "@/lib/i18n/dicionario";
import { normalizarIdioma, type Idioma } from "@/lib/i18n/idiomas";
import { createAdminClient } from "@/lib/supabase/admin";

export const AVISO_AO_DONO_KEY = "central.aviso-ao-dono-do-negocio";
export const KIND_DO_AVISO = "mensagem_sem_atendente";
/** Intervalo mínimo entre dois avisos da MESMA conversa para o MESMO dono. */
export const INTERVALO_MINIMO_MS = 60 * 60 * 1000;

export const TITULO_DO_AVISO = "Cliente do seu negócio escreveu e ninguém assumiu a conversa";
export const CORPO_DO_AVISO =
  "Você é o responsável pelo negócio deste cliente. Novas mensagens desta conversa não geram outro aviso enquanto este estiver aberto, nem antes de 1 hora.";

export interface AvisoAnterior {
  para_user_id: string;
  status: string;
  created_at: string;
}

export type DecisaoDoAvisoAoDono =
  | { avisar: string[] }
  | { pular: "conversa_em_grupo" | "com_atendente" | "contato_pessoal" | "sem_dono" | "ja_avisado" };

/**
 * A regra inteira, sem banco. `donos` já chega filtrado por `donoQualificado`.
 * `anteriores` são os avisos deste kind para esta conversa (qualquer status).
 */
export function decidirAvisoAoDono(entrada: {
  isGroup: boolean;
  atendenteId: string | null;
  contatoPessoal: boolean;
  donos: readonly string[];
  anteriores: readonly AvisoAnterior[];
  agora: Date;
}): DecisaoDoAvisoAoDono {
  if (entrada.isGroup) return { pular: "conversa_em_grupo" };
  if (entrada.atendenteId) return { pular: "com_atendente" };
  if (entrada.contatoPessoal) return { pular: "contato_pessoal" };
  const donos = [...new Set(entrada.donos.filter((d) => typeof d === "string" && d.length > 0))];
  if (donos.length === 0) return { pular: "sem_dono" };
  const limite = entrada.agora.getTime() - INTERVALO_MINIMO_MS;
  const travados = new Set(
    entrada.anteriores
      .filter((a) => a.status === "open" || Date.parse(a.created_at) > limite)
      .map((a) => a.para_user_id),
  );
  const avisar = donos.filter((d) => !travados.has(d));
  return avisar.length > 0 ? { avisar } : { pular: "ja_avisado" };
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor : null;
}

const resultado = (status: HandlerResult["status"], detail?: string): HandlerResult => ({
  consumer_key: AVISO_AO_DONO_KEY,
  status,
  detail,
});

/** `error` e não `retry`: reagendar não conserta leitura que falhou (régua do aviso de carteira). */
const falhou = (detail: string): HandlerResult => resultado("error", detail);

function ehColisaoDeChaveUnica(erro: { code?: string } | null): boolean {
  return erro?.code === "23505";
}

async function handle(row: EventRow): Promise<HandlerResult> {
  const conversationId = texto(row.payload?.conversation_id);
  if (!conversationId) return resultado("skipped", "sem_conversa");
  const orgId = row.organization_id;
  const admin = createAdminClient();

  if (await canalDoEventoDesativado(admin, orgId, row.payload)) return resultado("skipped", "canal_desativado");

  const { data: conversaLida, error: erroDaConversa } = await admin
    .from("conversations")
    .select("id, contact_id, assigned_to_user_id, is_group")
    .eq("organization_id", orgId)
    .eq("id", conversationId)
    .maybeSingle();
  if (erroDaConversa) return falhou(`leitura da conversa falhou: ${erroDaConversa.message}`);
  const conversa = conversaLida as {
    contact_id: string | null;
    assigned_to_user_id: string | null;
    is_group: boolean | null;
  } | null;
  if (!conversa) return resultado("skipped", "conversa_nao_encontrada");
  const contactId = conversa.contact_id ?? texto(row.payload?.contact_id);
  if (!contactId) return resultado("skipped", "sem_contato");

  // Grupo ou conversa assumida decidem sem ler dono nem aviso.
  if (conversa.is_group === true) return resultado("skipped", "conversa_em_grupo");
  if (conversa.assigned_to_user_id) return resultado("skipped", "com_atendente");

  const { data: contato, error: erroDoContato } = await admin
    .from("contacts")
    .select("is_personal")
    .eq("organization_id", orgId)
    .eq("id", contactId)
    .maybeSingle();
  if (erroDoContato) return falhou(`leitura do contato falhou: ${erroDoContato.message}`);

  const { data: negocios, error: erroDosNegocios } = await admin
    .from("crm_leads")
    .select("owner_user_id")
    .eq("organization_id", orgId)
    .eq("contact_id", contactId)
    .eq("status", "open")
    .not("owner_user_id", "is", null);
  if (erroDosNegocios) return falhou(`leitura dos negócios falhou: ${erroDosNegocios.message}`);
  const gravados = [
    ...new Set(((negocios ?? []) as { owner_user_id: string | null }[]).map((n) => n.owner_user_id).filter(Boolean)),
  ] as string[];
  const donos: string[] = [];
  for (const dono of gravados) {
    if (await donoQualificado(admin, orgId, dono)) donos.push(dono);
  }

  let anteriores: AvisoAnterior[] = [];
  if (donos.length > 0) {
    // Todos os avisos deste kind da conversa para estes donos (poucos: a trava
    // limita a um por hora); a régua do intervalo fica na decisão pura.
    const { data, error } = await admin
      .from("agent_inbox_items")
      .select("para_user_id, status, created_at")
      .eq("organization_id", orgId)
      .eq("kind", KIND_DO_AVISO)
      .eq("ref_kind", "conversation")
      .eq("ref_id", conversationId)
      .in("para_user_id", donos)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return falhou(`leitura dos avisos anteriores falhou: ${error.message}`);
    anteriores = (data ?? []) as AvisoAnterior[];
  }

  const decisao = decidirAvisoAoDono({
    isGroup: false,
    atendenteId: null,
    contatoPessoal: (contato as { is_personal?: boolean | null } | null)?.is_personal === true,
    donos,
    anteriores,
    agora: new Date(),
  });
  if ("pular" in decisao) return resultado("skipped", decisao.pular);

  // O texto sai no idioma da ORGANIZAÇÃO, como no aviso de carteira: a linha é
  // gravada como será mostrada. Sem nome do cliente no título nem no corpo — a
  // anonimização LGPD não reescreve `agent_inbox_items.title`.
  const { data: org } = await admin.from("organizations").select("locale").eq("id", orgId).maybeSingle();
  const idioma: Idioma = normalizarIdioma((org as { locale?: string | null } | null)?.locale);

  const criados: string[] = [];
  for (const dono of decisao.avisar) {
    const { error } = await admin.from("agent_inbox_items").insert({
      organization_id: orgId,
      para_user_id: dono,
      kind: KIND_DO_AVISO,
      severity: "info",
      title: traduzir(TITULO_DO_AVISO, idioma),
      body: traduzir(CORPO_DO_AVISO, idioma),
      ref_kind: "conversation",
      ref_id: conversationId,
    });
    // Outro processamento ganhou a corrida: o aviso já está aberto.
    if (ehColisaoDeChaveUnica(error)) continue;
    if (error) return falhou(`aviso não entrou: ${error.message}`);
    criados.push(dono);
  }
  return criados.length > 0 ? resultado("ok", `avisados:${criados.length}`) : resultado("skipped", "ja_avisado");
}

export const avisoAoDonoDoNegocioHandler: EventHandler = {
  key: AVISO_AO_DONO_KEY,
  // Escrita interna: roda com a organização parada (mesma classificação do
  // aviso de carteira e do aviso de etapa).
  naOrgParada: "roda",
  events: ["message.received"],
  handle,
};
