"use client";

import { BarraDeProporcao, Legenda, corDaSerie } from "@/components/painel";
import { useT } from "@/hooks/i18n/useT";
import type { LinhaDeEtiqueta } from "@/lib/reports/etiquetas";

/**
 * "Conversas por etiqueta" (protótipo `dashboards/atividades.html?aba=etiquetas`):
 * uma linha por etiqueta, na ordem da rota (volume primeiro), com o total de
 * conversas escrito e a barra dividida em resolvidas x abertas. O comprimento da
 * barra é o volume da etiqueta relativo à maior — os MESMOS números da tabela
 * ao lado, só desenhados.
 *
 * Peça local: o kit tem a barra de proporção e o ranking, mas não o ranking com
 * a barra dividida por dentro.
 */
export function ConversasPorEtiqueta({ linhas }: { linhas: readonly LinhaDeEtiqueta[] }) {
  const t = useT();
  const maior = Math.max(0, ...linhas.map((l) => l.conversas));
  const RESOLVIDAS = corDaSerie(0);
  const ABERTAS = corDaSerie(2);
  return (
    <div className="grid gap-3">
      <Legenda
        itens={[
          { rotulo: t("Resolvidas"), cor: RESOLVIDAS },
          { rotulo: t("Abertas"), cor: ABERTAS },
        ]}
      />
      <ul
        className="grid gap-2.5"
        aria-label={t("Conversas por etiqueta")}
        data-testid="barras-por-etiqueta"
      >
        {linhas.map((l) => {
          const largura = maior > 0 ? (100 * l.conversas) / maior : 0;
          return (
            <li
              key={l.etiqueta}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[13px]"
            >
              <span className="min-w-0 truncate text-text">{l.etiqueta}</span>
              <b className="text-right tabular-nums">{l.conversas}</b>
              <div
                className="col-span-2"
                style={{ width: `${Math.max(largura, 2)}%` }}
                data-largura={largura.toFixed(1)}
              >
                <BarraDeProporcao
                  semLegenda
                  partes={[
                    { rotulo: t("Resolvidas"), valor: l.resolvidas, cor: RESOLVIDAS },
                    { rotulo: t("Abertas"), valor: l.abertas, cor: ABERTAS },
                  ]}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
