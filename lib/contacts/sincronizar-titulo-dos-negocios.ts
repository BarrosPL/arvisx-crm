/**
 * O NOME DO CONTATO MUDOU NO INBOX — O TÍTULO DO NEGÓCIO ACOMPANHA.
 *
 * Pedido do dono do produto (21/12/2026): "se muda no inbox, muda no funil
 * também". Quem renomeia um contato pelo painel da conversa espera ver o card do
 * quadro com o nome novo, como no Kommo.
 *
 * ═══ QUAIS NEGÓCIOS ═══
 *
 * Só os ABERTOS (`status = 'open'`) deste contato, nesta organização, cujo título
 * HOJE é o nome que a equipe via para essa pessoa. Medido em 21/12/2026, o
 * título padrão nasce assim:
 *
 *  - conversa do WhatsApp/canal (`lib/leads/nascimento-do-lead.ts`):
 *    `rotuloDoContato` (name → display_name → telefone formatado), depois o
 *    pushName da mensagem, depois "Novo contato pelo {canal}";
 *  - automação (`lib/automation/actions/create-or-move-lead.ts`):
 *    `nomeDoContato` → telefone cru → "Lead da automação";
 *  - formulário da Meta (`lib/leads/lead-ads/entrada.ts`): nome → telefone →
 *    e-mail → "Lead do formulário da Meta";
 *  - card ao lado / cópia para outro funil: o MESMO título da origem.
 *
 * O título escrito à mão ("Carlos, implante") ou vindo de integração NÃO segue o
 * nome: ali a pessoa escolheu outra coisa, e reescrever apagaria a escolha. Por
 * isso a regra é de igualdade com o nome antigo (ou com um rótulo de quem não
 * tinha nome), e nunca de "contém".
 *
 * ═══ POR ONDE GRAVA ═══
 *
 * Pelo `updateLeadHandler`, o mesmo do `PATCH /api/v1/leads/[id]`: a atividade
 * `lead_edited` na timeline, o evento `lead.updated`, o `lead.field_changed` e a
 * auditoria `lead.updated` saem pela régua de sempre, sem cópia de lógica. Não é
 * uma transação única com o contato (o PostgREST não tem uma), e por isso a falha
 * de um negócio é registrada e não desfaz o nome já gravado.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { updateLeadHandler } from "@/app/api/v1/leads/_handler";
import type { HandlerCtx } from "@/lib/api/handlers/types";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloDoContato, rotuloParaAEquipe, SEM_NOME } from "@/lib/contacts/rotulo-do-contato";
import { logger } from "@/lib/logger";

/** O contato como estava ANTES da edição. */
export interface ContatoAntesDaEdicao {
  name?: string | null;
  display_name?: string | null;
  address_book_name?: string | null;
  phone_number?: string | null;
}

/** Títulos que os caminhos automáticos usam quando não há nome nenhum. */
const TITULOS_DE_QUEM_NAO_TINHA_NOME = [
  SEM_NOME,
  "Lead da automação",
  "Lead do formulário da Meta",
];
const PREFIXO_DO_CANAL = "novo contato pelo ";

/** O teto do título do negócio no schema (`updateLeadSchema.title`). */
const TITULO_MIN = 2;
const TITULO_MAX = 200;
/** Um contato não tem centenas de negócios abertos; o teto é só cinto. */
const TETO_DE_NEGOCIOS = 50;

function chave(valor: string | null | undefined): string {
  return (valor ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Os títulos que, hoje, são "o nome desta pessoa". Comparação sem caixa e com
 * espaços normalizados: "maria  silva" é o mesmo rótulo de "Maria Silva".
 */
export function titulosQueSeguemONome(antes: ContatoAntesDaEdicao): Set<string> {
  const tel = (antes.phone_number ?? "").trim();
  const candidatos = [
    antes.name,
    antes.display_name,
    antes.address_book_name,
    tel,
    tel ? phoneForDisplay(tel) : "",
    rotuloDoContato(antes),
    rotuloParaAEquipe(antes),
    ...TITULOS_DE_QUEM_NAO_TINHA_NOME,
  ];
  const chaves = new Set(candidatos.map(chave));
  // Título vazio é o caso mais claro de "não tem nome": entra sempre.
  chaves.add("");
  return chaves;
}

/** O título deste negócio deve acompanhar o nome novo? */
export function tituloSegueONome(
  titulo: string | null | undefined,
  antes: ContatoAntesDaEdicao,
): boolean {
  const k = chave(titulo);
  if (k.startsWith(PREFIXO_DO_CANAL)) return true;
  return titulosQueSeguemONome(antes).has(k);
}

/**
 * Renomeia os negócios abertos do contato que seguiam o nome antigo. Devolve
 * quantos foram renomeados. Nunca lança: o nome do contato já foi gravado, e
 * a falha aqui vira log, não 500.
 */
export async function sincronizarTituloDosNegocios(
  supabase: SupabaseClient,
  ctx: HandlerCtx,
  contactId: string,
  antes: ContatoAntesDaEdicao,
  nomeNovo: string,
): Promise<number> {
  const titulo = nomeNovo.trim();
  if (titulo.length < TITULO_MIN || titulo.length > TITULO_MAX) return 0;

  const { data, error } = await supabase
    .from("crm_leads")
    .select("id, title")
    .eq("organization_id", ctx.organization_id)
    .eq("contact_id", contactId)
    .eq("status", "open")
    .limit(TETO_DE_NEGOCIOS);
  if (error) {
    logger.warn("[contacts.patch] leitura dos negócios para renomear falhou", {
      organization_id: ctx.organization_id,
      request_id: ctx.requestId,
      error: error.message,
    });
    return 0;
  }

  let renomeados = 0;
  for (const lead of (data ?? []) as Array<{ id: string; title: string | null }>) {
    if (lead.title === titulo || !tituloSegueONome(lead.title, antes)) continue;
    try {
      await updateLeadHandler(supabase, ctx, lead.id, { title: titulo });
      renomeados += 1;
    } catch (erro) {
      logger.warn("[contacts.patch] negócio não acompanhou o nome do contato", {
        organization_id: ctx.organization_id,
        request_id: ctx.requestId,
        lead_id: lead.id,
        error: erro instanceof Error ? erro.message : String(erro),
      });
    }
  }
  return renomeados;
}
