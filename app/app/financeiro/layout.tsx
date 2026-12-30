import type { ReactNode } from "react";

import { NavegacaoDoFinanceiro } from "@/components/financeiro/NavegacaoDoFinanceiro";

/**
 * O Financeiro é UM item no menu lateral com as telas trocadas por dentro
 * (decisão do Lucas em 30/12/2026): as abas no computador e o seletor
 * "Financeiro / <tela> ▾" no cabeçalho do celular. Vendas e Honorários moram
 * em outro endereço e põem a mesma navegação na própria página.
 */
export default function LayoutDoFinanceiro({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <NavegacaoDoFinanceiro />
      {children}
    </div>
  );
}
