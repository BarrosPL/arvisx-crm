import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * A PRODUÇÃO DO ARVISX SÓ RECEBE A MIGRATION QUE ESTÁ NA LISTA DO `init.sh`.
 *
 * O deploy do ArvisX no Easypanel (`deploy/arvisx/crm/init.sh`) não lê
 * `supabase/migrations/`: aplica, em ordem, só os nomes de
 * `deploy/arvisx/crm/migracoes-pos-baseline.txt`. Migration nova do ArvisX
 * (faixa 98xx) que não entra na lista fica fora do banco de produção, e o
 * código novo sobe falando com uma coluna que não existe. Foi o que quase
 * aconteceu com a 9845 (franquia do agente de comentários) em 15/12/2026:
 * achada pela consulta ao banco antes do deploy, não por teste.
 */
const RAIZ = path.resolve(__dirname, "..", "..");
const LISTA = path.join(RAIZ, "deploy", "arvisx", "crm", "migracoes-pos-baseline.txt");
const MIGRACOES = path.join(RAIZ, "supabase", "migrations");

const naLista = readFileSync(LISTA, "utf-8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l !== "" && !l.startsWith("#"));
const arquivos = readdirSync(MIGRACOES).filter((f) => f.endsWith(".sql"));

describe("o init.sh do ArvisX aplica toda migration do ArvisX", () => {
  // Faixas do ArvisX: 98xx (até 26/12/2026) e 99xx (daqui em diante; ver
  // docs/arvisx/ci/MAPA-MIGRATIONS-UPSTREAM.md). Migration do upstream que colide
  // com a nossa é renumerada ao entrar e também vai para a lista.
  it("toda migration 98xx/99xx de supabase/migrations está na lista do init.sh", () => {
    const doArvisx = arquivos.filter((f) => /^\d+_9[89]\d\d_/.test(f));
    expect(doArvisx.length).toBeGreaterThan(0);
    expect(doArvisx.filter((f) => !naLista.includes(f))).toEqual([]);
  });

  it("todo nome da lista existe em supabase/migrations", () => {
    expect(naLista.filter((n) => !arquivos.includes(n))).toEqual([]);
  });
});
