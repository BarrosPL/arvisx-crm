"use client";

/**
 * A CASCA DO PAINEL DO CONTATO — topo centralizado e seções recolhíveis
 * empilhadas, como o `contactPanel` do protótipo aprovado
 * (docs/arvisx/prototipo/frontend-novo/assets/app.js).
 *
 * Substitui as quatro abas (Resumo/Negócio/Atividade/Acervo) do #5472: o
 * protótipo não tem abas, tem uma pilha de seções em que cada uma recolhe
 * sozinha (`SecaoDoPainel`). Nada some de vista no celular nem no computador —
 * o que a pessoa não quer ver ela recolhe, e a escolha fica lembrada.
 *
 * Este componente NÃO conhece o conteúdo de bloco nenhum: recebe os blocos já
 * montados (`conteudo`, o mapa `data-modulo` do #3008) e os desenha na ORDEM da
 * pessoa ("Personalizar lateral"), pulando os que não estão visíveis e os que
 * moram DENTRO de outra seção (`embutidos` — a carteira mora no Contato, como no
 * protótipo; os pedidos, em "Últimas compras e pedidos").
 */

import type { ReactNode } from "react";

import type { IdModuloDaLateral, ModuloDaLateral } from "@/lib/inbox/modulos-da-lateral";

import { SecoesDoPainelProvider } from "./SecaoDoPainel";

interface Props {
  /** O topo: avatar, nome, tags do contato, personalizar e recolher. */
  topo: ReactNode;
  /** Avisos que convivem com o conteúdo (ex.: leitura desatualizada). */
  aviso?: ReactNode;
  /** Ordem e visibilidade escolhidas pela pessoa (#3008). */
  modulos: readonly ModuloDaLateral[];
  /** O bloco já montado de cada módulo — o mesmo mapa do painel. */
  conteudo: Record<IdModuloDaLateral, ReactNode>;
  /** Módulos desenhados dentro de outra seção: a pilha não os repete. */
  embutidos?: readonly IdModuloDaLateral[];
}

export function PainelDoContato({ topo, aviso, modulos, conteudo, embutidos = [] }: Props) {
  const visiveis = modulos.filter((modulo) => modulo.visivel && !embutidos.includes(modulo.id));

  return (
    <SecoesDoPainelProvider>
      <div data-testid="inbox-topo-do-contato" className="border-b border-border">
        {topo}
      </div>
      {aviso}
      {visiveis.map((modulo) => (
        <div key={modulo.id} data-modulo={modulo.id} className="contents">
          {conteudo[modulo.id]}
        </div>
      ))}
    </SecoesDoPainelProvider>
  );
}
