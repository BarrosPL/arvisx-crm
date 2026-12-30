# Deploy automático do CRM e CI rápido por área

Decisão do dono em 27/12/2026. Duas regras:

1. **No PR, roda só o CI da área mexida.** Em dúvida, roda o completo.
2. **Na `main`, roda o CI completo, sempre.** Nada vai ao ar sem o completo verde
   na `main`. Quando ele fica verde e as imagens estão publicadas para o mesmo
   commit, o deploy no Easypanel sai sozinho.

---

## 1. CI rápido por área (pull_request)

Quem decide a área é `scripts/ci-area-do-pr.sh`, a partir da lista de arquivos do
PR. A composite action `.github/actions/area-do-pr` lista os arquivos pela API,
chama o script e, no caso de código, calcula os testes relacionados
(`scripts/testes-relacionados.mjs`).

| Área | Quando | O que roda no PR |
| --- | --- | --- |
| `completo` | `.github/`, `scripts/`, `deploy/`, `infra/`, kit de instalação, Dockerfile e compose, `package.json`, lockfile, configuração de build, de lint ou de teste, `tests/shell/`, pasta ou arquivo que o script não conhece, PR com 400 arquivos ou mais, mais de 1200 testes relacionados, ou qualquer falha ao decidir | Tudo, igual à `main`: `verify` nas 10 partes, `invariants` (pg15 se alcança o piso, pg17 sempre), e2e, build-and-size e as imagens |
| `codigo` | Só código e testes (`lib/`, `app/`, `components/`, `hooks/`, `workers/`, `supabase/`, `tests/unit/`…) | `verify-rapido`: cercas, auditorias, colisão de migration, typecheck, lint e **só os testes unitários relacionados** aos arquivos do PR (em 2 metades paralelas). Mais o que a área alcança (veja abaixo) |
| `docs` | Só `docs/`, `*.md`, `.changes/`, `evidence/`, `.agents/`, `.claude/`… | Só as cercas (são elas que conferem docs, fragmentos e workflows) |

Dentro de `codigo`, duas perguntas a mais:

- **banco** (`supabase/`, `tests/invariants/`, `lib/supabase/`, `lib/db`,
  `lib/database.types.ts`, ou arquivo que algum teste de `tests/invariants/`
  importa, direta ou indiretamente): roda o `invariants`. Sem banco, ele é pulado.
- **tela** (`app/`, `components/`, `hooks/`, `public/`, `content/`, `types/`,
  `proxy.ts`, specs do e2e): roda o e2e (com o filtro que ele já tinha em
  `scripts/pr-alcanca-o-e2e.sh`) e o build-and-size. Sem tela, os dois são pulados.

As imagens Docker só são construídas no PR quando a área é `completo`.

Exemplos:

- PR só em `lib/cobranca/` → typecheck, lint, cercas e os testes que importam
  `lib/cobranca` (o `invariants` só entra se algum teste de invariante importar
  esses arquivos).
- PR com migration → typecheck, lint, cercas, testes relacionados e `invariants`.
- PR em `.github/workflows/` → completo.

**Testes relacionados** = os `*.test.ts(x)` que importam algum arquivo do PR,
direta ou indiretamente (`scripts/testes-relacionados.mjs`, grafo de import por
texto). Não enxerga import montado em tempo de execução nem teste que só lê
arquivo; as cercas cobrem o segundo caso, e a `main` roda a suíte inteira.

**Os checks continuam existindo.** Os nomes `verify`, `invariants`, `e2e`,
`build-and-size` e `imagens-ok` aparecem em todo PR. Cada agregador só aceita o
pulo que a área declarou (os testes em `tests/unit/` que leem os workflows
prendem isso), e na `main` nenhum pulo é aceito.

---

## 2. Deploy automático (`.github/workflows/deploy-automatico.yml`)

### Como funciona

1. Um merge na `main` dispara `ci`, `e2e`, `perf` e `Publicar imagem Docker
   (GHCR)`. Na `main` todos rodam completos.
2. O job `juntar-manifestos` da publicação grava, no artefato `digests-imagens`
   daquele run, os digests de `deskcommcrm`, `deskcomm-worker` e
   `deskcomm-scheduler` daquele commit.
3. Cada um desses quatro workflows, ao terminar verde, dispara o
   `deploy-automatico`. O job `conferir` checa, para o **mesmo commit**:
   - que ele ainda é o topo da `main` (se a `main` andou, quem publica é o run
     do commit novo);
   - que o run mais recente de `ci`, `e2e`, `perf` e da publicação terminou
     `success`. Se algum ainda está rodando, sai sem fazer nada; o último a
     terminar faz o deploy.
4. O job `deploy` (um por vez, grupo `deploy-crm-arvisx`, nunca cancela um em
   andamento) baixa o artefato e roda `deploy/arvisx/crm/publicar-no-easypanel.py
   --publicar`, que faz pela API do Easypanel o mesmo que fazíamos à mão:
   lê o serviço `arvisx/crm`, troca `APP_IMAGE`, `WORKER_IMAGE` e
   `SCHEDULER_IMAGE` por `ghcr.io/barrospl/<imagem>@sha256:<digest>`, grava o
   env (`updateEnv`), relê e confere os 3 digests, e pede o `deployService`. Se
   os digests já são os que estão no ar, não publica de novo.
5. Depois do pedido, espera o CRM responder `/` 200 e `/app` 307
   (variável de repositório `CRM_URL`, padrão `https://crm.arvisx.com.br`).

As **migrações** não rodam no workflow: o init do serviço
(`deploy/arvisx/crm/init.sh`) as aplica quando o contêiner sobe.

Segredos usados: `EASYPANEL_URL` e `EASYPANEL_TOKEN` (já gravados no repo). O
log mostra só o nome de cada imagem e os 12 primeiros caracteres do digest antes
e depois; o env do serviço e o token nunca são impressos.

Só roda no repositório `BarrosPL/arvisx-crm`, e só para runs de push na `main`
desse repositório (nunca para fork nem para PR).

### Como desligar

Sem PR, pela variável de repositório:

```bash
gh variable set DEPLOY_AUTOMATICO --body off -R BarrosPL/arvisx-crm
```

Com ela em `off`, o job `conferir` sai sem publicar e escreve o motivo no
resumo. Para religar:

```bash
gh variable delete DEPLOY_AUTOMATICO -R BarrosPL/arvisx-crm
```

O `off` vale só para o disparo automático; o disparo manual (abaixo) continua
funcionando, para rollback.

### Como fazer rollback (ou um deploy manual)

Rode o workflow à mão com o SHA completo do commit que deve ir ao ar:

```bash
gh workflow run deploy-automatico.yml -R BarrosPL/arvisx-crm -f commit=<sha-de-40-caracteres>
```

O commit precisa estar contido na `main`, ter o CI completo verde e o artefato
`digests-imagens` da publicação (o artefato fica guardado por 90 dias; commits
anteriores a este workflow não têm artefato e voltam pelo caminho manual antigo,
trocando os digests no Easypanel). Para achar o commit que estava no ar antes,
veja o run anterior do `deploy-automatico` (o log mostra os digests antes e
depois) ou o histórico da `main`.

Rollback de imagem **não desfaz migração**: o banco continua na versão nova.

### Riscos conhecidos

- Exceção única (decisão do Lucas, 30/12/2026): o passo "O acervo de
  .changes/ cabe na tela da VPS?" do `ci`, que pede corte de release (e cortar
  release no fork colide com a numeração do upstream). Quando ele é o ÚNICO
  passo vermelho (jobs `verify-parte (1)` e o agregador `verify`), o `ci` conta
  como verde. Qualquer outro vermelho — inclusive o orçamento de tempo de uma
  parte — barra o deploy até alguém resolver.
- O PR de código não roda o e2e nem o build quando não mexe em tela, e não roda
  os testes que o grafo de import não alcança. Um defeito desses aparece na
  `main` e trava o deploy (não vai ao ar), mas a `main` fica vermelha até o
  conserto.
- O teste de saúde depois do deploy não prova que a versão nova já está
  servindo, só que o domínio continua respondendo o app.
