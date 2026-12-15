/**
 * A fila de aprovação é de PESSOA: gerente ou administrador com sessão (P5).
 *
 * A borda dos comentários (`../_borda.ts`) também aceita token tratado como
 * gerente, mas aprovar a sugestão de um agente por token seria um sistema
 * aprovando outro — e a taxa de aprovação (P6) mede o que uma pessoa revisou.
 * O `proxy.ts` já recusa bearer nestes caminhos (não estão em
 * `lib/auth/public-paths.ts`); esta guarda é a segunda camada.
 */
import { fail } from "@/lib/api/wrappers";
import type { QuemAprova } from "@/lib/comentarios/agentes/aprovacao";
import { traduzir } from "@/lib/i18n/dicionario";

import type { Borda } from "../_borda";

export function pessoaQueAprova(
  borda: Extract<Borda, { ok: true }>,
): { quem: QuemAprova } | { response: Response } {
  const { actor } = borda.quem;
  if (actor.type !== "user") {
    return {
      response: fail("forbidden", traduzir("Só uma pessoa da empresa aprova sugestões do agente.", borda.idioma), 403, {
        requestId: borda.requestId,
      }),
    };
  }
  return { quem: { ...borda.quem, actor: { ...actor, type: "user" } } };
}
