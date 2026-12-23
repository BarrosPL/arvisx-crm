/**
 * POST /api/v1/pacotes-de-ramo/[ramo]/instalar — instala (ou retoma) um modelo pronto.
 *
 * Papel `admin` (plano §5.1). Conflito sem resposta → 409
 * `modelo_conflitos_sem_resposta` com a lista, e NADA é gravado (D3: o motor
 * sempre pergunta, sugerindo usar o que já existe).
 *
 * Idempotente duas vezes: aceita `Idempotency-Key` (recibo em
 * `idempotency_keys`) e, por dentro, o registro faz a segunda rodada sobre uma
 * instalação completa dar zero escritas.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { chaveDaRequisicao, comIdempotencia } from "@/lib/api/idempotency";
import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { instalarPacote, type ResultadoDaInstalacao } from "@/lib/pacotes-de-ramo/motor";
import { instalarPacoteSchema } from "@/lib/schemas/pacotes-de-ramo";
import { createClient } from "@/lib/supabase/server";
import { falhaDoModelo, modeloDoCaminho } from "../../_comum";

export const dynamic = "force-dynamic";

const ENDPOINT = "POST /api/v1/pacotes-de-ramo/instalar";

export async function POST(req: NextRequest, { params }: { params: Promise<{ ramo: string }> }): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("admin", { requestId, resource: "pacotes_de_ramo" });
  if (!authz.ok) return authz.response;
  const achado = modeloDoCaminho((await params).ramo, requestId);
  if (!achado.ok) return achado.response;
  const { pacote } = achado;

  const parsed = instalarPacoteSchema.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) {
    return fail("validation_failed", "Campos inválidos.", 422, { requestId, details: parsed.error.issues });
  }

  const orgId = authz.org.orgId;
  const executar = async (): Promise<{ resposta: ResultadoDaInstalacao; status: number }> => {
    const r = await instalarPacote(getRequestPool(), { orgId, userId: authz.user.id }, pacote, parsed.data);
    if (r.tipo === "instalado" && r.escritas > 0) {
      void audit({
        action: "pacote.instalado",
        actorUserId: authz.user.id,
        organizationId: orgId,
        resourceType: "pacote_instalacoes",
        resourceId: r.instalacaoId,
        requestId,
        metadata: { pacote_id: pacote.id, versao: pacote.versao, modo: parsed.data.modo, estado: r.estado, pecas_que_falharam: r.pecasQueFalharam },
      });
    }
    return { resposta: r, status: r.tipo === "conflitos" ? 409 : 200 };
  };

  try {
    const chave = chaveDaRequisicao(req);
    const desfecho = chave
      ? await comIdempotencia({
          db: await createClient(),
          organizationId: orgId,
          endpoint: `${ENDPOINT}/${pacote.id}`,
          chave,
          corpo: parsed.data,
          executar,
        })
      : { tipo: "executou" as const, ...(await executar()) };
    if (desfecho.tipo === "conflito") {
      return fail("idempotency_conflict", "Esta chave de idempotência já foi usada com outro conteúdo.", 409, { requestId });
    }
    if (desfecho.tipo === "em_curso") {
      return fail("idempotency_in_progress", "A mesma instalação ainda está em curso. Tente de novo em instantes.", 409, { requestId });
    }
    const r = desfecho.resposta;
    if (r.tipo === "conflitos") {
      return fail("modelo_conflitos_sem_resposta", "Algumas coisas já existem com o mesmo nome. Escolha o que fazer com cada uma.", 409, {
        requestId,
        details: r.conflitos,
      });
    }
    return ok(r, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch (erro) {
    return falhaDoModelo(erro, requestId, "instalar");
  }
}
