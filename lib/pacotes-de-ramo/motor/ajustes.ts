/**
 * "AJUSTAR ANTES DE INSTALAR" (protótipo, modal `editar`).
 *
 * Antes do clique em Instalar a pessoa pode trocar o atalho e o texto de uma
 * resposta rápida do modelo. O motor instala o texto dela, e o item fica
 * registrado com o hash do que o MODELO traria: para o registro, o texto já
 * nasce editado pela empresa. Daí as duas regras do protótipo valerem sozinhas,
 * sem caso especial no resto do motor:
 *
 *   - "atualizações do modelo não mexem mais neste texto" (a versão nova vê o
 *     item como editado e não o toca, D6);
 *   - desfazer esse item pede confirmação, como todo item editado (D8).
 *
 * Função pura. Chave desconhecida é ignorada: o ajuste nunca cria resposta que
 * o modelo não tem.
 */
import type { PacoteDeRamo } from "../esquema";
import { chaveDoRegistro } from "./registro";
import { hashDe, itensDoPacote } from "./itens";

export interface AjusteDeResposta {
  atalho: string;
  texto: string;
}

/** Chave = `respostas:<chave da resposta no modelo>` (a mesma das decisões). */
export type AjustesDoPedido = Record<string, AjusteDeResposta>;

export interface PacoteAjustado {
  pacote: PacoteDeRamo;
  /** Chave do registro → hash do conteúdo ORIGINAL do modelo (só dos itens ajustados). */
  hashDoModelo: Map<string, string>;
}

export function comAjustes(pacote: PacoteDeRamo, ajustes: AjustesDoPedido | undefined): PacoteAjustado {
  const hashDoModelo = new Map<string, string>();
  if (!ajustes || Object.keys(ajustes).length === 0) return { pacote, hashDoModelo };
  const originais = new Map(itensDoPacote(pacote).filter((i) => i.peca === "respostas").map((i) => [i.chave, i]));
  const respostasRapidas = pacote.respostasRapidas.map((r) => {
    const a = ajustes[`respostas:${r.chave}`];
    if (!a) return r;
    const atalho = a.atalho.trim();
    const texto = a.texto.trim();
    if (atalho === r.atalho && texto === r.texto) return r;
    const original = originais.get(r.chave);
    if (original) hashDoModelo.set(chaveDoRegistro("respostas", r.chave), hashDe(original.conteudo));
    return { ...r, atalho, texto };
  });
  return { pacote: { ...pacote, respostasRapidas }, hashDoModelo };
}
