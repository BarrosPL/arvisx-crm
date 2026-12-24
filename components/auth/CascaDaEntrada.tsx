import Link from "next/link";
import type { ReactNode } from "react";

import "./casca-da-entrada.css";

/**
 * A casca das telas de entrada (direção D · Simples + fundo "Linhas", aprovada
 * pelo Lucas em 22/12/2026; protótipo em `docs/arvisx/prototipo/entrada`).
 *
 * Fundo nos tokens do CRM com o papel milimetrado fino que some nas bordas, uma
 * coluna centrada (logo → o que a página puser: cartão e links) e o rodapé
 * mínimo com a linha de confiança e os links de Termos e Privacidade, que
 * existem no app (`/legal/terms`, `/legal/privacy`). Sem os textos de venda da
 * fachada antiga (painel navy): a tela é só a entrada.
 *
 * As afirmações do rodapé batem com o código: LGPD (pedidos de titulares em
 * `app/api/v1/lgpd/requests`), RGPD (art. 15.º em
 * `app/app/settings/tenant/_art15.tsx`) e o isolamento por empresa com registro
 * de ações (RLS por organização + `api_audit_log`).
 *
 * Segue o tema do sistema, como o resto do produto: no escuro os tokens trocam e
 * a tinta da grade vira branca (`casca-da-entrada.css`).
 */
export function CascaDaEntrada({
  logo,
  t,
  children,
}: {
  logo?: ReactNode;
  t: (texto: string) => string;
  children: ReactNode;
}) {
  return (
    <div className="casca-da-entrada relative isolate flex min-h-screen flex-col bg-background text-text">
      <main className="flex w-full flex-1 flex-col items-center justify-start gap-6 px-4 pt-10 pb-8 sm:justify-center sm:gap-7 sm:pt-16 sm:pb-10">
        {logo ? <div data-entrada="logo">{logo}</div> : null}
        {children}
      </main>
      <footer className="relative grid justify-items-center gap-1 px-4 pb-7 text-center text-xs text-text-subtle">
        <p>
          {t("LGPD e RGPD")} · {t("Cada empresa fica isolada das outras, com registro de ações.")}
        </p>
        <p className="flex gap-2">
          <Link href="/legal/terms" className="hover:text-text hover:underline">
            {t("Termos de Uso")}
          </Link>
          <span aria-hidden>·</span>
          <Link href="/legal/privacy" className="hover:text-text hover:underline">
            {t("Política de Privacidade")}
          </Link>
        </p>
      </footer>
    </div>
  );
}
