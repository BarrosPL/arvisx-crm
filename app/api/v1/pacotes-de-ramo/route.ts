/**
 * GET /api/v1/pacotes-de-ramo — os modelos prontos e o que esta empresa já instalou.
 *
 * A partir de `manager` (plano §5.1). Só lê.
 */
import { randomUUID } from "node:crypto";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { pacotesDisponiveis, PROXIMOS_SEGMENTOS } from "@/lib/pacotes-de-ramo";
import { lerInstalacoesVivas } from "@/lib/pacotes-de-ramo/motor";
import { falhaDoModelo } from "./_comum";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "pacotes_de_ramo" });
  if (!authz.ok) return authz.response;
  try {
    const instaladas = await lerInstalacoesVivas(getRequestPool(), authz.org.orgId);
    const modelos = pacotesDisponiveis().map((p) => {
      const inst = instaladas.find((i) => i.pacote_id === p.id) ?? null;
      return {
        id: p.id,
        nome: p.nome,
        versao: p.versao,
        resumo: p.resumo,
        como_se_apresenta: p.comoSeApresenta,
        icone: p.icone,
        numeros: {
          funis: p.funis.length,
          etapas: p.funis.reduce((n, f) => n + f.etapas.length, 0),
          campos: p.campos.length,
          respostas: p.respostasRapidas.length,
        },
        validado_com_cliente_real: p.validadoComClienteReal,
        revisao_pendente: p.revisaoPendente ?? null,
        instalacao: inst
          ? { id: inst.id, versao: inst.versao, estado: inst.estado, criado_em: inst.criado_em, versao_nova: p.versao > inst.versao }
          : null,
      };
    });
    return ok({ modelos, proximos: PROXIMOS_SEGMENTOS }, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch (erro) {
    return falhaDoModelo(erro, requestId, "listar");
  }
}
