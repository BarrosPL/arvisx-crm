/**
 * O `invariants` (check OBRIGATÓRIO) passou a aceitar que a matriz rode com UMA
 * major só — e isso só vale em `pull_request` que não alcança o piso
 * (`invariants-alcance` → `piso=nao`, scripts/pr-mexe-no-piso-do-postgres.sh).
 *
 * Fora de pull_request o piso é obrigatório: a `main` mede as duas majors, e é
 * por isso que toda mudança de schema continua provada no piso — no PR dela e de
 * novo na árvore integrada.
 *
 * Como nos irmãos (imagens-ok, e2e), o script do agregador é EXECUTADO contra a
 * matriz inteira de desfechos, e o conjunto do que passa tem de ser exatamente o
 * declarado. `skipped` da matriz nunca passa: sem major nenhuma, nada foi medido.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Sem parser YAML nas dependências: recorte do primeiro `run: |` do job `invariants`.
function scriptDoAgregador(): string {
  const linhas = readFileSync(".github/workflows/ci.yml", "utf-8").split("\n");
  const job = linhas.findIndex((l) => l === "  invariants:");
  const run = linhas.findIndex((l, i) => i > job && /^\s+run: \|$/.test(l));
  const indent = (linhas[run + 1] ?? "").match(/^\s*/)![0].length;
  const corpo: string[] = [];
  for (const l of linhas.slice(run + 1)) {
    if (l.trim() && l.match(/^\s*/)![0].length < indent) break;
    corpo.push(l.slice(indent));
  }
  return corpo.join("\n");
}

const SCRIPT = scriptDoAgregador();
const DESFECHOS = "success failure skipped cancelled";

function combinacoesAceitas(): string[] {
  const programa = `
for EVENTO in pull_request push; do
 for PISO in sim nao ""; do
  for PORTAO in ${DESFECHOS}; do
   for AREA in success failure; do
    for BANCO in sim nao ""; do
     for MAJORS in ${DESFECHOS}; do
      export EVENTO PISO PORTAO AREA BANCO MAJORS
      ( eval "$SCRIPT_DO_JOB" ) >/dev/null 2>&1
      rc=$?
      [ $rc -eq 0 ] && echo "$EVENTO \${PISO:-vazio} $PORTAO $AREA \${BANCO:-vazio} $MAJORS"
     done
    done
   done
  done
 done
done
true`;
  return execFileSync("bash", ["-c", programa], {
    env: { ...process.env, SCRIPT_DO_JOB: SCRIPT },
    encoding: "utf-8",
  })
    .split("\n")
    .filter(Boolean);
}

describe("invariants só aceita a matriz reduzida onde ela foi declarada", () => {
  it("controle positivo: o recorte pegou o script que lê os três resultados", () => {
    for (const v of ["$PORTAO", "$PISO", "$MAJORS", "$EVENTO", "$AREA", "$BANCO"]) expect(SCRIPT).toContain(v);
  });

  // CI rápido por área (fork ArvisX): a pergunta da área (`AREA`, o resultado
  // do job `area`) também tem de ter sido respondida, e o PR que NÃO alcança o
  // banco (`BANCO=nao`) só passa com a matriz PULADA. Fora de pull_request o
  // banco é obrigatório, como o piso.
  it("da matriz inteira de desfechos (576), passa exatamente o que foi declarado", { timeout: 120_000 }, () => {
    expect(combinacoesAceitas().sort()).toEqual(
      [
        "pull_request sim success success sim success",
        "pull_request nao success success sim success",
        "pull_request vazio success success sim success",
        "pull_request sim success success vazio success",
        "pull_request nao success success vazio success",
        "pull_request vazio success success vazio success",
        "pull_request sim success success nao skipped",
        "pull_request nao success success nao skipped",
        "pull_request vazio success success nao skipped",
        "push sim success success sim success",
      ].sort(),
    );
  });
});
