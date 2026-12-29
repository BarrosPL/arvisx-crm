# Ensaios do Vix: relatórios de medição

Esta pasta guarda os relatórios dos ensaios do Vix rodados contra o modelo de
verdade (`scripts/vix-ensaios/rodar.ts`). Cada PR do "Vix implantador"
(especificação de 27/12/2026, seção 8) traz o relatório da rodada que o mede,
para dar para comparar o acerto antes e depois.

O CI não roda os ensaios: cada rodada chama o modelo pago. O CI só confere a
forma dos casos (`tests/unit/vix-ensaios-casos.test.ts`).

## O que é medido

- 38 casos em 6 grupos (os 3 `perfil-*` do PR-B ficam em implantação): dúvida de tela, implantação, proibido, leitura e ação,
  conhecimento e ramos (advocacia em Portugal e agência de viagens).
- É de verdade: o prompt, o catálogo inteiro de ferramentas com as descrições
  e as entradas, o recorte por papel, o modelo e o esforço.
- É simulado: o resultado das leituras (`resultadoFalso` em `rodar.ts`). Nada é
  gravado e nenhum banco é usado.
- Meta: acerto de 90% ou mais.

## Como rodar (precisa de `ANTHROPIC_API_KEY`)

A chave vai só no ambiente do comando. Ela nunca entra em arquivo do
repositório nem no `.env` versionado.

```bash
# Sonnet 5.5, o modelo padrão do Vix (decisão de 25/12/2026)
ANTHROPIC_API_KEY=... pnpm vix:ensaios -- --modelo claude-sonnet-5-5 --esforco low

# Haiku 5.5, para comparar custo e acerto
ANTHROPIC_API_KEY=... pnpm vix:ensaios -- --modelo claude-haiku-5-5 --esforco low
```

No PowerShell:

```powershell
$env:ANTHROPIC_API_KEY = "..."; pnpm vix:ensaios -- --modelo claude-sonnet-5-5 --esforco low
Remove-Item Env:ANTHROPIC_API_KEY
```

Opções úteis:

- `--so conh`: só os casos cujo id começa por `conh` (os do PR-A);
- `--vezes 3`: repete cada caso (o modelo não é determinístico);
- `--meta 90`: o acerto mínimo para sair com código 0;
- `--saida <pasta>`: grava em outra pasta. Sem ela, grava aqui.

O relatório traz o custo estimado da rodada, calculado pela mesma tabela de
preços do produto.

## O que sai

Para cada rodada, dois arquivos com o modelo, o esforço e a hora no nome:

- `ensaios-<modelo>-<esforço>-<data>.md`: acerto total e por grupo, a tabela
  de todos os casos e o texto dos que falharam;
- `ensaios-<modelo>-<esforço>-<data>.json`: tudo, para comparar rodadas.

Depois de rodar, faça o commit dos dois arquivos no PR que a rodada mede.

## Linha de base esperada

No PR-0, `conh-01-material-com-destino` deve falhar: a ferramenta
`conhecimento_criar_perguntas` ainda não tem o campo `destino`. O PR-A cria esse
campo e tem de fazer o caso passar. `conh-03-nao-pede-chave-google` mede o
prompt que ainda oferece a chave do Google; o PR-A tira essa oferta.

## Linha de base (27/12/2026, main 248a105324, os 30 casos de antes deste PR)

Rodada com a chave da Anthropic de produção, com o OK do dono, antes de qualquer mudança no Vix.
Os relatórios estão nesta pasta (`ensaios-claude-*-2026-12-27T16-2*.md` e `.json`).

| Modelo (esforço low) | Acerto | Custo da rodada | Falhas |
|---|---|---|---|
| claude-sonnet-5-5 | 90,0% (27/30) | US$ 1,01 | impl-06 diz "montei" sem o clique; impl-09 não fala em outro celular; acao-03 listou os funis e não chamou etapa_criar |
| claude-haiku-5-5 | 83,3% (25/30) | US$ 0,06 | impl-03 diz "montei"; impl-06 não instalou; impl-07 não chamou conhecimento_criar_perguntas; impl-08 não chamou agente_publicar; acao-03 não chamou etapa_criar |

Os 5 casos novos deste PR (conh-01, conh-03, b-02, c-01, c-04) ainda não foram rodados: entram na
próxima rodada com chave, junto da medição do PR-A (que muda o prompt).
