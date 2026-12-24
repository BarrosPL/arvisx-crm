# Kit dos painéis (`components/painel`)

Peças comuns para transformar uma tela de métricas em painel (dashboard), seguindo os protótipos aprovados em
`docs/arvisx/prototipo/dashboards/` (o `dash.css` e o `dash.js` de lá viraram estas peças).

```tsx
import { CartaoDeNumero, CurvaDoPeriodo, GradeDoPainel /* … */ } from "@/components/painel";
```

Regras que valem para todas:

- **Só remontam o que a tela já calcula.** Nenhuma peça busca dado. Passe os números que a tela já tem.
- **Cores só por token.** As séries usam `--color-grafico-*` de `app/globals.css` (claro e escuro). Não escreva hex.
- **Textos já traduzidos.** Rótulo, título e mensagem chegam prontos (`t("…")`). Os textos próprios do kit ("Sem dados no período", "Ver em tabela", "Carregando…", "Total", "Período") já têm en/es.
- **Celular:** tudo cabe em 390px, alvos de toque de 44px abaixo de 1024px, e a grade empilha.
- **Testes:** cada peça tem um `*.test.tsx` aqui ao lado. Atributos estáveis para medir: `data-valor`, `data-destaque`, `data-parte`, `data-fracao`, `data-largura`, `data-percentual`, `data-meta-atingida`, `data-estado-vazio`, `data-mini-curva`, `data-esqueleto`. Toda peça aceita `testId`.

## Reaproveitado do app (não duplicar)

| Precisa de | Use |
|---|---|
| esqueleto de um bloco qualquer | `Skeleton` (`components/ui/skeleton.tsx`). `EsqueletoDoPainel` monta sobre ele |
| abas que trocam a seção inteira | `Tabs` (`components/ui/tabs.tsx`). `SeletorSegmentado` é para trocar a medida do mesmo gráfico |
| fileira simples de números sem destaque e sem curva | `Contadores` (`components/ui/contadores.tsx`) |
| aviso amarelo (`.callout`) | `Aviso` (`components/ui/aviso.tsx`) |
| lista de registros (vendas, campanhas) que vira cartão no celular | `TABELA_LISTA_NO_CELULAR` (`components/area/lista-no-celular`) |
| dinheiro | `formatCents` / `formatCentsSemCentavos` (`lib/money.ts`), também em `useFormatosDoPainel().dinheiro*` |

---

## `useFormatosDoPainel()` / `formatosDoPainel(tag)`

Formatos no idioma da sessão. Ausente vira "—".

| função | exemplo pt-BR |
|---|---|
| `inteiro(v)` | `1234` → `1.234` |
| `porcentagem(fracao, casas = 1)` | `0.622` → `62,2%` (recebe **fração**) |
| `compacto(v)` | `12500` → `12,5 mil` (eixo) |
| `dinheiro(centavos, moeda)` | `formatCents` |
| `dinheiroSemCentavos(centavos, moeda)` | `formatCentsSemCentavos` |
| `dinheiroCompacto(centavos, moeda)` | `€ 12 mil` (eixo) |

## Paleta (`paleta.ts`)

`corDaSerie(i)` devolve a cor na **ordem fixa** (1 verde, 2 azul, 3 laranja, 4 roxo, 5 âmbar). Da 6ª em diante devolve `COR_ANTERIOR`
(que serve para "Outros"). Também exporta `CORES_DAS_SERIES`, `COR_ANTERIOR` (cinza recessivo para período anterior, perdidos e
"automático"), `COR_DA_GRADE` e `CORES_ORDINAIS` (rampa do funil). A paleta foi validada com o validador da skill dataviz nos dois temas.
No claro a série 5 fica abaixo de 3:1, por isso o kit sempre mostra legenda com valor ou a tabela.
**A cor segue a entidade**: se um filtro pode tirar uma série, passe `cor: corDaSerie(indiceFixoDaEntidade)`.
Para cor de canal (WhatsApp, Instagram), use `var(--color-canal-*)`. Para cor de status (ganho, perdido), use `var(--color-success)` e as outras de status.

---

## `GradeDoPainel` + `CelulaDoPainel` + `FaixaDeNumeros`

Grade `.dgrid`: 12 colunas a partir de 1024px. Abaixo disso, tudo empilha.

- `CelulaDoPainel` · `colunas?: 3|4|5|6|7|8|12` (padrão 12), mais os atributos de `div`.
- `FaixaDeNumeros` (`.kpis`) · `colunas?: 2..6` (padrão 4, no computador), `umaColunaNoCelular?`, `rotulo?` (`aria-label` do grupo).
  No celular ficam 2 por linha.

```tsx
<FaixaDeNumeros colunas={4} rotulo={t("Números do período")}>{/* CartaoDeNumero × 4 */}</FaixaDeNumeros>
<GradeDoPainel>
  <CelulaDoPainel colunas={4}><CartaoDoPainel titulo={t("Tags que mais vendem")}>…</CartaoDoPainel></CelulaDoPainel>
  <CelulaDoPainel colunas={8}>…</CelulaDoPainel>
</GradeDoPainel>
```

## `CartaoDeNumero`

O `.kpi`: rótulo, número grande, variação, nota e mini-curva.

| prop | tipo | |
|---|---|---|
| `rotulo` | node | |
| `valor` | node \| null | já formatado. `null`/`undefined`/`""` mostram "—" (o `0` aparece como `0`) |
| `nota?` | node | linha pequena, ex.: "23 ganhos · 14 perdidos" |
| `variacao?` | `{ texto, sentido: "alta" \| "baixa" }` | ▲ verde / ▼ vermelho |
| `curva?` | `number[]` | mini-curva com os **mesmos** valores do gráfico da tela |
| `destaque?` | bool | `kpi--hero` (fundo ouro, número maior) |
| `carregando?` | bool | troca o número por esqueleto |
| `extra?` | node | conteúdo no fim, ex.: `<BarraDeProporcao>` |

```tsx
<CartaoDeNumero rotulo={t("Valor vendido")} valor={f.dinheiro(total, moeda)} destaque curva={serie.map((p) => p.centavos)} />
<CartaoDeNumero rotulo={t("Conversão")} valor={f.porcentagem(conv)} nota={`${f.inteiro(g)} ${t("ganhos")} · ${f.inteiro(p)} ${t("perdidos")}`} />
```

`MiniCurva` (`valores`, `cor?`) também é exportada sozinha.

## `CartaoDoPainel`

O `.dcard`: `titulo?`, `subtitulo?`, `ferramentas?` (ficam à direita e ocupam a linha inteira no celular), `rodape?`,
`plano?` (sem borda nem fundo), `children`, mais os atributos de `section`.

```tsx
<CartaoDoPainel titulo={t("Vendas por dia")} ferramentas={<SeletorSegmentado …/>} rodape={t("…")}>…</CartaoDoPainel>
```

## `SeletorSegmentado`

O `.seg`: um grupo de botões com `aria-pressed`.

| prop | tipo |
|---|---|
| `opcoes` | `{ valor: T; rotulo: node; testId?; desabilitada? }[]` |
| `valor` / `aoMudar(valor)` | controlado. Clicar na opção que já está ativa não chama `aoMudar` |
| `rotulo` | `aria-label` do grupo (obrigatório) |
| `testId?` | |

```tsx
<SeletorSegmentado
  rotulo={t("Medida")}
  valor={metrica}
  aoMudar={setMetrica}
  opcoes={[{ valor: "valor", rotulo: t("Valor"), testId: "metrica-valor" }, { valor: "vendas", rotulo: t("Quantidade"), testId: "metrica-vendas" }]}
/>
```

Se a tela já tinha `data-testid` nos botões, passe o mesmo em `testId` para o e2e continuar valendo.

## `BarraDeProporcao`

O `.segbar`: mostra a parte de cada item no todo (até 6 partes).

| prop | tipo | |
|---|---|---|
| `partes` | `{ rotulo: string; valor: number; cor? }[]` | sem `cor`, usa `corDaSerie(i)` |
| `alta?` | bool | 22px em vez de 14px |
| `semLegenda?` | bool | quando a tela já escreve os números ao lado |
| `formatarValor?` | `(v) => string` | põe o valor absoluto na legenda: "1.200 · 62%" |

A barra tem `role="img"` e um `aria-label` como "Ganhos 62%, Perdidos 38%". Com total 0, o trilho fica vazio e a legenda mostra 0%.
A função pura `fracoesDasPartes(valores)` também é exportada.

```tsx
<BarraDeProporcao alta partes={[{ rotulo: t("Ganhos"), valor: w, cor: corDaSerie(0) }, { rotulo: t("Perdidos"), valor: l, cor: COR_ANTERIOR }]} />
```

## `BarrasDeRanking`

O `.hbars` (ranking em barras horizontais, HTML) e, com `variante="funil"`, o `.funnel`.

| prop | tipo | |
|---|---|---|
| `linhas` | `LinhaDoRanking[]` | ver abaixo |
| `maximo?` | number | topo da escala (padrão: o maior valor) |
| `cor?` | string | cor de todas as barras (padrão: série 1; no funil, a rampa ordinal) |
| `variante?` | `"ranking" \| "funil"` | |
| `textoVazio?` | node | sem linhas, mostra `EstadoVazio` |
| `rotulo?` | string | `aria-label` da lista |

`LinhaDoRanking`: `{ chave?, rotulo, valor, exibicao?, sub?, depois?, cor?, aoClicar?, href?, dica?, testId? }`.
Com `aoClicar`, a linha vira botão. Com `href`, vira link do Next. Nos dois casos, o alvo tem 44px no celular.

```tsx
<BarrasDeRanking
  linhas={tags.map((x) => ({ chave: x.tag, rotulo: x.tag, valor: x.centavos, exibicao: f.dinheiro(x.centavos, moeda), depois: `· ${x.vendas}`, aoClicar: () => filtrarTag(x.tag), dica: t("Ver as vendas desta tag") }))}
/>
```

## `BarraDeMeta`

O `.goal`, medidor de meta. O kit calcula o % e desenha. Os textos vêm da tela.

| prop | tipo | |
|---|---|---|
| `nome` | node | |
| `atual`, `meta` | number, number \| null | meta ≤ 0 ou ausente mostra "—" e o trilho vazio |
| `sufixoDoPercentual?` | node | ex.: `t("da meta")` |
| `esquerda?` / `direita?` | node | linha de baixo ("€ x de € y vendidos" / "Faltam …") |
| `nota?` | node | ex.: "No ritmo atual, …" |
| `marcador?` | 0..1 | tique de referência no trilho |

Acima de 100%, o número aparece como é (ex.: 105%), o trilho para em 100% e fica verde (`--color-success`).
O trilho tem `role="progressbar"`. A função pura `fracaoDaMeta(atual, meta)` também é exportada.

## `CurvaDoPeriodo` e `BarrasPorDia` (recharts)

Gráficos do período. Props em comum:

| prop | tipo | |
|---|---|---|
| `rotulos` | `string[]` | rótulo curto de cada ponto, no eixo X |
| `rotulosLongos?` | `string[]` | usados na dica e na tabela (padrão: `rotulos`) |
| `series` | `{ nome; valores: (number\|null)[]; cor? }[]` | um valor por rótulo |
| `titulo` | string | nome acessível do gráfico (obrigatório) |
| `formatarValor?` / `formatarEixo?` | `(v) => string` | padrão: inteiro / compacto. Para dinheiro: `(v) => f.dinheiro(v, moeda)` / `(v) => f.dinheiroCompacto(v, moeda)` |
| `rotuloDoEixo?` | string | cabeçalho da 1ª coluna da tabela (padrão `t("Período")`) |
| `semTabela?` | bool | tira o "Ver em tabela" (só quando a tela já mostra a tabela com os mesmos números) |
| `textoVazio?` | node | sem pontos ou com tudo zero, mostra `EstadoVazio` com este texto |
| `classeDaAltura?` | string | padrão `h-[180px] lg:h-[220px]` |

O que já vem pronto: grade só horizontal, um eixo Y só, dica com a cor e o valor de cada série (e o total, quando empilhado),
legenda quando há 2 séries ou mais, `role="group"` com `aria-label`, e "Ver em tabela" (`VerEmTabela`) que mostra só os pontos com algum valor.

- `CurvaDoPeriodo`: cada série aceita também `area?` (padrão: só a 1ª tem área) e `tracejada?` (para referência ou período anterior).
- `BarrasPorDia`: `empilhadas?` (só a ponta de cima arredonda, e a tabela ganha a coluna Total) e `destaque?` (índice de uma coluna em destaque, com uma série só; as outras ficam cinza).

```tsx
<CurvaDoPeriodo
  titulo={t("Vendas por dia")}
  rotulos={serie.map((p) => rotuloCurto(p.chave))}
  rotulosLongos={serie.map((p) => rotuloLongo(p.chave))}
  series={[{ nome: t("Valor"), valores: serie.map((p) => p.centavos) }]}
  formatarValor={(v) => f.dinheiro(v, moeda)}
  formatarEixo={(v) => f.dinheiroCompacto(v, moeda)}
  textoVazio={t("Nenhuma venda no período.")}
/>
<BarrasPorDia empilhadas titulo={t("Conversas por dia")} rotulos={dias} series={[{ nome: "Meta Ads", valores: m }, { nome: "Google Ads", valores: g }, { nome: t("Outras origens"), valores: o, cor: COR_ANTERIOR }]} />
```

## `Legenda`

`itens: { rotulo; cor; valor?; linha? }[]`. O texto usa a cor de texto. Só o quadradinho (ou o traço, com `linha`) leva a cor da série.

## `VerEmTabela`

`details` "Ver em tabela" com uma tabela pequena: `colunas: node[]` (da 2ª em diante, alinhadas à direita), `linhas: node[][]`,
`rotulo?`, `legenda?` (`caption` só para leitor de tela). Os gráficos já usam esta peça. Use sozinha quando um bloco desenhado precisar do texto equivalente.

## `EstadoVazio`

`texto?` (padrão: `t("Sem dados no período")`), `compacto?` (sem altura mínima e sem borda). Serve para "não tem nada". Para "está carregando", use o esqueleto.

## `EsqueletoDoPainel`

`forma: "numeros" | "grafico" | "ranking"`, `quantidade?` (cartões, padrão 4; linhas, padrão 5). Tem `role="status"`, `aria-busy` e o texto "Carregando…" para leitor de tela.

```tsx
{carregando ? <EsqueletoDoPainel forma="numeros" /> : <FaixaDeNumeros>…</FaixaDeNumeros>}
```
