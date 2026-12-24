"use client";
/**
 * O "…" DA BARRA DA SUB-TELA NO EDITOR DO AGENTE (protótipo mobile-novo,
 * `#/agentes/<id>`: barra com voltar, o nome e o "…" com "Descartar alterações"
 * e "Salvar rascunho"; Publicar no rodapé fixo).
 *
 * A página (servidor) desenha a barra com este menu; quem sabe se dá para
 * descartar ou salvar é o `AgentForm` (cliente, com o estado do formulário).
 * Os dois conversam por esta pequena loja: o formulário publica as MESMAS
 * funções dos botões do desktop (`handleReset` e `handleSave`) e se estão
 * liberadas; o menu só as chama. Fora da aba Configuração o formulário não está
 * montado e as duas opções ficam desabilitadas (nada é inventado).
 *
 * Só existe abaixo de `lg` (a barra da sub-tela não desenha nada no computador).
 */
import { useSyncExternalStore } from "react";

import { ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { useT } from "@/hooks/i18n/useT";

export interface AcoesDoFormularioDoAgente {
  podeDescartar: boolean;
  podeSalvar: boolean;
  salvando: boolean;
  descartar: () => void;
  salvar: () => void;
}

let atual: AcoesDoFormularioDoAgente | null = null;
const ouvintes = new Set<() => void>();

/** O `AgentForm` publica (ou limpa, com `null`) as ações do formulário. */
export function publicarAcoesDoAgente(acoes: AcoesDoFormularioDoAgente | null) {
  atual = acoes;
  ouvintes.forEach((o) => o());
}

function assinar(o: () => void) {
  ouvintes.add(o);
  return () => {
    ouvintes.delete(o);
  };
}

export function MenuDoAgenteNoCelular() {
  const t = useT();
  const acoes = useSyncExternalStore(
    assinar,
    () => atual,
    () => null,
  );
  return (
    <>
      <ItemDoMenuDaSubtela
        icone="refresh"
        disabled={!acoes?.podeDescartar}
        onClick={() => acoes?.descartar()}
        data-testid="agente-menu-descartar"
      >
        {t("Descartar alterações")}
      </ItemDoMenuDaSubtela>
      <ItemDoMenuDaSubtela
        icone="check"
        disabled={!acoes?.podeSalvar}
        onClick={() => acoes?.salvar()}
        data-testid="agente-menu-salvar"
      >
        {acoes?.salvando ? t("Salvando…") : t("Salvar rascunho")}
      </ItemDoMenuDaSubtela>
    </>
  );
}
