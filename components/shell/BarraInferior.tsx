"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { destinoAberto } from "@/lib/navigation/destino-aberto";
import { usePecaDoRodape, type PecaDoRodape } from "@/lib/ui/rodape-ocupado";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { cn } from "@/lib/utils";

/**
 * O que a barra OCUPA no rodapé, para a casca descontar (contrato em
 * `lib/ui/rodape-ocupado.tsx`, issue #1305).
 *
 * `distancia: 0` porque ela encosta na borda de baixo — é barra de abas, não
 * painel flutuante.
 *
 * ─── `altura: 0` é deliberado, e contraria o uso normal do contrato ─────────
 *
 * O contrato pede um PISO em `altura` — a conta do próprio CSS da peça, para a
 * reserva valer antes de o navegador medir a caixa. Para esta peça, piso é
 * defeito.
 *
 * Esta barra existe em toda largura e quem a esconde acima de `md` é CSS
 * (`lg:hidden`), não condição de render. Então no laptop ela está no DOM com
 * `display: none` — e `ocupacaoDaPeca` é `distancia + max(altura, medida)`: com
 * `altura: 56`, o `<main>` do desktop perderia 56px de rodapé por uma barra que
 * não está na tela. O Inbox e o quadro do funil, que leem a mesma variável para
 * calcular a própria altura, encolheriam junto.
 *
 * Com zero, quem decide é só a medição: `getBoundingClientRect()` devolve altura
 * 0 para elemento `display: none`, e o hook grava esse zero — porque a peça saiu
 * de vista (ver `saiuDeVista` em `lib/ui/rodape-ocupado.tsx`, #3061) —, então no
 * desktop a reserva fica em 0 e nada encolhe; no celular ela passa a valer o que
 * a barra mede de verdade, incluindo a área segura do iOS, que nenhuma constante
 * aqui saberia prever. E vale nas DUAS direções: quem estreita e volta a alargar
 * a mesma janela (giro do celular, painel do navegador, modo responsivo) não
 * fica com a última medida presa.
 *
 * O custo é um quadro: na primeira pintura do celular a reserva ainda é 0, e o
 * `ResizeObserver` a corrige em seguida. Trocado por reservar espaço errado em
 * toda tela grande, é barato.
 */
export const BARRA_INFERIOR: PecaDoRodape = {
  dono: "components/shell/BarraInferior.tsx",
  distancia: 0,
  altura: 0,
};

/**
 * As abas do protótipo (`tabbarHtml` em `assets/app.js`): Conversas, Funil,
 * Agenda, Contatos e Mais — nesta ordem, com estes nomes e ícones. Cada uma só
 * aparece se a pessoa alcança o destino (mesma régua do menu lateral); a quinta,
 * "Mais", é sempre a última.
 */
const ABAS: ReadonlyArray<{
  href: string;
  label: string;
  icone: NomeDoIcone;
  contador?: "fila";
  /**
   * Telas irmãs que acendem a mesma aba. Empresas e Pessoas são abas da área
   * Contatos (o seletor no topo de Contatos leva a elas), então a aba acesa é
   * Contatos, e não "Mais".
   */
  irmas?: readonly string[];
}> = [
  { href: "/app/inbox", label: "Conversas", icone: "inbox", contador: "fila" },
  { href: "/app/kanban", label: "Funil", icone: "funil" },
  { href: "/app/agenda", label: "Agenda", icone: "agenda" },
  { href: "/app/contacts", label: "Contatos", icone: "contatos", irmas: ["/app/companies", "/app/people"] },
];

/** A tela "Mais" do celular (protótipo `#/mais`). */
const HREF_DO_MAIS = "/app/mais";

/**
 * `.tabbar__item` do protótipo de celular (`mobile-novo/assets/m.css`): coluna
 * com o ícone dentro da pílula e o rótulo embaixo, 11px/600 em `--ink-3`.
 */
const ABA =
  "group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[11px] font-semibold tracking-[0.01em] text-text-subtle no-underline";
/** Aba atual: rótulo em `--ink`; a pílula ganha o verde claro e o ícone o verde do texto. */
const ABA_ATIVA = "text-text";
/** `.tabbar__pill`: 56×30, cantos redondos. */
const PILULA =
  "grid h-[30px] w-14 place-items-center rounded-full transition-colors duration-[220ms] group-aria-[current=page]:bg-ouro-fundo group-aria-[current=page]:text-ouro-texto";

/**
 * Barra de abas do rodapé no celular, igual ao protótipo (`.tabbar`).
 *
 * Nada sobre permissão: cada aba só entra se o destino está na interface de
 * quem vê (`destinosDaInterface`, a régua do menu). A aba "Mais" leva à tela
 * `/app/mais` (protótipo `#/mais`) e fica marcada em toda tela que não é uma
 * das quatro primeiras.
 */
export function BarraInferior() {
  const intencao = usePrefetchPorIntencao();
  const t = useT();
  const pathname = usePathname();
  const { user, activeOrg } = useAuth();
  const ancora = usePecaDoRodape(BARRA_INFERIOR);

  const visiveis = new Set(
    destinosDaInterface(
      activeOrg?.interface_settings,
      user.is_platform_admin && !user.support,
      activeOrg?.role ?? null,
      activeOrg?.modulos_ligados ?? [],
      activeOrg?.capacidades_ligadas ?? [],
    ).map((d) => d.href),
  );
  const abas = ABAS.filter((a) => visiveis.has(a.href));
  // Upstream 1.180: a mesma regra da barra lateral (o quadro em `/app/pipelines/<id>` mantém Funis aceso).
  const naRota = (href: string) => destinoAberto(pathname, href);
  const naAba = (aba: (typeof ABAS)[number]) => naRota(aba.href) || (aba.irmas ?? []).some(naRota);
  const emAlgumaAba = abas.some(naAba);

  return (
    <nav
      ref={ancora}
      aria-label={t("Navegação rápida")}
      // Âncora de medição para `tests/e2e/celular-cabe-na-tela.spec.ts`.
      data-barra-inferior
      style={{ bottom: BARRA_INFERIOR.distancia }}
      className="fixed inset-x-0 z-40 border-t border-border bg-surface/94 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-[14px] lg:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {abas.map((aba) => {
          const aqui = naAba(aba);
          return (
            <li key={aba.href} className="flex min-w-0">
              <Link
                href={aba.href}
                {...intencao(aba.href)}
                aria-current={aqui ? "page" : undefined}
                className={cn(ABA, aqui && ABA_ATIVA)}
              >
                <span className={PILULA}>
                  <IconeDoMenu nome={aba.icone} className="size-[22px]" />
                </span>
                {t(aba.label)}
                {aba.contador === "fila" ? (
                  <span className="[&>span]:text-accent-foreground absolute top-1.5 left-[calc(50%+6px)] [&>span]:ml-0 [&>span]:h-[18px] [&>span]:min-w-[18px] [&>span]:bg-ouro [&>span]:px-[5px] [&>span]:shadow-[0_0_0_2px_var(--color-surface)]">
                    <ContadorDaFila compacto={false} />
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
        <li className="col-start-5 flex min-w-0">
          <Link
            href={HREF_DO_MAIS}
            {...intencao(HREF_DO_MAIS)}
            title={t("Abrir navegação")}
            aria-current={!emAlgumaAba && pathname.startsWith("/app") ? "page" : undefined}
            className={cn(ABA, !emAlgumaAba && ABA_ATIVA)}
          >
            <span className={PILULA}>
              <IconeDoMenu nome="menu" className="size-[22px]" />
            </span>
            {t("Mais")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
