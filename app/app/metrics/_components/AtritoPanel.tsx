"use client";

import { useState } from "react";

import {
  CartaoDeNumero,
  CartaoDoPainel,
  EsqueletoDoPainel,
  FaixaDeNumeros,
} from "@/components/painel";
import { medidaNoIdioma } from "./medida-no-idioma";

import type { JanelaDeMetricas } from "@/lib/metrics/periodo-do-desempenho";
import { ErroDoPainel } from "./ErroDoPainel";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAtritoMetrics, useSalvarReguaAbandono } from "@/hooks/metrics/useAtritoMetrics";
import { type Medida, type Par } from "@/lib/metrics/atrito";

/**
 * Índice de Atrito (spec 17) — a medida do PROPÓSITO.
 *
 * Desenho imposto pela doutrina §3.3: eficiência e dano ficam no MESMO cartão,
 * lado a lado. Não é preferência estética — separados (abas, seções, telas), a
 * métrica de eficiência vence sempre, porque é a que sobe e a que alguém pede
 * para ver. O tipo `Par` torna impossível renderizar uma eficiência sozinha.
 *
 * Fica ACIMA do funil e da performance por atendente de propósito (§3.6): é o
 * número que pertence ao sistema inteiro, e ao qual as métricas de área se
 * subordinam. Embaixo, viraria rodapé.
 */

function MedidaLinha({ m }: { m: Medida }) {
  // Os rótulos do Atrito nascem em `lib/metrics/atrito.ts`, que é lógica pura e
  // não conhece idioma. Traduzir no PONTO DE RENDERIZAÇÃO é o padrão adotado no
  // resto do produto: o texto fixo casa no dicionário, e o que traz número
  // interpolado degrada para português sem quebrar nada.
  const t = useT();
  const tag = useTagDeIdioma();
  return (
    <div className="flex items-baseline justify-between gap-2.5 text-sm">
      <div className="min-w-0">
        <p>{t(m.rotulo)}</p>
        {m.nota ? <p className="mt-0.5 text-xs text-text-subtle">{t(m.nota)}</p> : null}
      </div>
      <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">{medidaNoIdioma(m, tag)}</span>
    </div>
  );
}

/**
 * Um par do Atrito no desenho do `.kpi` do protótipo dos painéis: título,
 * número da eficiência com o rótulo embaixo e, no MESMO cartão, a caixa cinza
 * "O que isso custou" com todos os danos (`.costbox`).
 */
function ParCard({ par }: { par: Par }) {
  const t = useT();
  const tag = useTagDeIdioma();
  return (
    <CartaoDeNumero
      className="gap-2"
      rotulo={t(par.titulo)}
      valor={medidaNoIdioma(par.eficiencia, tag)}
      nota={
        <>
          {t(par.eficiencia.rotulo)}
          {par.eficiencia.nota ? ` · ${t(par.eficiencia.nota)}` : ""}
        </>
      }
      extra={
        // O custo disso. Mesmo cartão, sempre.
        <div className="grid gap-2 rounded-sm bg-surface-elevated px-3 py-2.5">
          <p className="text-xs leading-none font-semibold text-text-muted">{t("O que isso custou")}</p>
          {par.danos.map((d) => (
            <MedidaLinha key={d.chave} m={d} />
          ))}
        </div>
      }
    />
  );
}

/**
 * A régua do abandono, VISÍVEL e editável ao lado do número que ela governa
 * (invariante 6: ver + mudar + falha visível; e cap. 3.4 regra 4: a régua viaja
 * com o número). Só manager+ edita — redefinir o que conta como perda é decisão
 * de quem responde pelo resultado, não de quem opera.
 */
function ReguaAbandono({ horas, padrao, podeEditar }: { horas: number; padrao: number; podeEditar: boolean }) {
  const t = useT();
  const [valor, setValor] = useState(String(horas));
  const salvar = useSalvarReguaAbandono();
  const n = Number(valor);
  const valido = Number.isInteger(n) && n >= 1 && n <= 24 * 90;
  const sujo = String(horas) !== valor.trim();

  if (!podeEditar) {
    return (
      <p className="text-xs text-muted-foreground">
        {t("Uma conversa conta como perdida no silêncio após")} <strong>{horas}h</strong>{" "}
        {t("sem resposta")}
        {horas === padrao ? ` ${t("(padrão do sistema)")}` : ""}.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
      <span>{t("Contar como perdida no silêncio após")}</span>
      <Input
        className="h-11 w-[72px] text-right text-sm lg:h-8"
        value={valor}
        inputMode="numeric"
        aria-label={t("Horas de silêncio até considerar a conversa perdida")}
        onChange={(e) => setValor(e.target.value)}
      />
      <span>{t("horas sem resposta.")}</span>
      <Button
        size="sm"
        variant="secondary"
        className="max-lg:h-11"
        disabled={!sujo || !valido || salvar.isPending}
        onClick={() => salvar.mutate(n)}
      >
        {salvar.isPending ? t("Salvando…") : t("Salvar")}
      </Button>
      {sujo && !valido ? (
        <span className="text-destructive">{t("Use um número inteiro entre 1 e 2160.")}</span>
      ) : null}
      {/* Falha VISÍVEL: sem isto, um erro de escrita deixaria a tela mostrando o
          valor digitado como se tivesse sido salvo. */}
      {salvar.isError ? (
        <span className="text-destructive">{t("Não foi possível salvar. Tente de novo.")}</span>
      ) : null}
      {horas === padrao ? <span>{t("(padrão do sistema)")}</span> : null}
    </div>
  );
}

export function AtritoPanel({ podeEditarRegua, janela }: { podeEditarRegua: boolean; janela: JanelaDeMetricas }) {
  const t = useT();
  const { data, isLoading, isError, isFetching, refetch } = useAtritoMetrics(janela);

  if (janela === undefined || isLoading) {
    return (
      <CartaoDoPainel aria-busy="true">
        <p className="text-sm text-muted-foreground">{t("Carregando o índice de atrito…")}</p>
        <EsqueletoDoPainel forma="numeros" />
      </CartaoDoPainel>
    );
  }
  // Falha aberta na informação: dizer que não carregou é melhor que sumir com a
  // seção — seção ausente lê-se como "não há atrito" (doutrina cap. 4.5).
  if (isError || !data) {
    return <ErroDoPainel mensagem={t("Erro ao carregar o índice de atrito.")} tentando={isFetching} onRetry={() => void refetch()} />;
  }

  const { escopo, pares, regua } = data.data;
  const temMedidaAusente = pares.some(
    (p) => p.eficiencia.valor === null || p.danos.some((d) => d.valor === null),
  );

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-xl leading-tight font-[650]">{t("Atrito")}</h2>
        <p className="mt-1 text-sm text-text-muted">
          {t("O que o resultado custou para os dois lados.")}{" "}
          {escopo.demandas}{" "}
          {escopo.demandas === 1 ? t("demanda encerrada") : t("demandas encerradas")}{" "}
          {t("no período.")}{" "}
          {escopo.demandas_abertas} {t("em aberto agora.")}
        </p>
      </div>

      <FaixaDeNumeros colunas={4} umaColunaNoCelular rotulo={t("Atrito")}>
        {pares.map((p) => (
          <ParCard key={p.chave} par={p} />
        ))}
      </FaixaDeNumeros>

      {/* A régua do silêncio fica logo abaixo dos cartões, como no protótipo
          (`#/desempenho`); o rótulo do dano continua dizendo as horas. */}
      <ReguaAbandono
        horas={regua.abandono_horas}
        padrao={regua.default}
        podeEditar={podeEditarRegua}
      />

      {/* A legenda só existe se houver o que legendar. Explicar um símbolo que
          não está na tela é ruído, e ruído compete com o que importava. */}
      {temMedidaAusente ? (
        <p className="text-xs text-muted-foreground">
          {t('"—" significa que não houve dado suficiente para medir, e não que o valor seja zero.')}
        </p>
      ) : null}
    </section>
  );
}
