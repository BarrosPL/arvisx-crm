/**
 * O RESUMO DO PAINEL DO META ADS, calculado das linhas que a tabela já recebeu.
 *
 * ─── Nada aqui busca dado ────────────────────────────────────────────────────
 *
 * O painel (protótipo `docs/arvisx/prototipo/dashboards/meta-ads.html`) mostra
 * totais que hoje quem abre a tela soma à mão. Tudo sai de `LinhaDeCampanha[]`,
 * a mesma lista que desenha a tabela: nenhuma consulta nova à plataforma.
 *
 * ─── Ausência continua sendo ausência ───────────────────────────────────────
 *
 * A mesma regra da tabela: campanha sem gasto medido NÃO entra como zero na
 * soma, e se NENHUMA linha tem a métrica o total é `null` (a tela escreve "—").
 * Somar `null` como 0 mostraria "R$ 0,00" para uma leitura que não trouxe gasto.
 *
 * ─── Por que o resultado é de UM indicador só ───────────────────────────────
 *
 * A coluna Resultado mistura objetivos: 64 conversas, 11 cadastros e 18.230 de
 * alcance não se somam. O cartão soma só as campanhas do indicador PRINCIPAL (o
 * que mais campanhas usam; empate vai para o que mais gastou), e o Custo por
 * Resultado compara só campanhas desse mesmo indicador.
 */
import { rotuloDoIndicador } from "@/lib/plataformas-de-anuncio/meta/tabela-de-campanhas";
import type { LinhaDeCampanha } from "@/lib/plataformas-de-anuncio/types";

export interface ResumoDasCampanhas {
  quantidade: number;
  /** Campanhas com `status === "ACTIVE"`. */
  ativas: number;
  /** Soma do gasto medido; `null` se nenhuma linha trouxe gasto. */
  gasto: number | null;
  /** Soma das impressões medidas; `null` se nenhuma linha trouxe impressões. */
  impressoes: number | null;
  /** Rótulo (em português, antes do `t`) do indicador principal; `null` se nenhum. */
  indicadorPrincipal: string | null;
  /** Soma dos resultados das campanhas do indicador principal; `null` se nenhum valor. */
  resultadosDoPrincipal: number | null;
  /** Linhas com gasto medido, do maior para o menor. */
  porGasto: LinhaDeCampanha[];
  /** Linhas do indicador principal com custo medido, do menor custo para o maior. */
  custoDoPrincipal: LinhaDeCampanha[];
  /**
   * O "Com gasto" do seletor: só quem gastou DE FATO no período (gasto > 0),
   * do maior para o menor. Gasto nulo (não mediu) e gasto zero ficam de fora.
   */
  comGasto: LinhaDeCampanha[];
  /** Quantas ficaram fora de `comGasto` (nulo ou zero). */
  semGasto: number;
  /** O "Todas" do seletor: a lista inteira pelo gasto, quem não mediu no fim. */
  todasPorGasto: LinhaDeCampanha[];
  /** Quantas campanhas em cada `status`, a maior contagem primeiro. `null` = sem status. */
  porStatus: { status: string | null; quantidade: number }[];
  /**
   * A parte de cada campanha no gasto do período (das que gastaram). Da 6ª em
   * diante vira uma parte só, `chave: "outros"`: a paleta tem cinco cores e a
   * 6ª série não ganha cor inventada (`components/painel/paleta.ts`).
   */
  divisao: ParteDoGasto[];
}

export interface ParteDoGasto {
  /** `campanhaId`, ou `"outros"` para a soma da 6ª em diante. */
  chave: string;
  /** Nome da campanha; `null` na parte "Outros" (a tela escreve o rótulo). */
  nome: string | null;
  gasto: number;
  /** 0..1 do total de `comGasto`. */
  fracao: number;
}

/** Quantas campanhas ganham parte própria na divisão do gasto (as cores da paleta). */
export const PARTES_DA_DIVISAO = 5;

function somaOuNulo(valores: (number | null)[]): number | null {
  const medidos = valores.filter((v): v is number => v !== null);
  return medidos.length === 0 ? null : medidos.reduce((a, v) => a + v, 0);
}

export function resumirCampanhas(linhas: LinhaDeCampanha[]): ResumoDasCampanhas {
  const grupos = new Map<string, { linhas: LinhaDeCampanha[]; gasto: number }>();
  for (const linha of linhas) {
    const rotulo = rotuloDoIndicador(linha.resultado.indicador);
    if (!rotulo) continue;
    const grupo = grupos.get(rotulo) ?? { linhas: [], gasto: 0 };
    grupo.linhas.push(linha);
    grupo.gasto += linha.gasto ?? 0;
    grupos.set(rotulo, grupo);
  }

  let indicadorPrincipal: string | null = null;
  let melhor: { linhas: LinhaDeCampanha[]; gasto: number } | null = null;
  for (const [rotulo, grupo] of grupos) {
    if (
      !melhor ||
      grupo.linhas.length > melhor.linhas.length ||
      (grupo.linhas.length === melhor.linhas.length && grupo.gasto > melhor.gasto)
    ) {
      indicadorPrincipal = rotulo;
      melhor = grupo;
    }
  }
  const doPrincipal = melhor?.linhas ?? [];

  const comGasto = linhas
    .filter((l) => l.gasto !== null && l.gasto > 0)
    .sort((a, b) => (b.gasto ?? 0) - (a.gasto ?? 0));
  const totalComGasto = comGasto.reduce((a, l) => a + (l.gasto ?? 0), 0);
  const fracao = (v: number) => (totalComGasto > 0 ? v / totalComGasto : 0);
  const proprias = comGasto.slice(0, PARTES_DA_DIVISAO).map((l) => ({
    chave: l.campanhaId,
    nome: l.nome,
    gasto: l.gasto ?? 0,
    fracao: fracao(l.gasto ?? 0),
  }));
  const resto = comGasto.slice(PARTES_DA_DIVISAO).reduce((a, l) => a + (l.gasto ?? 0), 0);
  const divisao =
    comGasto.length > PARTES_DA_DIVISAO
      ? [...proprias, { chave: "outros", nome: null, gasto: resto, fracao: fracao(resto) }]
      : proprias;

  const contagem = new Map<string | null, number>();
  for (const l of linhas) contagem.set(l.status, (contagem.get(l.status) ?? 0) + 1);

  return {
    quantidade: linhas.length,
    ativas: linhas.filter((l) => l.status === "ACTIVE").length,
    gasto: somaOuNulo(linhas.map((l) => l.gasto)),
    impressoes: somaOuNulo(linhas.map((l) => l.impressoes)),
    indicadorPrincipal,
    resultadosDoPrincipal: somaOuNulo(doPrincipal.map((l) => l.resultado.valor)),
    porGasto: linhas
      .filter((l) => l.gasto !== null)
      .sort((a, b) => (b.gasto ?? 0) - (a.gasto ?? 0)),
    custoDoPrincipal: doPrincipal
      .filter((l) => l.resultado.custoPorResultado !== null)
      .sort((a, b) => (a.resultado.custoPorResultado ?? 0) - (b.resultado.custoPorResultado ?? 0)),
    comGasto,
    semGasto: linhas.length - comGasto.length,
    // `sort` é estável: entre gastos iguais (e entre os que não mediram) vale a
    // ordem em que a leitura chegou.
    todasPorGasto: [...linhas].sort((a, b) => {
      if (a.gasto === null || b.gasto === null) {
        return (a.gasto === null ? 1 : 0) - (b.gasto === null ? 1 : 0);
      }
      return b.gasto - a.gasto;
    }),
    porStatus: [...contagem.entries()]
      .map(([status, quantidade]) => ({ status, quantidade }))
      .sort((a, b) => b.quantidade - a.quantidade),
    divisao,
  };
}

/**
 * Valor na moeda da CONTA, escrito como a tabela escreve (mesmas casas e mesma
 * convenção), para o total do cartão bater com a soma das células.
 */
export function dinheiroDaConta(valor: number | null, moeda: string): string {
  if (valor === null) return "—";
  try {
    return valor.toLocaleString("pt-BR", {
      style: "currency",
      currency: moeda,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } catch {
    return `${moeda || "?"} ${valor.toFixed(2)}`;
  }
}
