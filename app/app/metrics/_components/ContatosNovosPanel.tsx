"use client";

/**
 * Cartão "CONTATOS NOVOS" (#5627) — quantas pessoas chegaram no período e de
 * qual anúncio de primeiro toque, lendo `contacts.source_metadata` com o mesmo
 * leitor do cartão "Anúncio de origem" da conversa.
 *
 * A tela só APRESENTA: a conta (total, linhas por anúncio, `sem_anuncio`) mora
 * em `lib/metrics/contatos-novos.ts`, testada lá. Somar de novo aqui faria a
 * tela e o teste dizerem coisas diferentes — a mesma doutrina do quadro "Por
 * canal" ao lado.
 *
 * Quem chegou sem anúncio tem linha EXPLÍCITA e entra no rodapé "Total": é
 * contato, mesmo sem campanha. Uma linha por anúncio some do cartão quando o
 * anúncio não tem nome? Não: o rótulo cai para "Anúncio <id>", nunca para nada.
 */
import { BarrasDeRanking, CartaoDoPainel, COR_ANTERIOR, VerEmTabela } from "@/components/painel";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { useContatosNovos } from "@/hooks/metrics/useContatosNovos";
import type { LinhaDeAnuncio } from "@/lib/metrics/contatos-novos";
import type { JanelaDeMetricas } from "@/lib/metrics/periodo-do-desempenho";
import { ErroDoPainel } from "./ErroDoPainel";

function rotuloDoAnuncio(linha: LinhaDeAnuncio, t: (texto: string) => string): string {
  if (linha.titulo) return linha.titulo;
  if (linha.ad_id) return `${t("Anúncio")} ${linha.ad_id.slice(0, 8)}`;
  return t("Anúncio");
}

interface Props {
  janela: JanelaDeMetricas;
}

export function ContatosNovosPanel({ janela }: Props) {
  const t = useT();
  const { data, isLoading, isError, isFetching, refetch } = useContatosNovos(janela);

  if (janela === undefined || isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("Contatos novos")}>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <CartaoDoPainel className="h-full" titulo={t("Contatos novos")}>
        <ErroDoPainel
          mensagem={t("Erro ao carregar os contatos novos.")}
          tentando={isFetching}
          onRetry={() => void refetch()}
        />
      </CartaoDoPainel>
    );
  }

  const relatorio = data.data;
  const anuncios = relatorio.anuncios ?? [];

  // Desenho do protótipo dos painéis: barras por anúncio, com "Sem anúncio"
  // na cor recessiva, e a tabela Anúncio · Contatos (com o Total) no "Ver em
  // tabela" logo abaixo.
  const linhas = [
    ...anuncios.map((linha, indice) => ({
      chave: linha.ad_id ?? `${linha.titulo ?? "sem-id"}-${indice}`,
      rotulo: rotuloDoAnuncio(linha, t),
      valor: linha.total,
    })),
    { chave: "__sem_anuncio__", rotulo: t("Sem anúncio"), valor: relatorio.sem_anuncio, cor: COR_ANTERIOR },
  ];

  return (
    <CartaoDoPainel
      className="h-full"
      titulo={
        <>
          {t("Contatos novos")} · {relatorio.total}
        </>
      }
    >
      {relatorio.total === 0 ? (
        <p className="text-sm text-muted-foreground">{t("Nenhum contato novo no período.")}</p>
      ) : (
        <>
          <BarrasDeRanking rotulo={t("Contatos novos")} linhas={linhas} />
          {/* A linha "Sem anúncio" impede o total de engolir quem chegou sem campanha. */}
          <VerEmTabela
            testId="tabela-contatos-novos"
            rotulo={t("Ver em tabela (Anúncio · Contatos)")}
            legenda={t("Contatos novos")}
            colunas={[t("Anúncio"), t("Contatos")]}
            linhas={[
              ...linhas.map((linha) => [linha.rotulo, linha.valor]),
              [t("Total"), relatorio.total],
            ]}
          />
        </>
      )}
    </CartaoDoPainel>
  );
}
