"use client";

import * as React from "react";

import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { useT } from "@/hooks/i18n/useT";
import { CONFIGURAR_DA_AREA, itensVisiveis, type AreaDoPrototipo } from "@/lib/navigation/areas";

import { ConfigurarNaFolha } from "./ConfigurarNaFolha";
import { Folha } from "./Folha";

/**
 * A ENGRENAGEM DE CONFIGURAR NO CABEÇALHO DO CELULAR (protótipo `mobile-novo`,
 * ex.: Propostas › ícone de configurar → folha com Modelos de proposta,
 * Propostas e Financeiro). Os itens são os do botão "Configurar" do computador,
 * com o mesmo filtro; sem item alcançável o ícone não aparece. `children` entra
 * antes da engrenagem (outros ícones da mesma tela).
 */
export function ConfigurarNoTopo({
  area,
  children,
}: {
  area: AreaDoPrototipo;
  children?: React.ReactNode;
}) {
  const t = useT();
  const [aberta, setAberta] = React.useState(false);
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const config = CONFIGURAR_DA_AREA[area];
  const temItens = itensVisiveis(config.itens, visiveis, doCatalogo).length > 0;
  return (
    <>
      <AcoesDoTopo>
        {children}
        {temItens && (
          <button
            type="button"
            className={CLASSE_DO_BOTAO_DO_TOPO}
            aria-label={`${t("Configurar")} ${t(config.titulo)}`}
            data-testid={`configurar-no-topo-${area}`}
            onClick={() => setAberta(true)}
          >
            <IconeDoMenu nome="config" className="size-[22px]" />
          </button>
        )}
      </AcoesDoTopo>
      {temItens && (
        <Folha aberta={aberta} aoMudar={setAberta} titulo={t(config.titulo)} testid={`folha-configurar-${area}`}>
          <ConfigurarNaFolha area={area} comTitulo={false} />
        </Folha>
      )}
    </>
  );
}
