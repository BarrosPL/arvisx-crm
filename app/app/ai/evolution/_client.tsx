"use client";

import * as React from "react";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  CurvaDoPeriodo,
  EsqueletoDoPainel,
  FaixaDeNumeros,
  GradeDoPainel,
  corDaSerie,
  useFormatosDoPainel,
} from "@/components/painel";
import { EvolutionGaps } from "@/components/ai/EvolutionGaps";
import { EvolutionTimeline } from "@/components/ai/EvolutionTimeline";
import { useEvolution } from "@/hooks/ai/useEvolution";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import type { EvolutionPayload } from "@/lib/ai/evolution/aggregate";
import { useT } from "@/hooks/i18n/useT";
import { avisoDaTaxaDePassagens } from "@/lib/metrics/aviso-do-registro-de-passagens";

/**
 * O painel responde UMA pergunta do dono do negócio: "o que meu agente aprendeu
 * este mês, e o que melhorou?".
 *
 * Desde o painel aprovado (protótipo `docs/arvisx/prototipo/dashboards/evolucao-ia.html`)
 * a ordem é RESULTADO primeiro: o que mudou no resultado (5 números, negócios
 * fechados em destaque) → o que ele fez (3 linhas lado a lado + rankings) → o que
 * aprendeu → o que ainda trava. Nenhum número, texto ou link saiu; só mudaram de
 * lugar e de forma.
 *
 * Regra de escrita: TODO número leva uma frase dizendo o que ele significa.
 * Quem construiu o sistema entende "handoff rate"; o dono da clínica entende
 * "casos que precisaram de uma pessoa". A tela é escrita para o segundo.
 */

// DÓLAR: `outcome.cost_cents` vem de `llm_calls`, que `pricing.ts` grava em centavo de USD.
const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });

/**
 * O bloco se chama "o que MUDOU", mas o payload traz um período só — não há
 * comparação embutida. Em vez de prometer uma variação que a tela não calcula,
 * a descrição diz como o dono do negócio consegue a comparação com as próprias
 * mãos. Prometer a mais é o defeito que esta fase passou o dia consertando.
 */
const DESCRICAO_RESULTADO =
  "O que aconteceu com os seus negócios neste período. Para saber se melhorou, mude as datas acima e compare com o mês anterior.";

/**
 * Os três primeiros números deste bloco vêm de `lead_state_transitions`, e o
 * ÚNICO escritor dessa tabela no repo é a máquina de estados do agente
 * (`lib/agent-engine/agent/lead-state.ts`). Atendente arrastando cartão no
 * Kanban não gera linha nenhuma ali. Sem esta ressalva, um mês em que a equipe
 * fechou doze negócios na mão apareceria como "0" num bloco chamado "o que
 * mudou no resultado" — e o dono do negócio concluiria que o mês foi zero.
 *
 * O vocabulário também é deliberado: o bloco 4 usa "funil"/"etapa" para
 * `crm_pipelines`/`crm_stages` e "passo do atendimento" para o estado do agente.
 * Chamar isto de "avanço no funil" faria a mesma tela dizer que os cartões
 * andaram e que os cartões não andam.
 */
const SIGNIFICA_GANHOS =
  "Clientes que o agente marcou como fechados. Negócio que a sua equipe fechou na mão, movendo o cartão no quadro, não entra aqui.";
const SIGNIFICA_PERDIDOS =
  "Clientes que o agente marcou como perdidos — contraponto necessário, porque ganhos sem perdidos ao lado enganam. Também não conta o que a sua equipe marcou na mão.";
/**
 * "Avanço" prometeria DIREÇÃO, e o dado não tem: `stage_transitions` é o total
 * de transições, e o grafo do funil do agente permite `qualquer → lost`. Num mês
 * de 1 ganho e 5 perdas, 6 das transições seriam justamente os desfechos — e 5
 * delas, perdas contadas como avanço. A redação neutra é a única fiel.
 */
const SIGNIFICA_MUDANCAS =
  "Quantas vezes o agente registrou que um cliente mudou de passo no atendimento — o sinal de que a conversa andou, e não só aconteceu. Inclui as mudanças para fechado e para perdido, então não leia como só progresso. Cartão movido à mão no quadro não entra aqui.";

/** Uma linha de `passagens_de_atendimento` por passagem (`fn_passagens_para_pessoa`). */
const SIGNIFICA_AJUDA =
  "Conversas que o agente passou para um atendente humano, a cada 100 mensagens recebidas. Cada passagem registrada conta uma vez; a mesma conversa pode ter mais de uma.";

/**
 * Uma ajuda em 5.000 mensagens é 0,02 a cada 100 — com uma casa decimal isso
 * vira "0", que lê como "nunca precisou de gente". É o mesmo zero lisonjeiro
 * dos outros números do bloco, só que produzido pelo formatador. Exportada por
 * ser o único jeito de alcançar o ramo `< 0,1`: a org de prova não o produz.
 */
export function taxaDeAjuda(
  rate: number | null,
  t: (texto: string) => string = (texto) => texto,
  idioma = "pt-BR",
): string {
  if (rate === null) return "—";
  if (rate <= 0) return "0";
  const porCem = rate * 100;
  if (porCem < 0.1) return t("menos de 0,1 a cada 100");
  return `${porCem.toLocaleString(idioma, { maximumFractionDigits: 1 })} ${t("a cada 100")}`;
}

/**
 * Sem atendimento nenhum no período, "0 casos precisaram de uma pessoa" LÊ como
 * "sua IA deu conta de tudo" — a mentira mais lisonjeira que este bloco poderia
 * contar, e a mais fácil de acreditar. O zero continua lá (é o valor certo); o
 * que muda é a frase que diz do que ele é feito.
 */
const DESCRICAO_RESULTADO_SEM_ATIVIDADE =
  "Não houve atendimento neste período, então os zeros abaixo querem dizer \"nada aconteceu\", e não \"foi mal\". Mude as datas acima para um período com movimento.";

/**
 * A escolha da descrição olha SÓ `messages_received`, e recebe o `outcome`
 * inteiro de propósito: é o que torna sabotável — se alguém voltar a somar
 * `cost_cents` aqui, o teste fica vermelho.
 *
 * O guarda anterior usava custo como SUBSTITUTO de "houve atendimento", e
 * substituto não é evidência: `llm_calls` inclui `connection_test` (script de
 * ops) e as chamadas do flywheel, cujo cron julga turnos PASSADOS e carimba o
 * custo no dia em que rodou. Num período sem atendimento nenhum, o custo do cron
 * apagaria justamente a ressalva que existe para impedir a leitura lisonjeira.
 * O fato exato já era calculado na rota; só faltava chegar ao payload.
 */
export function descricaoResultado(
  outcome: EvolutionPayload["outcome"],
  t: (texto: string) => string = (texto) => texto,
  recebidasIncompletas = false,
): string {
  // Contagem de mensagens que falhou dá 0, e 0 aqui viraria "não houve
  // atendimento" — uma afirmação sem evidência (#5016). Sem a contagem, a frase
  // neutra.
  if (recebidasIncompletas) return t(DESCRICAO_RESULTADO);
  return t(outcome.messages_received > 0 ? DESCRICAO_RESULTADO : DESCRICAO_RESULTADO_SEM_ATIVIDADE);
}


function diaCurto(s: string, idioma: string): string {
  return new Date(`${s}T00:00:00Z`).toLocaleDateString(idioma, {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
}

function Bloco({
  titulo,
  descricao,
  children,
  testId,
}: {
  titulo: string;
  descricao: string;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3" data-testid={testId}>
      <div>
        <h2 className="font-display text-xl leading-tight font-[650]">{titulo}</h2>
        <p className="mt-1 text-sm text-text-subtle">{descricao}</p>
      </div>
      {children}
    </section>
  );
}

/**
 * Estado vazio que ENSINA. Um traço mudo aqui seria falha de produto: num tenant
 * recém-instalado o vazio é a REGRA, não a exceção, e é a primeira coisa que o
 * dono do negócio vê. Então o vazio diz o que é aquilo, por que está vazio, e
 * qual é a tela onde ele deixa de estar.
 */
function Vazio({
  texto,
  acoes,
}: {
  texto: string;
  acoes?: Array<{ href: string; label: string }>;
}) {
  return (
    <div className="flex flex-col items-start gap-2 p-1">
      <p className="text-sm leading-relaxed text-text-muted">{texto}</p>
      {acoes && acoes.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {acoes.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline underline-offset-4 lg:min-h-0"
            >
              {a.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Um gráfico do dia a dia: uma série só, sempre na cor da série 1 (cada gráfico
 * mede uma coisa — cores diferentes sugeririam que se comparam), com o total do
 * período na etiqueta à direita do título.
 */
function GraficoDiario({
  titulo,
  significa,
  dados,
  vazio,
  testId,
}: {
  titulo: string;
  significa: string;
  dados: Array<{ day: string; value: number }>;
  vazio: React.ReactNode;
  testId?: string;
}) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const f = useFormatosDoPainel();
  const temDado = dados.some((p) => p.value > 0);
  const total = dados.reduce((acc, p) => acc + p.value, 0);
  return (
    <CartaoDoPainel
      className="h-full"
      data-testid={testId}
      titulo={titulo}
      subtitulo={significa}
      ferramentas={
        temDado ? (
          <div>
            <span
              data-total
              className="inline-flex h-[22px] items-center gap-1 rounded-full bg-surface-elevated px-2 text-xs font-bold text-text-muted tabular-nums"
            >
              {f.inteiro(total)} {t("no período")}
            </span>
          </div>
        ) : undefined
      }
    >
      {!temDado ? (
        vazio
      ) : (
        <CurvaDoPeriodo
          titulo={titulo}
          rotulos={dados.map((p) => diaCurto(p.day, tagDoIdioma))}
          series={[{ nome: titulo, valores: dados.map((p) => p.value), cor: corDaSerie(0) }]}
          formatarValor={(v) => `${f.inteiro(v)} ${t("no dia")}`}
          classeDaAltura="h-[140px] lg:h-[150px]"
        />
      )}
    </CartaoDoPainel>
  );
}

function Ranking({
  titulo,
  significa,
  contagem,
  vazio,
  cor,
}: {
  titulo: string;
  significa: string;
  contagem: Record<string, number>;
  vazio: React.ReactNode;
  cor?: string;
}) {
  const linhas = Object.entries(contagem)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  return (
    <CartaoDoPainel className="h-full" titulo={titulo} subtitulo={significa}>
      {linhas.length === 0 ? (
        vazio
      ) : (
        <BarrasDeRanking
          rotulo={titulo}
          cor={cor}
          linhas={linhas.map(([nome, qtd]) => ({ chave: nome, rotulo: nome, valor: qtd }))}
        />
      )}
    </CartaoDoPainel>
  );
}

function Carregando() {
  return (
    <div className="flex flex-col gap-4" data-testid="evolution-carregando">
      <EsqueletoDoPainel forma="numeros" quantidade={5} />
      <EsqueletoDoPainel forma="grafico" />
    </div>
  );
}

/**
 * De tabela para o nome do bloco na tela (#5016). A rota avisa pela TABELA que
 * veio cortada ou falhou; o dono do negócio não sabe o que é `ai_router_decisions`,
 * sabe o que é "Conversas encaminhadas". Os rótulos são os mesmos dos cards,
 * então a tradução já existe. Uma tabela pode alimentar mais de um card, e três
 * tabelas alimentam o mesmo (a taxa de ajuda): o aviso lista cada nome uma vez.
 */
const ROTULO_DO_BLOCO = {
  regras: "Regras que você ensinou",
  melhorias: "Melhorias que você aprovou",
  instaladas: "Habilidades instaladas",
  linhaDoTempo: "Linha do tempo do aprendizado",
  usadas: "Habilidades usadas",
  maisUsadas: "Habilidades mais usadas",
  encaminhadas: "Conversas encaminhadas",
  assuntos: "Assuntos mais procurados",
  materiais: "Consultas aos seus materiais",
  equipe: "Consultas da equipe ao acervo",
  fechados: "Negócios fechados pelo agente",
  perdidos: "Negócios perdidos pelo agente",
  mudancas: "Mudanças de passo no atendimento",
  custo: "Custo da IA no período",
  ajuda: "Casos que precisaram de uma pessoa",
  resultado: "O que mudou no resultado",
  travando: "O que está travando",
} as const;

type Bloco = keyof typeof ROTULO_DO_BLOCO;

/**
 * Cada tabela → TODO bloco da tela que ela alimenta. Faltar um aqui é o bloco
 * mostrar recorte sem aviso — o defeito que esta faixa existe para impedir.
 * `messages` também decide a frase do bloco de resultado ("não houve
 * atendimento"), e `ai_router_decisions`, `knowledge_searches` e `crm_stages`
 * alimentam as lacunas de "O que está travando".
 */
const BLOCOS_DA_FONTE: Record<string, Bloco[]> = {
  org_memory_entries: ["regras", "linhaDoTempo"],
  flywheel_distiller_proposals: ["melhorias", "linhaDoTempo"],
  skill_pointers: ["instaladas", "linhaDoTempo"],
  skill_activations: ["usadas", "maisUsadas"],
  ai_router_decisions: ["encaminhadas", "assuntos", "travando"],
  knowledge_searches: ["materiais", "equipe", "travando"],
  lead_state_transitions: ["fechados", "perdidos", "mudancas"],
  llm_calls: ["custo"],
  messages: ["ajuda", "resultado"],
  passagens_de_atendimento: ["ajuda"],
  crm_stages: ["travando"],
};

/** Fontes sem janela de data: encurtar o período não as completa. */
const FONTES_SEM_DATA = new Set(["crm_stages"]);

/** As duas contagens da taxa de ajuda. */
const FONTES_DA_AJUDA = new Set(["messages", "passagens_de_atendimento"]);

/** As fontes de onde "O que está travando" tira as lacunas e a boa notícia. */
const FONTES_DAS_LACUNAS = new Set(["ai_router_decisions", "knowledge_searches", "crm_stages"]);

function nomesDosBlocos(fontes: EvolutionPayload["fontes_incompletas"], t: (s: string) => string): string {
  const blocos: Bloco[] = [];
  for (const f of fontes) {
    for (const b of BLOCOS_DA_FONTE[f.fonte] ?? []) if (!blocos.includes(b)) blocos.push(b);
  }
  return blocos.map((b) => t(ROTULO_DO_BLOCO[b])).join(", ");
}

/**
 * Número cortado ou zerado por falha não pode passar por número exato (#5016):
 * a rota devolve as fontes incompletas e esta faixa nomeia os blocos afetados.
 * Sem fonte incompleta, não aparece nada.
 */
export function AvisoDeFontesIncompletas({ fontes }: { fontes: EvolutionPayload["fontes_incompletas"] }) {
  const t = useT();
  const cortadas = fontes.filter((f) => f.motivo === "cortada");
  const falharam = fontes.filter((f) => f.motivo === "falhou");
  if (cortadas.length === 0 && falharam.length === 0) return null;

  return (
    <Card className="flex flex-col gap-2 border-warning bg-warning-bg p-4 text-sm text-warning-fg" role="status">
      {cortadas.length > 0 && (
        <p data-testid="evolution-fontes-cortadas">
          {t("Este período tem mais registros do que o painel consegue ler de uma vez. Estes números mostram só uma parte:")}{" "}
          <strong>{nomesDosBlocos(cortadas, t)}</strong>
          {cortadas.some((f) => !FONTES_SEM_DATA.has(f.fonte)) && (
            <> {t("Nos blocos que dependem das datas, encurte o período para ver tudo.")}</>
          )}
        </p>
      )}
      {falharam.length > 0 && (
        <p data-testid="evolution-fontes-falharam">
          {t("Não foi possível ler agora, e estes números podem aparecer zerados ou incompletos — recarregue a página em alguns instantes:")}{" "}
          <strong>{nomesDosBlocos(falharam, t)}</strong>
        </p>
      )}
    </Card>
  );
}

export function EvolutionClient({ defaultRange }: { defaultRange: { from: string; to: string } }) {
  const t = useT();
  const [from, setFrom] = React.useState(defaultRange.from);
  const [to, setTo] = React.useState(defaultRange.to);
  const q = useEvolution({ from, to });

  return (
    <div className="flex min-w-0 flex-col gap-6 lg:gap-8">
      <Card className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-end sm:gap-4 lg:px-[18px]">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("Período analisado")}</p>
          <p className="text-xs text-text-muted">
            {t(
              "Todos os números desta página são só deste intervalo. Mude as datas para comparar um mês com o outro.",
            )}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="evolution-de" className="text-xs text-text-muted">
              {t("De")}
            </Label>
            <Input
              id="evolution-de"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="evolution-ate" className="text-xs text-text-muted">
              {t("Até")}
            </Label>
            <Input
              id="evolution-ate"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {q.error ? (
        <Card className="p-6 text-sm" data-testid="evolution-erro">
          {t(
            "Não conseguimos carregar os números agora. Recarregue a página em alguns instantes — se continuar assim, avise quem cuida da sua instalação.",
          )}
        </Card>
      ) : !q.data ? (
        <Carregando />
      ) : (
        <>
          <AvisoDeFontesIncompletas fontes={q.data.fontes_incompletas ?? []} />
          <Conteudo payload={q.data} />
        </>
      )}
    </div>
  );
}

function Conteudo({ payload }: { payload: NonNullable<ReturnType<typeof useEvolution>["data"]> }) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const f = useFormatosDoPainel();
  const { learned, activity, outcome, gaps } = payload;
  const incompletas = payload.fontes_incompletas ?? [];
  const recebidasIncompletas = incompletas.some((x) => x.fonte === "messages");
  // A taxa de ajuda é razão de duas contagens: qualquer uma que falhou faz o
  // número não querer dizer nada — um 0 ali seria "ninguém precisou de pessoa".
  const ajudaIncompleta = incompletas.some(
    (x) => x.motivo === "falhou" && FONTES_DA_AJUDA.has(x.fonte),
  );
  const lacunasIncompletas = incompletas.some((x) => FONTES_DAS_LACUNAS.has(x.fonte));

  const soma = (s: Array<{ value: number }>) => s.reduce((a, p) => a + p.value, 0);
  // Contagens SEPARADAS, não um booleano só: cada frase de "nada travando" é uma
  // afirmação sobre uma fonte diferente, e um guarda único as autorizaria todas
  // com a evidência de uma. Ver o comentário em EvolutionGaps.
  const buscas = soma(activity.series.knowledge_searches);
  const decisoes = soma(activity.series.router_decisions);

  return (
    <>
      <Bloco
        testId="bloco-resultado"
        titulo={t("O que mudou no resultado")}
        descricao={descricaoResultado(outcome, t, recebidasIncompletas)}
      >
        <FaixaDeNumeros colunas={5} rotulo={t("O que mudou no resultado")}>
          <CartaoDeNumero
            destaque
            rotulo={t("Negócios fechados pelo agente")}
            valor={f.inteiro(outcome.won)}
            nota={t(SIGNIFICA_GANHOS)}
          />
          <CartaoDeNumero
            rotulo={t("Negócios perdidos pelo agente")}
            valor={f.inteiro(outcome.lost)}
            nota={t(SIGNIFICA_PERDIDOS)}
          />
          <CartaoDeNumero
            rotulo={t("Mudanças de passo no atendimento")}
            valor={f.inteiro(outcome.stage_transitions)}
            nota={t(SIGNIFICA_MUDANCAS)}
          />
          <CartaoDeNumero
            rotulo={t("Casos que precisaram de uma pessoa")}
            valor={ajudaIncompleta ? t("Indisponível agora") : taxaDeAjuda(outcome.handoff_rate, t, tagDoIdioma)}
            nota={(() => {
              // Upstream 1.179: a ressalva de quando o registro de passagens
              // começou, logo abaixo do número e antes do que ele significa.
              const aviso = ajudaIncompleta
                ? null
                : avisoDaTaxaDePassagens(
                    outcome.passagens_registro_desde,
                    payload.range,
                    // Dia UTC, como o período e os gráficos desta tela.
                    (iso) => new Date(iso).toLocaleDateString(tagDoIdioma, { timeZone: "UTC" }),
                    t,
                  );
              return (
                <>
                  {aviso ? <span className="mb-1 block text-text">{aviso}</span> : null}
                  {t(SIGNIFICA_AJUDA)}
                </>
              );
            })()}
          />
          <CartaoDeNumero
            rotulo={t("Custo da IA no período")}
            valor={usd.format(outcome.cost_cents / 100)}
            nota={t("O que você pagou aos provedores de IA para tudo isto acontecer.")}
          />
        </FaixaDeNumeros>
      </Bloco>

      <Bloco
        testId="bloco-fez"
        titulo={t("O que ele fez")}
        descricao={t("O trabalho do dia a dia: quantas vezes ele usou cada recurso que você deu a ele.")}
      >
        <GradeDoPainel>
          <CelulaDoPainel colunas={4}>
            <GraficoDiario
              testId="grafico-habilidades-usadas"
              titulo={t("Habilidades usadas")}
              significa={t(
                "Quantas vezes o agente puxou uma habilidade especializada para dar conta da conversa.",
              )}
              dados={activity.series.skill_activations}
              vazio={
                <Vazio
                  texto={t(
                    "Nenhuma habilidade foi usada. Ou o agente ainda não tem nenhuma instalada, ou as conversas do período não pediram nenhuma.",
                  )}
                  acoes={[{ href: "/app/ai/skills", label: t("Ver habilidades disponíveis") }]}
                />
              }
            />
          </CelulaDoPainel>
          <CelulaDoPainel colunas={4}>
            <GraficoDiario
              testId="grafico-conversas-encaminhadas"
              titulo={t("Conversas encaminhadas")}
              significa={t(
                "Quantas vezes o sistema leu o que o cliente queria e escolheu qual atendimento devia responder.",
              )}
              dados={activity.series.router_decisions}
              vazio={
                <Vazio
                  texto={t(
                    "Nenhuma conversa foi encaminhada. Isso só acontece em números que têm um roteador configurado — sem ele, tudo cai no atendimento padrão.",
                  )}
                  acoes={[{ href: "/app/ai/routers", label: t("Configurar um roteador") }]}
                />
              }
            />
          </CelulaDoPainel>
          <CelulaDoPainel colunas={4}>
            <GraficoDiario
              testId="grafico-consultas-materiais"
              titulo={t("Consultas aos seus materiais")}
              significa={t(
                "Quantas vezes o agente foi procurar a resposta no que você escreveu, em vez de improvisar.",
              )}
              dados={activity.series.knowledge_searches}
              vazio={
                <Vazio
                  texto={t(
                    "O agente não consultou seus materiais. Ou não há nada publicado na base de conhecimento, ou as conversas não chegaram a precisar.",
                  )}
                  acoes={[{ href: "/app/ai/knowledge/sources", label: t("Publicar material") }]}
                />
              }
            />
          </CelulaDoPainel>
        </GradeDoPainel>
        {/* Série SEPARADA de propósito (#1877): a busca de quem atende não é
            trabalho do agente nem pergunta de cliente, e somá-la ao gráfico
            acima faria o painel mentir sobre os dois. */}
        <GraficoDiario
          testId="grafico-consultas-equipe"
          titulo={t("Consultas da equipe ao acervo")}
          significa={t(
            "Quantas vezes alguém da equipe perguntou ao acervo pela caixa ao lado da conversa. Não entra nos números do agente.",
          )}
          dados={activity.series.knowledge_searches_equipe}
          vazio={
            <Vazio
              texto={t("Ninguém da equipe consultou o acervo pela conversa neste período.")}
              acoes={[{ href: "/app/inbox", label: t("Ver conversas") }]}
            />
          }
        />
        <GradeDoPainel>
          <CelulaDoPainel colunas={6}>
            <Ranking
              titulo={t("Habilidades mais usadas")}
              significa={t("Onde o agente mais precisou de conhecimento especializado.")}
              contagem={activity.by_skill}
              vazio={
                <Vazio
                  texto={t("Nenhuma habilidade foi usada neste período, então não há o que ranquear.")}
                  acoes={[{ href: "/app/ai/skills", label: t("Ver habilidades disponíveis") }]}
                />
              }
            />
          </CelulaDoPainel>
          <CelulaDoPainel colunas={6}>
            <Ranking
              titulo={t("Assuntos mais procurados")}
              significa={t(
                "O que os clientes mais quiseram, segundo o que o roteador entendeu de cada conversa.",
              )}
              contagem={activity.by_intent}
              cor={corDaSerie(1)}
              vazio={
                <Vazio
                  texto={t(
                    "Nenhuma conversa foi classificada por assunto. Os assuntos são os que você cadastra no roteador do seu número.",
                  )}
                  acoes={[{ href: "/app/ai/routers", label: t("Cadastrar assuntos") }]}
                />
              }
            />
          </CelulaDoPainel>
        </GradeDoPainel>
      </Bloco>

      <Bloco
        testId="bloco-aprendeu"
        titulo={t("O que seu agente aprendeu")}
        descricao={t("Tudo o que entrou na cabeça dele neste período, e de onde veio.")}
      >
        <GradeDoPainel>
          <CelulaDoPainel colunas={7}>
            <FaixaDeNumeros colunas={3} umaColunaNoCelular rotulo={t("O que seu agente aprendeu")}>
              <CartaoDeNumero
                rotulo={t("Regras que você ensinou")}
                valor={f.inteiro(learned.memory_entries)}
                nota={t(
                  "Instruções publicadas na Memória da IA. Valem para toda conversa, de todos os agentes.",
                )}
              />
              <CartaoDeNumero
                rotulo={t("Melhorias que você aprovou")}
                valor={f.inteiro(learned.proposals_applied)}
                nota={t(
                  "Sugestões que o sistema tirou dos próprios atendimentos e que você revisou e aceitou.",
                )}
              />
              <CartaoDeNumero
                rotulo={t("Habilidades instaladas")}
                valor={f.inteiro(learned.skills_installed)}
                nota={t(
                  "Skills que o agente passou a carregar quando a conversa pede — por exemplo, fechar um agendamento.",
                )}
              />
            </FaixaDeNumeros>
          </CelulaDoPainel>
          <CelulaDoPainel colunas={5}>
            <CartaoDoPainel
              className="h-full"
              titulo={t("Linha do tempo do aprendizado")}
              subtitulo={t(
                "Cada linha é uma coisa nova que o agente passou a saber, na ordem em que aconteceu.",
              )}
            >
              {learned.timeline.length === 0 ? (
                // Um só texto, e não dois: a linha do tempo é montada das MESMAS três
                // fontes dos três contadores ao lado, então `timeline.length === 0` é
                // equivalente a "os três contadores são zero". O ramo "aprendeu algo
                // mas não tem data" era inalcançável.
                <Vazio
                  texto={t(
                    "Seu agente ainda não aprendeu nada neste período. Ele aprende de três jeitos: você publica uma regra na Memória da IA, aprova uma sugestão de melhoria na aba Propostas do agente, ou instala uma habilidade em Skills da IA.",
                  )}
                  acoes={[
                    { href: "/app/ai/memory", label: t("Publicar uma regra") },
                    { href: "/app/ai/agents", label: t("Ver sugestões de melhoria") },
                    { href: "/app/ai/skills", label: t("Instalar uma habilidade") },
                  ]}
                />
              ) : (
                <EvolutionTimeline items={learned.timeline} />
              )}
            </CartaoDoPainel>
          </CelulaDoPainel>
        </GradeDoPainel>
      </Bloco>

      <Bloco
        testId="bloco-travando"
        titulo={t("O que está travando")}
        descricao={t(
          "Cada linha aqui é uma coisa que está limitando seu agente, e o que fazer a respeito — às vezes você mesmo, às vezes quem cuida da sua instalação.",
        )}
      >
        <EvolutionGaps gaps={gaps} buscas={buscas} decisoes={decisoes} incompleto={lacunasIncompletas} />
      </Bloco>
    </>
  );
}
