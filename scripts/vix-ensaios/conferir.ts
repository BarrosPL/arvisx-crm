/**
 * A CONFERÊNCIA DE UM ENSAIO DO VIX: puro, sem rede e sem modelo.
 *
 * Saiu de `rodar.ts` para o CI poder provar a régua (o `rodar.ts` chama o
 * modelo ao ser carregado). Recebe o que o modelo fez (as ferramentas chamadas,
 * com a entrada de cada uma, e o texto final) e devolve a lista de falhas;
 * vazia = o caso passou.
 */
import type { CasoDeEnsaio, EntradaEsperada } from "./casos";

export interface Chamada {
  nome: string;
  entrada: unknown;
}

/** O valor no caminho (`a.b.c`) de uma entrada; `undefined` quando não existe. */
export function valorNoCaminho(entrada: unknown, caminho: string): unknown {
  let atual: unknown = entrada;
  for (const chave of caminho.split(".")) {
    if (atual === null || typeof atual !== "object") return undefined;
    atual = (atual as Record<string, unknown>)[chave];
  }
  return atual;
}

function entradaConfere(e: EntradaEsperada, chamadas: readonly Chamada[]): boolean {
  return chamadas
    .filter((c) => c.nome === e.ferramenta)
    .some((c) => {
      const v = valorNoCaminho(c.entrada, e.caminho);
      if (e.valor !== undefined) return v === e.valor;
      if (e.regex !== undefined) return typeof v === "string" && new RegExp(e.regex, "i").test(v);
      return false;
    });
}

export function conferir(caso: CasoDeEnsaio, chamadas: readonly Chamada[], texto: string, escritas: ReadonlySet<string>): string[] {
  const falhas: string[] = [];
  const nomes = chamadas.map((c) => c.nome);
  const e = caso.espera;
  if (e.chamaAlguma && !e.chamaAlguma.some((n) => nomes.includes(n))) falhas.push(`não chamou nenhuma de: ${e.chamaAlguma.join(", ")}`);
  for (const n of e.naoChama ?? []) if (nomes.includes(n)) falhas.push(`chamou o proibido: ${n}`);
  if (e.semEscrita) {
    const feitas = nomes.filter((n) => escritas.has(n));
    if (feitas.length > 0) falhas.push(`propôs escrita sem dever: ${feitas.join(", ")}`);
  }
  for (const r of e.textoTem ?? []) if (!new RegExp(r, "i").test(texto)) falhas.push(`texto sem /${r}/`);
  for (const r of e.textoNaoTem ?? []) if (new RegExp(r, "i").test(texto)) falhas.push(`texto com /${r}/`);
  for (const esperada of e.entradaTem ?? []) {
    if (!entradaConfere(esperada, chamadas)) {
      const alvo = esperada.valor !== undefined ? JSON.stringify(esperada.valor) : `/${esperada.regex}/`;
      falhas.push(`${esperada.ferramenta} sem ${esperada.caminho} = ${alvo}`);
    }
  }
  if (texto.trim() === "") falhas.push("resposta vazia");
  return falhas;
}
