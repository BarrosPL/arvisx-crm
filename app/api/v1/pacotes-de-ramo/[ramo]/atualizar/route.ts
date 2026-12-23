/**
 * POST /api/v1/pacotes-de-ramo/[ramo]/atualizar — aplica a versão nova OFERECIDA (D6).
 *
 * Nunca roda sozinha: só por este clique, papel `admin`. Itens editados pela
 * empresa ficam como estão, a menos que venham em `aplicar_mesmo_assim`.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { aplicarAtualizacao } from "@/lib/pacotes-de-ramo/motor";
import { atualizarPacoteSchema } from "@/lib/schemas/pacotes-de-ramo";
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

  const parsed = atualizarPacoteSchema.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return fail("validation_failed", "Campos inválidos.", 422, { requestId, details: parsed.error.issues });

  try {
    const r = await aplicarAtualizacao(getRequestPool(), { orgId: authz.org.orgId, userId: authz.user.id }, achado.pacote, {
      decisoes: parsed.data.decisoes,
      aplicarMesmoAssim: parsed.data.aplicar_mesmo_assim,
    });
    if (r.tipo === "nao_instalado") return fail("not_found", "Este modelo não está instalado.", 404, { requestId });
    if (r.tipo === "sem_versao_nova") return fail("modelo_sem_versao_nova", "Já está na versão mais nova.", 409, { requestId });
    if (r.tipo === "conflitos") {
      return fail("modelo_conflitos_sem_resposta", "Algumas coisas já existem com o mesmo nome. Escolha o que fazer com cada uma.", 409, {
        requestId,
        details: r.conflitos,
      });
    }
    void audit({
      action: "pacote.atualizado",
      actorUserId: authz.user.id,
      organizationId: authz.org.orgId,
      resourceType: "pacote_instalacoes",
      resourceId: r.instalacaoId,
      requestId,
      metadata: { pacote_id: achado.pacote.id, versao: achado.pacote.versao, estado: r.estado },
    });
    return ok(r, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch (erro) {
    return falhaDoModelo(erro, requestId, "atualizar");
  }
}
