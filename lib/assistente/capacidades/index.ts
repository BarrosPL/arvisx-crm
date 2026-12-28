/**
 * O CATÁLOGO DO VIX. O que não está aqui, o Vix não faz.
 *
 * Quatro grupos: as leituras reaproveitadas do MCP (`./mcp.ts`), as capacidades
 * próprias (`./proprias.ts`), as duas escritas de exemplo (`./escritas.ts`) e as duas
 * do construtor (`./construtor.ts`), todas as escritas atrás da chave de escritas.
 *
 * Capacidade nova só entra com nível, papel, entrada validada, "tem inverso?"
 * e o teste que a prova: `tests/unit/assistente-catalogo-cerca.test.ts` reprova
 * o que faltar.
 */
import type { Capacidade } from "../tipos";

import { ESCRITAS_DA_AGENDA } from "./agenda";
import { CARTOES_REFORCADOS } from "./cartoes-reforcados";
import { ESCRITAS_DE_CONFIGURACAO } from "./configuracao";
import { ESCRITAS_DO_CONHECIMENTO } from "./conhecimento";
import { ESCRITAS_DO_CONSTRUTOR } from "./construtor";
import { ESCRITAS_DA_EQUIPE_PRONTA } from "./equipe-pronta";
import { ESCRITAS_DE_EXEMPLO } from "./escritas";
import { CAPACIDADES_DA_FICHA } from "./ficha";
import { ESCRITAS_DO_FUNIL } from "./funil";
import { LEITURAS_MCP } from "./mcp";
import { CAPACIDADES_PROPRIAS } from "./proprias";
import { ESCRITAS_DA_PUBLICACAO } from "./publicacao";

export const CATALOGO: readonly Capacidade[] = [...CAPACIDADES_PROPRIAS, ...LEITURAS_MCP, ...ESCRITAS_DE_EXEMPLO, ...ESCRITAS_DO_CONSTRUTOR, ...ESCRITAS_DO_CONHECIMENTO, ...ESCRITAS_DA_EQUIPE_PRONTA, ...ESCRITAS_DO_FUNIL, ...ESCRITAS_DA_AGENDA, ...ESCRITAS_DE_CONFIGURACAO, ...ESCRITAS_DA_PUBLICACAO, ...CAPACIDADES_DA_FICHA, ...CARTOES_REFORCADOS];

export function capacidadePorNome(nome: string): Capacidade | undefined {
  return CATALOGO.find((c) => c.nome === nome);
}
