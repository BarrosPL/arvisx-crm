"use client";
import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { cn } from "@/lib/utils";

/**
 * O BOTÃO FLUTUANTE DO CELULAR — o `.fab` do protótipo `mobile-novo`
 * (`assets/m.css`, rodada 1b): 52×52, cantos de 16px, a tinta do botão
 * principal, o "+" de 24px e a sombra `--sh-2`, preso 16px acima da barra de
 * abas (o `--rodape-ocupado` da casca já conta a barra e a área segura do iOS).
 *
 * Só o ícone aparece; o nome do comando vai em `rotulo` (o `aria-label`). Some
 * de `lg` para cima — no computador o mesmo comando mora no cabeçalho da tela.
 *
 * Use com `href` (página própria, como o protótipo manda para "Nova conversa")
 * ou com `onClick` (abre a folha ou o diálogo de sempre).
 */
type Comum = { rotulo: string; icone?: ReactNode; className?: string; "data-testid"?: string };
type ComoLink = Comum & { href: string; onClick?: never };
type ComoBotao = Comum & { href?: never } & Omit<
    ComponentPropsWithoutRef<"button">,
    "className" | "children"
  >;

export const CLASSE_DO_BOTAO_FLUTUANTE =
  "fixed right-4 z-40 inline-grid h-[52px] w-[52px] place-items-center rounded-[16px] border-0 bg-cta text-cta-foreground no-underline shadow-[0_6px_18px_rgba(0,0,0,.08),0_1px_3px_rgba(0,0,0,.05)] active:scale-[.97] active:bg-cta-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:opacity-60 lg:hidden";

const ESTILO = {
  bottom: "calc(max(var(--rodape-ocupado, 0px), env(safe-area-inset-bottom, 0px)) + 16px)",
};

export function BotaoFlutuante(props: ComoLink | ComoBotao) {
  const { rotulo, icone, className } = props;
  const desenho = icone ?? <IconeDoMenu nome="plus" className="size-6" />;
  if ("href" in props && props.href) {
    return (
      <Link
        href={props.href}
        aria-label={rotulo}
        title={rotulo}
        data-testid={props["data-testid"]}
        data-botao-flutuante=""
        className={cn(CLASSE_DO_BOTAO_FLUTUANTE, className)}
        style={ESTILO}
      >
        {desenho}
      </Link>
    );
  }
  const { rotulo: _r, icone: _i, className: _c, href: _h, ...resto } = props as ComoBotao;
  return (
    <button
      type="button"
      {...resto}
      aria-label={rotulo}
      title={rotulo}
      data-botao-flutuante=""
      className={cn(CLASSE_DO_BOTAO_FLUTUANTE, className)}
      style={ESTILO}
    >
      {desenho}
    </button>
  );
}
