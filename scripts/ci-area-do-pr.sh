#!/usr/bin/env bash
# QUAL ÁREA ESTE PR ALCANÇA? — o filtro por caminho do CI rápido (fork ArvisX).
#
# Lê a lista de arquivos do PR (um por linha, na entrada padrão) e responde
# quatro linhas `chave=valor`, prontas para `>> "$GITHUB_OUTPUT"`:
#
#   area=completo|codigo|docs
#     completo  workflow, infraestrutura, dependência, configuração de build ou
#               de teste, scripts, kit de instalação, Dockerfile/compose, ou
#               QUALQUER caminho que este script não conhece. Roda TUDO, como na
#               `main`.
#     codigo    só código do produto e testes (lib, app, components, hooks,
#               workers, supabase, tests/unit…). O `verify` roda typecheck +
#               lint + cercas + os testes unitários RELACIONADOS aos arquivos
#               (`vitest related`), em vez da suíte inteira.
#     docs      só documentação, evidência, fragmentos de `.changes/` e guias.
#               O `verify` roda só as cercas (são elas que conferem docs,
#               fragmentos e workflows); o resto é pulado.
#   banco=sim|nao   o PR alcança o que `invariants` mede (schema, baseline,
#                   invariantes, cliente do banco, ou módulo de `lib/` que um
#                   teste de `tests/invariants/` importa DIRETAMENTE).
#   tela=sim|nao    o PR alcança o que o navegador vê (app, components, hooks,
#                   public, specs do e2e…). Decide e2e e build-and-size.
#   n=<arquivos>    quantos caminhos foram lidos.
#
# REGRA DE OURO: em dúvida, `completo`. Lista vazia é `completo` (não saber o
# que mudou nunca vira "não precisa"); PR com 400 arquivos ou mais também.
#
# Isto vale SÓ para pull_request. Na `main` o CI é sempre completo — quem
# garante isso são os workflows (fora de pull_request nem perguntam), e é a
# regra que segura o deploy automático (docs/arvisx/ci/DEPLOY-AUTOMATICO.md).
#
# Vigiado por tests/unit/ci-area-do-pr.test.ts.
#
# Uso: gh api --paginate repos/O/R/pulls/N/files --jq '.[].filename' \
#        | bash scripts/ci-area-do-pr.sh
# A busca de import em tests/invariants/ roda a partir do diretório atual (a
# raiz do checkout); sem a pasta, todo `lib/` vira banco=sim.
set -euo pipefail

LIMITE=400
area=docs
banco=nao
tela=nao
n=0

sobe_para_codigo() { [ "$area" = completo ] || area=codigo; }

# Um módulo de lib/ é importado diretamente por algum teste de invariante?
importado_pelas_invariantes() {
  local mod="${1%.*}"
  mod="${mod%/index}"
  if [ ! -d tests/invariants ]; then
    return 0
  fi
  grep -rqE "[\"'/]${mod//./\\.}[\"']" tests/invariants 2>/dev/null
}

while IFS= read -r caminho || [ -n "$caminho" ]; do
  caminho="${caminho%$'\r'}"
  [ -z "$caminho" ] && continue
  n=$((n + 1))
  case "$caminho" in
    # ── completo: o que muda o próprio CI, a imagem ou o ambiente ───────────
    .github/* | infra/* | deploy/* | docker/* | caddy-sites/* | asterisk/* \
      | hostgator-setup-kit/* | scripts/* | patches/* | tests/shell/*)
      area=completo ;;
    Dockerfile* | */Dockerfile* | docker-compose* | Caddyfile* | *.sh \
      | package.json | pnpm-lock.yaml | pnpm-workspace.yaml | .npmrc | .nvmrc \
      | tsconfig*.json | next.config.* | vitest*.ts | eslint.config.* \
      | playwright*.config.ts | postcss.config.* | components.json \
      | .env* | .dockerignore | .gitattributes | .prettierrc \
      | sentry.*.config.ts | instrumentation*.ts)
      area=completo ;;

    # ── banco: schema, baseline e o que os invariantes medem ────────────────
    supabase/* | tests/invariants/*)
      sobe_para_codigo; banco=sim ;;
    lib/database.types.ts | lib/supabase/* | lib/db.ts | lib/db/*)
      sobe_para_codigo; banco=sim ;;

    # ── tela: o que o navegador vê e o que o e2e exercita ───────────────────
    app/* | components/* | hooks/* | public/* | content/* | curso/* | types/* \
      | proxy.ts | tests/e2e/* | tests/setup/* | tests/fixtures/* \
      | tests/journeys/* | tests/fotos/*)
      sobe_para_codigo; tela=sim ;;

    # ── código sem tela ─────────────────────────────────────────────────────
    lib/*)
      sobe_para_codigo
      if importado_pelas_invariantes "$caminho"; then banco=sim; fi ;;
    workers/* | tests/unit/* | tests/cercas/* | tests/mysql/*)
      sobe_para_codigo ;;

    # ── documentação: só as cercas ──────────────────────────────────────────
    docs/* | tasks/* | .changes/* | evidence/* | plan/* | triagem/* \
      | .agents/* | .agent/* | .claude/* | .codex/* | .cursor/* | .opencode/* \
      | .specs/* | .lina/* | scratchpad/*)
      ;;
    */*)
      # Pasta que este script não conhece: em dúvida, completo.
      area=completo ;;
    *.md | LICENSE | .mailmap | .all-contributorsrc | .gitignore)
      ;;
    *)
      area=completo ;;
  esac
done

if [ "$n" -eq 0 ] || [ "$n" -ge "$LIMITE" ]; then
  area=completo
fi
if [ "$area" = completo ]; then
  banco=sim
  tela=sim
fi

echo "area=${area}"
echo "banco=${banco}"
echo "tela=${tela}"
echo "n=${n}"
