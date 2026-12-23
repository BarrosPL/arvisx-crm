/**
 * GET /api/v1/pacotes-de-ramo/[ramo] — o modelo, a prévia contra esta empresa,
 * o registro do que foi instalado e a versão nova (só oferecida, D6).
 *
 * A partir de `manager`. Só lê: a prévia não grava nada (plano §3.2).
 */
import { randomUUID } from "node:crypto";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { diferencaDaVersao, lerItens, previaDoPacote } from "@/lib/pacotes-de-ramo/motor";
import { ehDonoDaConta } from "@/lib/pacotes-de-ramo/motor";
import { falhaDoModelo, modeloDoCaminho } from "../_comum";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ ramo: string }> }): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "pacotes_de_ramo" });
  if (!authz.ok) return authz.response;
  const achado = modeloDoCaminho((await params).ramo, requestId);
  if (!achado.ok) return achado.response;
  const { pacote } = achado;
  try {
    const pool = getRequestPool();
    const orgId = authz.org.orgId;
    const previa = await previaDoPacote(pool, orgId, pacote);
    const itens = previa.instalacao ? [...(await lerItens(pool, orgId, previa.instalacao.id)).values()] : [];
    const diferenca = await diferencaDaVersao(pool, orgId, pacote);
    const dono = await ehDonoDaConta(pool, orgId, authz.user.id);
    return ok(
      {
        modelo: pacote,
        previa,
        registro: itens.map((l) => ({
          id: l.id,
          peca: l.peca,
          chave: l.chave,
          situacao: l.situacao,
          motivo: l.motivo,
          alvo_tabela: l.alvo_tabela,
          alvo_id: l.alvo_id,
          atualizado_em: l.atualizado_em,
        })),
        diferenca,
        pode: { instalar: authz.org.role === "admin", desfazer_tudo: authz.org.role === "admin" && dono },
      },
      { requestId, headers: { "Cache-Control": "no-store" } },
    );
  } catch (erro) {
    return falhaDoModelo(erro, requestId, "detalhe");
  }
}
