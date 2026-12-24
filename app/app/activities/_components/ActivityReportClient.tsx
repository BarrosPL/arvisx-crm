"use client";

import Link from "next/link";
import { useEffect } from "react";

import { EmptyState } from "@/components/empty";
import {
  BarraDeProporcao,
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  COR_ANTERIOR,
  CORES_ORDINAIS,
  EsqueletoDoPainel,
  FaixaDeNumeros,
  GradeDoPainel,
  corDaSerie,
  useFormatosDoPainel,
} from "@/components/painel";
import { useT } from "@/hooks/i18n/useT";
import { useActivityReport } from "@/hooks/reports/useActivityReport";
import type { LinhaDeAtividade, LinhaDeAtor, LinhaDoDia } from "@/lib/reports/atividades";
import { ClockCounterClockwise } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/**
 * Marcador do ator: FORMA, nunca cor — os mesmos três desenhos do kanban e da
 * timeline. Preenchido = gente, anel = agente, tracejado = nem um nem outro.
 * Um quarto alfabeto nesta tela obrigaria a decorar dois.
 */
function MarcadorDeAtor({ forma }: { forma: LinhaDeAtor["forma"] }) {
  return (
    <span
      aria-hidden
      className={cn(
        "h-2 w-2 shrink-0",
        forma === "filled" && "rounded-full bg-accent",
        forma === "ring" && "rounded-full border border-accent bg-surface",
        forma === "dashed" && "rounded-full border border-dashed border-border-strong",
      )}
    />
  );
}

function quandoLegivel(iso: string, idioma: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(idioma, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SerieDiaria({ dias }: { dias: LinhaDoDia[] }) {
  const t = useT();
  const teto = Math.max(1, ...dias.map((d) => d.quantidade));
  // Painel (`dashboards/atividades.html`, cartão "Quando"): o dia de pico na cor
  // da série 1 e os outros na rampa leve, como o `highlight` do protótipo.
  // As barras continuam em HTML, e não no gráfico do kit, por dois contratos
  // que o kit não cumpre: o número de cada dia ESCRITO no toque (ADR-0006, F4 —
  // `tests/unit/serie-diaria-mostra-o-numero.test.tsx`) e uma barra por dia com
  // `data-dia`/`data-quantidade`, que o e2e soma contra o total da tela.
  const pico = dias.findIndex((d) => d.quantidade === teto && d.quantidade > 0);
  return (
    <div>
      <div
        role="group"
        aria-label={t("Acontecimentos por dia")}
        className="flex h-[200px] items-end gap-1.5 overflow-x-auto border-b border-border pt-2"
        data-testid="serie-diaria"
      >
        {dias.map((d, indice) => (
          <div
            key={d.data}
            className="flex h-full min-w-[4px] flex-1 flex-col items-center justify-end gap-1"
          >
            {/* O número do dia, escrito. Com mouse ele mora no `title` da barra
                (passar o cursor mostra); no dedo não há hover, e a altura da
                barra sozinha não diz quanto foi. */}
            <span className="text-[10px] text-text-subtle tabular-nums [@media(hover:hover)]:sr-only">
              {d.quantidade}
            </span>
            <div
              className="w-full rounded-t-[4px]"
              style={{
                height: `${Math.max(2, (d.quantidade / teto) * 170)}px`,
                background: indice === pico ? corDaSerie(0) : CORES_ORDINAIS[1],
              }}
              title={`${d.rotulo}: ${d.quantidade}`}
              data-dia={d.data}
              data-quantidade={d.quantidade}
              data-destaque={indice === pico ? "" : undefined}
            />
            <span className="sr-only">{d.rotulo}</span>
          </div>
        ))}
      </div>
      {dias.length > 0 ? (
        <div
          className="mt-2 flex justify-between font-mono text-[11px] font-medium text-text-subtle"
          aria-hidden
        >
          <span>{dias[0]!.rotulo}</span>
          <span>{dias[dias.length - 1]!.rotulo}</span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A aba Atividades como painel (protótipo `dashboards/atividades.html`).
 *
 * O Período e a contagem moram na fileira das abas (`Relatorios`): esta aba
 * recebe `dias` e devolve o `total` que já recebia por `aoContar`. Nada aqui
 * busca dado novo — a barra "Quem moveu a operação" é o mesmo `resumo` dos três
 * cartões, em proporção.
 */
export function ActivityReportClient({
  dias = 7,
  aoContar,
}: {
  dias?: number;
  aoContar?: (total: number | null) => void;
}) {
  const t = useT();
  const f = useFormatosDoPainel();
  const { data, isLoading, isError } = useActivityReport(dias);

  const relatorio = data?.data;
  const totalInformado = relatorio ? relatorio.total : null;
  useEffect(() => {
    aoContar?.(totalInformado);
  }, [aoContar, totalInformado]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <EsqueletoDoPainel forma="numeros" quantidade={3} />
        <EsqueletoDoPainel forma="grafico" />
      </div>
    );
  }

  if (isError || !relatorio) {
    return (
      <p
        className="rounded-md border border-error-fg/30 bg-error-bg px-4 py-3 text-sm text-error-fg"
        role="alert"
      >
        {t("Erro ao carregar o relatório.")}
      </p>
    );
  }

  const { total, resumo, atores, tipos, atividades, truncado, vocabulario } = relatorio;
  const doTotal = (n: number) => `${f.porcentagem(total > 0 ? n / total : 0, 0)} ${t("do total")}`;
  const fatia = (n: number) => f.porcentagem(n / 100, 0);
  const ORIGENS = [
    { forma: "filled" as const, rotulo: t("A equipe"), valor: resumo.pessoas, cor: corDaSerie(0) },
    { forma: "ring" as const, rotulo: t("Os agentes"), valor: resumo.agentes, cor: corDaSerie(1) },
    {
      forma: "dashed" as const,
      rotulo: t("Automático"),
      valor: resumo.automatico,
      cor: COR_ANTERIOR,
    },
  ];

  if (total === 0) {
    // Zero é RESPOSTA, não erro: "ninguém mexeu em nada neste período" é
    // exatamente o que o gestor precisa saber, e um gráfico de zeros diria
    // a mesma coisa em silêncio.
    return (
      <EmptyState
        icon={ClockCounterClockwise}
        headline={t("Nada aconteceu neste período")}
        subcopy={t(
          "Nenhum acontecimento foi registrado na janela escolhida — nem por pessoas, nem pelos agentes. Aumente o período ou confira se o atendimento está de pé.",
        )}
        primary={{ label: t("Ver conversas"), href: "/app/inbox" }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* A PERGUNTA, respondida em três números: quanto foi gente, quanto
          foi agente, quanto não foi nem um nem outro. A equipe é o destaque. */}
      <FaixaDeNumeros colunas={3} umaColunaNoCelular>
        {ORIGENS.map((o, i) => (
          <CartaoDeNumero
            key={o.forma}
            testId={`origem-${o.forma}`}
            rotulo={o.rotulo}
            valor={f.inteiro(o.valor)}
            nota={doTotal(o.valor)}
            destaque={i === 0}
          />
        ))}
      </FaixaDeNumeros>

      <CartaoDoPainel
        titulo={t("Quem moveu a operação")}
        subtitulo={t("As três fontes acima, em proporção.")}
      >
        <BarraDeProporcao
          alta
          testId="proporcao-das-origens"
          partes={ORIGENS.map((o) => ({ rotulo: o.rotulo, valor: o.valor, cor: o.cor }))}
        />
      </CartaoDoPainel>

      <CartaoDoPainel titulo={t("Quando")} subtitulo={t("O dia de pico fica em destaque.")}>
        <SerieDiaria dias={relatorio.dias} />
      </CartaoDoPainel>

      <GradeDoPainel>
        <CelulaDoPainel colunas={6}>
          <CartaoDoPainel titulo={t("Quem fez")}>
            <BarrasDeRanking
              testId="ranking-de-atores"
              rotulo={t("Quem fez")}
              linhas={atores.map((a) => ({
                chave: a.chave,
                rotulo: <span data-forma={a.forma}>{a.nome}</span>,
                valor: a.quantidade,
                depois: fatia(a.fatia),
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
        <CelulaDoPainel colunas={6}>
          <CartaoDoPainel titulo={t("O que foi feito")}>
            <BarrasDeRanking
              testId="ranking-de-tipos"
              rotulo={t("O que foi feito")}
              cor={corDaSerie(1)}
              linhas={tipos.map((tp) => ({
                chave: tp.type,
                rotulo: tp.rotulo,
                valor: tp.quantidade,
                depois: fatia(tp.fatia),
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
      </GradeDoPainel>

      <CartaoDoPainel
        titulo={t("Linha do tempo da operação")}
        rodape={
          truncado ? (
            // O corte é DITO. Sem esta frase, um período movimentado
            // pareceria calmo — a lista terminaria e ninguém saberia que
            // ela terminou antes do período.
            <p data-testid="aviso-de-corte">
              {t("A lista mostra só os mais recentes.")} {t("No período houve")} {f.inteiro(total)}{" "}
              {t("acontecimentos.")}
            </p>
          ) : undefined
        }
      >
        <ol className="grid" data-testid="lista-de-atividades">
          {atividades.map((i: LinhaDeAtividade) => (
            // `.timeline` do protótipo: a bolinha de quem fez, o que foi
            // feito com o nome de quem fez, o negócio e o contato, e a
            // hora em mono embaixo.
            <li
              key={i.id}
              className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-2.5 pb-4 text-sm before:absolute before:top-7 before:bottom-0 before:left-[13px] before:w-[1.5px] before:bg-border last:pb-0 last:before:hidden"
            >
              <span className="grid size-7 place-items-center rounded-full bg-surface-elevated">
                <MarcadorDeAtor forma={i.atorForma} />
              </span>
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-semibold">{i.rotulo}</span>
                <span className="text-xs text-text-subtle">{i.atorNome}</span>
                {/* O "e daí" da linha: daqui se chega ao negócio. Um
                          relatório que só lista é decorativo. */}
                {i.negocioId && (
                  <Link
                    href={`/app/leads/${i.negocioId}`}
                    className="text-xs text-accent underline underline-offset-2 max-lg:inline-flex max-lg:min-h-11 max-lg:items-center"
                  >
                    {i.negocioTitulo ?? `${t(vocabulario.deal)} ${i.negocioId.slice(0, 8)}`}
                  </Link>
                )}
                {i.contatoNome && (
                  <span className="text-xs text-text-subtle">· {i.contatoNome}</span>
                )}
                {i.motivo && (
                  <span className="w-full text-xs text-text-subtle max-lg:wrap-anywhere lg:truncate">
                    {i.motivo}
                  </span>
                )}
                <time
                  dateTime={i.quando}
                  className="w-full font-mono text-xs font-medium text-text-subtle tabular-nums"
                >
                  {quandoLegivel(i.quando, "pt-BR")}
                </time>
              </div>
            </li>
          ))}
        </ol>
      </CartaoDoPainel>
    </div>
  );
}
