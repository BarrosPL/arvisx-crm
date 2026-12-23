/**
 * Os segmentos com modelo pronto, só id e nome, na ordem da tela.
 *
 * Para o painel do Vix, que roda em toda tela do CRM: importar os manifestos
 * inteiros (`./index.ts`) levaria os quatro modelos e o esquema para o pacote
 * de toda página. `segmentos.test.ts` reprova quando esta lista e os modelos
 * divergem.
 */
import type { RamoId } from "./esquema";

export const SEGMENTOS_COM_MODELO: readonly { id: RamoId; nome: string }[] = [
  { id: "imigracao", nome: "Imigração e vistos" },
  { id: "estetica", nome: "Clínica de estética" },
  { id: "imobiliaria", nome: "Imobiliária" },
  { id: "advocacia", nome: "Advocacia" },
];
