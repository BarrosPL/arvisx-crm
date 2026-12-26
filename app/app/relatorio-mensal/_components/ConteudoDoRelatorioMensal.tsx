import { CartaoDoPainel } from "@/components/painel";
import { linhasDoRelatorio, nomeDoMes } from "@/lib/relatorio-mensal/texto";
import type { RelatorioDoMes } from "@/lib/relatorio-mensal/tipos";

/**
 * O relatório do mês na tela: as MESMAS linhas do e-mail (`linhasDoRelatorio`),
 * em linguagem de resultado, com a comparação ao mês anterior. "sem dado" onde
 * a medida não existe — nunca zero inventado.
 */
export function ConteudoDoRelatorioMensal({
  relatorio,
  idioma,
  t,
}: {
  relatorio: RelatorioDoMes;
  idioma: string;
  t: (s: string) => string;
}) {
  const linhas = linhasDoRelatorio(relatorio, idioma, t);
  return (
    <CartaoDoPainel
      titulo={t("Seus resultados de {mes}").replace("{mes}", nomeDoMes(relatorio.mes, idioma))}
      subtitulo={t("O que a IA e a sua equipe entregaram no mês, comparado com o mês anterior.")}
    >
      <dl className="divide-y divide-border" data-testid="relatorio-mensal-linhas">
        {linhas.map((l) => (
          <div key={l.chave} className="flex items-start justify-between gap-4 px-4 py-3">
            <dt className="min-w-0">
              <span className="text-sm">{l.rotulo}</span>
              {l.comparacao && <span className="block text-xs text-text-muted">{l.comparacao}</span>}
            </dt>
            <dd className="shrink-0 text-right text-lg font-semibold tabular-nums">{l.valor}</dd>
          </div>
        ))}
      </dl>
    </CartaoDoPainel>
  );
}
