/**
 * POST /api/v1/pacotes-de-ramo/[ramo]/itens/[itemId]/desfazer — desfaz UM item do modelo.
 *
 * Papel `admin` (plano §3.6). Item reaproveitado ("Já era sua") nunca sai.
 * Item editado à mão depois da instalação → 409 `modelo_item_editado`, e só
 * sai com `confirmar_editado: true` (modal "Você mudou isto").
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { desfazerItem } from "@/lib/pacotes-de-ramo/motor";
import { desfazerItemSchema } from "@/lib/schemas/pacotes-de-ramo";
import { falhaDoModelo, modeloDoCaminho } from "../../../../_comum";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ ramo: string; itemId: string }> }): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("admin", { requestId, resource: "pacotes_de_ramo" });
  if (!authz.ok) return authz.response;
  const { ramo, itemId } = await params;
  const achado = modeloDoCaminho(ramo, requestId);
  if (!achado.ok) return achado.response;
  if (!z.string().uuid().safeParse(itemId).success) return fail("not_found", "Item não encontrado.", 404, { requestId });

  const parsed = desfazerItemSchema.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return fail("validation_failed", "Campos inválidos.", 422, { requestId, details: parsed.error.issues });

  try {
    const r = await desfazerItem(getRequestPool(), authz.org.orgId, achado.pacote, itemId, { confirmarEditado: parsed.data.confirmar_editado });
    if (r.tipo === "nao_encontrado") return fail("not_found", "Item não encontrado.", 404, { requestId });
    if (r.tipo === "nao_e_do_modelo") {
      return fail("modelo_item_nao_e_do_modelo", "Isto já era da sua empresa: o modelo não tira.", 409, { requestId, details: { situacao: r.situacao } });
    }
    if (r.tipo === "editado") {
      return fail("modelo_item_editado", "Você mudou isto depois de instalar. Confirme para desfazer mesmo assim.", 409, { requestId, details: r.item });
    }
    void audit({
      action: "pacote.item_desfeito",
      actorUserId: authz.user.id,
      organizationId: authz.org.orgId,
      resourceType: "pacote_itens",
      resourceId: itemId,
      requestId,
      metadata: { pacote_id: achado.pacote.id, itens: r.itens },
    });
    return ok(r, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch (erro) {
    return falhaDoModelo(erro, requestId, "desfazer item");
  }
}
