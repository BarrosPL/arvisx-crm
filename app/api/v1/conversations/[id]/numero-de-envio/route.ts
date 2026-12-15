/**
 * GET /api/v1/conversations/[id]/numero-de-envio — por qual número a resposta
 * sai quando a conversa é de um número EXCLUÍDO da Central de Conexões.
 *
 * `{ arquivada: false }` para toda conversa comum. Para a de número excluído:
 *
 *   - `numero_excluido` — o número em que a conversa está (o histórico);
 *   - `destino` — o número decidido e a conversa que já existe nele (ou `null`,
 *     e a conversa nasce no envio);
 *   - `escolher` — `true` quando há mais de um número possível e nenhuma regra
 *     decide; `opcoes` é o seletor.
 *
 * A regra mora em `lib/channels/conversa-de-numero-excluido.ts`, e é a MESMA
 * que o envio (`POST /api/v1/messages`) aplica: o aviso do compositor diz o
 * número por onde a mensagem vai sair de fato.
 *
 * Só leitura: papel `viewer` ou acima. A conversa é lida primeiro pelo client
 * da SESSÃO (RLS: quem não a vê recebe 404); a decisão lê números, negócio e
 * responsáveis pelo admin, sempre com o filtro de organização.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { numeroDaConversaExcluida } from "@/lib/channels/conversa-de-numero-excluido";
import { podeVerPessoal } from "@/lib/inbox/pessoal";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, ctx: Context): Promise<Response> {
  const requestId = randomUUID();
  const { id } = await ctx.params;

  const authz = await requireRole("viewer", { requestId, resource: "conversations" });
  if (!authz.ok) return authz.response;
  const organizationId = authz.org.orgId;

  if (!UUID_RE.test(id)) {
    return fail("not_found", "Conversa não encontrada.", 404, { requestId });
  }

  const supabase = await createClient();
  const { data: visivel, error: erroDaConversa } = await supabase
    .from("conversations")
    .select("id, contacts:contact_id(is_personal, personal_owner_user_id)")
    .eq("organization_id", organizationId)
    .eq("id", id)
    .maybeSingle();
  if (erroDaConversa) {
    return fail("internal_error", "Não foi possível ler a conversa.", 500, { requestId });
  }
  const ficha = (visivel as { contacts?: { is_personal?: boolean; personal_owner_user_id?: string | null } | null } | null)
    ?.contacts ?? null;
  if (!visivel || !podeVerPessoal({ type: "user", id: authz.user.id, role: authz.org.role }, ficha)) {
    return fail("not_found", "Conversa não encontrada.", 404, { requestId });
  }

  let leitura;
  try {
    leitura = await numeroDaConversaExcluida(createAdminClient(), organizationId, id);
  } catch {
    return fail("internal_error", "Não foi possível decidir o número de envio.", 500, { requestId });
  }
  if (!leitura || !leitura.arquivada) return ok({ arquivada: false }, { requestId });

  return ok(
    {
      arquivada: true,
      numero_excluido: leitura.numeroExcluido,
      destino: leitura.destino,
      escolher: leitura.decisao.tipo === "escolher",
      opcoes: leitura.opcoes,
    },
    { requestId },
  );
}
