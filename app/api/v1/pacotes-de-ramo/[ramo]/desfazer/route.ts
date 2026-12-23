/**
 * POST /api/v1/pacotes-de-ramo/[ramo]/desfazer — desfaz o modelo INTEIRO.
 *
 * Só o dono da conta (D8): papel `admin` E `organizations.created_by` = quem
 * pede, mais a palavra digitada. O Vix não tem esta capacidade.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { desfazerTudo } from "@/lib/pacotes-de-ramo/motor";
import { desfazerTudoSchema } from "@/lib/schemas/pacotes-de-ramo";
import { falhaDoModelo, modeloDoCaminho } from "../../_comum";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ ramo: string }> }): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("admin", { requestId, resource: "pacotes_de_ramo" });
  if (!authz.ok) return authz.response;
  const achado = modeloDoCaminho((await params).ramo, requestId);
  if (!achado.ok) return achado.response;

  const parsed = desfazerTudoSchema.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return fail("validation_failed", "Campos inválidos.", 422, { requestId, details: parsed.error.issues });

  try {
    const r = await desfazerTudo(getRequestPool(), { orgId: authz.org.orgId, userId: authz.user.id }, achado.pacote, {
      palavra: parsed.data.palavra,
      confirmarEditados: parsed.data.confirmar_editados,
    });
    if (r.tipo === "palavra_errada") return fail("modelo_palavra_errada", "Digite a palavra pedida para confirmar.", 422, { requestId });
    if (r.tipo === "so_o_dono") return fail("forbidden", "Só o dono da conta pode desfazer o modelo inteiro.", 403, { requestId });
    if (r.tipo === "nao_encontrado") return fail("not_found", "Este modelo não está instalado.", 404, { requestId });
    if (r.tipo === "editados") {
      return fail("modelo_itens_editados", "Você mudou algumas coisas depois de instalar. Confirme para desfazer mesmo assim.", 409, {
        requestId,
        details: r.itens,
      });
    }
    void audit({
      action: "pacote.desfeito",
      actorUserId: authz.user.id,
      organizationId: authz.org.orgId,
      resourceType: "pacote_instalacoes",
      resourceId: r.instalacaoId,
      requestId,
      metadata: { pacote_id: achado.pacote.id, itens: r.itens.length },
    });
    return ok(r, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch (erro) {
    return falhaDoModelo(erro, requestId, "desfazer tudo");
  }
}
