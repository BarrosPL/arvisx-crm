"use client";

import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { useT } from "@/hooks/i18n/useT";
import { CONFIGURAR_DA_AREA, itensVisiveis, type AreaDoPrototipo } from "@/lib/navigation/areas";

import { GrupoDaFolha, OpcaoDaFolha } from "./Folha";

/**
 * O grupo "Configurar" dentro de uma folha de baixo do celular (protótipo
 * `mobile-novo`, ex.: folha "Agenda" › Configurar › Tipos de agendamento). Os
 * itens são os MESMOS do botão "Configurar" do computador
 * (`BotaoConfigurarDaArea`, registro em `lib/navigation/areas.ts`), com o mesmo
 * filtro de visibilidade: só muda o lugar. Sem item alcançável, nada aparece.
 */
export function ConfigurarNaFolha({
  area,
  icones = {},
  comTitulo = true,
}: {
  area: AreaDoPrototipo;
  /** Ícone por `slug` do item; sem ícone, a engrenagem. */
  icones?: Partial<Record<string, NomeDoIcone>>;
  comTitulo?: boolean;
}) {
  const t = useT();
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const itens = itensVisiveis(CONFIGURAR_DA_AREA[area].itens, visiveis, doCatalogo);
  if (itens.length === 0) return null;
  return (
    <>
      {comTitulo && <GrupoDaFolha>{t("Configurar")}</GrupoDaFolha>}
      {itens.map((item) => (
        <OpcaoDaFolha
          key={item.slug}
          href={item.href}
          icone={<IconeDoMenu nome={icones[item.slug] ?? "config"} />}
          rotulo={t(item.label)}
          testid={`configurar-na-folha-${area}-${item.slug}`}
        />
      ))}
    </>
  );
}
