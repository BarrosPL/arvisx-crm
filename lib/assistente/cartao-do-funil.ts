/**
 * O CARTÃO DO FUNIL PROPOSTO — as etapas como lista, não como parágrafo.
 *
 * Protótipo aprovado (`docs/arvisx/prototipo/vix-painel/onboarding-visual.html`, cena 4):
 * o Vix mostra as etapas numeradas, com a de "fechou" e a de "não fechou" marcadas.
 * O contrato do cartão não muda (`resumo` + `itens`): `funil_montar` manda cada etapa
 * como um item `etapa:<ordem>:<fim>`, e o painel desenha a lista a partir deles.
 *
 * Editar as etapas no próprio cartão ficou de fora de propósito: o cartão guarda a
 * entrada que o modelo propôs e o Confirmar executa EXATAMENTE ela. Mudar uma etapa é
 * pedir ao Vix na conversa, e ele faz uma proposta nova (um cartão novo).
 *
 * Módulo PURO: usado pela capacidade (servidor) e pelo painel (navegador).
 */

export type FimDaEtapa = "ganho" | "perdido" | null;

export interface EtapaDoCartao {
  nome: string;
  fim: FimDaEtapa;
}

const PREFIXO = "etapa:";

/** O id do item de uma etapa: `etapa:<ordem>:<ganho|perdido|meio>`. */
export function idDaEtapa(ordem: number, passo: string | null | undefined): string {
  const fim = passo === "won" ? "ganho" : passo === "lost" ? "perdido" : "meio";
  return `${PREFIXO}${ordem}:${fim}`;
}

/** As etapas do cartão, na ordem, ou `null` quando o cartão não é de funil. */
export function etapasDoCartao(itens: readonly { id: string; rotulo: string }[]): EtapaDoCartao[] | null {
  const etapas = itens.filter((i) => i.id.startsWith(PREFIXO));
  if (etapas.length === 0) return null;
  return etapas
    .map((i) => {
      const [, ordem, fim] = i.id.split(":");
      return {
        ordem: Number(ordem),
        nome: i.rotulo,
        fim: (fim === "ganho" || fim === "perdido" ? fim : null) as FimDaEtapa,
      };
    })
    .sort((a, b) => a.ordem - b.ordem)
    .map(({ nome, fim }) => ({ nome, fim }));
}

/** Os itens que não são etapa (o nome do funil): seguem na lista de sempre. */
export function itensForaDasEtapas<T extends { id: string }>(itens: readonly T[]): T[] {
  return itens.filter((i) => !i.id.startsWith(PREFIXO));
}

/**
 * O resumo de `funil_montar` em partes: a primeira linha é o título; as linhas
 * numeradas ("1. Novo contato") já aparecem como lista e saem; o resto vira nota.
 */
export function partesDoResumo(resumo: string): { titulo: string; notas: string[] } {
  const linhas = resumo
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const [titulo = "", ...resto] = linhas;
  return { titulo, notas: resto.filter((l) => !/^\d+\.\s/.test(l)) };
}
