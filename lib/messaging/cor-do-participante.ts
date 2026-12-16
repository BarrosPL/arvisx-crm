/**
 * A COR DE CADA PARTICIPANTE NUM GRUPO — como no WhatsApp do celular: cada
 * pessoa ganha uma cor, e o NOME dela sai nessa cor, para distinguir de
 * relance quem falou. O balão não muda.
 *
 * A cor sai de um hash da IDENTIDADE da pessoa (`lid`, senão telefone, senão
 * nome), não da ordem em que ela aparece: a mesma pessoa tem a mesma cor em
 * todo o fio, depois de recarregar e em outro computador. Duas pessoas podem
 * cair na mesma cor (o WhatsApp também deixa); a paleta tem 12 tons para isso
 * ser raro num grupo comum.
 *
 * Cada tom tem uma variante por tema: o nome tem ~11px, então precisa de
 * contraste de TEXTO (≥ 4,5:1, WCAG 1.4.3) contra o fundo do balão recebido
 * (`--color-surface-elevated`) no claro e no escuro. Um tom só não chega lá
 * nos dois — medido em `cor-do-participante.test.ts`, que lê o fundo do
 * `app/globals.css`.
 *
 * Design "Órbita": o balão claro passou a `#ebeef4`, e os tons do claro
 * escureceram uns 2% (mesmo matiz) para voltar a passar de 4,5:1. Paleta
 * "Cinza claro" (16/12/2026): o balão claro é `#e7e9ec`, e os tons escureceram
 * mais ~4% para ficar em 4,6:1 ou mais.
 */
import type { RemetenteDeGrupo } from "@/lib/messaging/remetente-de-grupo";

export const PALETA_DE_PARTICIPANTES = [
  { claro: "#bf1f84", escuro: "#f24fae" },
  { claro: "#0364cf", escuro: "#398eff" },
  { claro: "#06746b", escuro: "#02a698" },
  { claro: "#b24501", escuro: "#fc6d26" },
  { claro: "#873eda", escuro: "#aa70fe" },
  { claro: "#077653", escuro: "#35cd96" },
  { claro: "#c22e34", escuro: "#f55958" },
  { claro: "#01718a", escuro: "#00b2d6" },
  { claro: "#7d6504", escuro: "#c4a000" },
  { claro: "#525ec0", escuro: "#7c8cf8" },
  { claro: "#a94662", escuro: "#ff8fab" },
  { claro: "#4a7303", escuro: "#8bc34a" },
] as const;

export type CorDoParticipante = (typeof PALETA_DE_PARTICIPANTES)[number];

/** FNV-1a de 32 bits: estável, sem dependência, bem espalhado para chaves curtas. */
function hash(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A cor do participante; `null` quando não dá para saber quem é. */
export function corDoParticipante(r: Pick<RemetenteDeGrupo, "lid" | "phone" | "name">): CorDoParticipante | null {
  const chave = r.lid ?? r.phone ?? r.name;
  if (!chave) return null;
  return PALETA_DE_PARTICIPANTES[hash(chave) % PALETA_DE_PARTICIPANTES.length] ?? null;
}
