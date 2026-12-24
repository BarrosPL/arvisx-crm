"use client";

/**
 * `.seg` do protótipo: botões colados num trilho (`Dia | Semana | Mês`,
 * `Valor | Quantidade`, `Por motivo | Por categoria | Por etapa de saída`).
 *
 * É um grupo de botões com `aria-pressed` (o mesmo contrato do seletor
 * Valor/Quantidade que `components/relatorios/painel-de-vendas.tsx` já tinha),
 * não abas: trocar a opção muda a MEDIDA do mesmo gráfico, não a página. Para
 * trocar de seção inteira, use `Tabs` de `components/ui/tabs.tsx`.
 *
 * Toque: 44px de altura abaixo de 1024px; 32px no computador (`.seg__btn`).
 * Dentro de `CartaoDoPainel.ferramentas` ele estica para a linha inteira no
 * celular e cada botão divide o espaço por igual.
 */
import * as React from "react";

import { cn } from "@/lib/utils";

export type OpcaoDoSeletor<T extends string> = {
  valor: T;
  rotulo: React.ReactNode;
  /** `data-testid` do botão, quando a tela já tinha um (curso, e2e). */
  testId?: string;
  desabilitada?: boolean;
};

export function SeletorSegmentado<T extends string>({
  opcoes,
  valor,
  aoMudar,
  rotulo,
  className,
  testId,
}: {
  opcoes: readonly OpcaoDoSeletor<T>[];
  valor: T;
  aoMudar: (valor: T) => void;
  /** Nome do grupo para o leitor de tela (já traduzido), ex.: t("Ver por"). */
  rotulo: string;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      data-testid={testId}
      className={cn(
        "inline-flex max-w-full gap-0.5 rounded-sm bg-surface-elevated p-[3px]",
        className,
      )}
    >
      {opcoes.map((opcao) => {
        const ativa = opcao.valor === valor;
        return (
          <button
            key={opcao.valor}
            type="button"
            aria-pressed={ativa}
            disabled={opcao.desabilitada}
            data-testid={opcao.testId}
            onClick={() => {
              if (!ativa) aoMudar(opcao.valor);
            }}
            className={cn(
              "inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[4px] px-3 text-[13px] font-semibold whitespace-nowrap transition-[background-color,color,box-shadow] duration-fast focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-45 lg:min-h-8 lg:flex-none",
              ativa ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text",
            )}
          >
            {opcao.rotulo}
          </button>
        );
      })}
    </div>
  );
}
