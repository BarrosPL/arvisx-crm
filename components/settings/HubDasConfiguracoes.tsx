"use client";

import Link from "next/link";
import { useState } from "react";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useT } from "@/hooks/i18n/useT";

import { rotuloDoItem, type SecaoDasConfiguracoes } from "./secoes-das-configuracoes";

function idDaSecao(titulo: string): string {
  return `hub-organizacao-${titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

/**
 * O índice de Configurações IGUAL ao protótipo (`#/configuracoes`): título
 * "Configurações", a frase "<empresa> · tudo que dá para ajustar, em um lugar",
 * a busca "Buscar uma configuração…" e um cartão por grupo (`.cfg-hub`), com os
 * itens em lista (ícone de 16px e o nome).
 *
 * A busca filtra os itens pelo nome, na própria tela; grupo sem item que case
 * some enquanto a busca está preenchida.
 */
export function HubDasConfiguracoes({
  secoes,
  nomeDaEmpresa,
}: {
  secoes: SecaoDasConfiguracoes[];
  nomeDaEmpresa: string | null;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const frase = t("tudo que dá para ajustar, em um lugar");
  const termo = busca.trim().toLocaleLowerCase();
  const visiveis = secoes
    .map((s) => ({
      ...s,
      itens: termo ? s.itens.filter((i) => t(rotuloDoItem(i)).toLocaleLowerCase().includes(termo)) : s.itens,
    }))
    .filter((s) => s.itens.length > 0);

  return (
    <div className="grid content-start gap-4 lg:gap-6" data-testid="hub-das-configuracoes">
      <header className="max-lg:sr-only">
        <h1 className="font-display text-4xl leading-[1.05] font-[650] tracking-[-0.03em]">{t("Configurações")}</h1>
        <p className="mt-1.5 text-base text-text-muted">
          {nomeDaEmpresa ? `${nomeDaEmpresa} · ${frase}` : frase.charAt(0).toUpperCase() + frase.slice(1)}
        </p>
      </header>

      <div className="relative w-full max-w-[360px]">
        <label className="sr-only" htmlFor="busca-das-configuracoes">
          {t("Buscar uma configuração…")}
        </label>
        <IconeDoMenu
          nome="search"
          pequeno
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-subtle"
        />
        <input
          id="busca-das-configuracoes"
          type="search"
          autoComplete="off"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={t("Buscar uma configuração…")}
          className="h-10 w-full rounded-sm border border-transparent bg-surface-elevated pr-4 pl-[38px] text-sm text-text placeholder:text-text-subtle hover:border-border-strong focus-visible:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/25 focus-visible:outline-hidden"
        />
      </div>

      {visiveis.length === 0 ? (
        <p className="text-text-muted">{t("Nenhuma configuração com esse nome.")}</p>
      ) : (
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr))]">
          {visiveis.map((secao) => {
            const id = idDaSecao(secao.titulo);
            return (
              <section
                key={secao.titulo}
                className="grid gap-2.5 rounded-md border border-border bg-surface p-5"
                aria-labelledby={id}
              >
                <h2 id={id} className="font-display text-base leading-[1.2] font-[650]">
                  {t(secao.titulo)}
                </h2>
                <ul className="m-0 grid list-none gap-0.5 p-0">
                  {secao.itens.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="flex min-h-10 items-center gap-2.5 rounded-sm px-2 font-medium text-text-muted no-underline transition-colors hover:bg-surface-elevated hover:text-text focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
                      >
                        <IconeDoMenu nome={item.icone} pequeno />
                        <span>{t(rotuloDoItem(item))}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
