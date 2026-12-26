"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useT } from "@/hooks/i18n/useT";
import { CaretRight } from "@/lib/ui/icons";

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
 * a busca "Buscar uma configuração…" e, na versão A (24/12/2026), os grupos com
 * nome e contagem, cada configuração num cartão com ícone, nome e frase curta.
 *
 * A busca filtra os itens pelo nome e pela frase, na própria tela; grupo sem
 * item que case some enquanto a busca está preenchida.
 */
export function HubDasConfiguracoes({
  secoes,
  nomeDaEmpresa,
  avisoSemOrganizacao,
}: {
  secoes: SecaoDasConfiguracoes[];
  nomeDaEmpresa: string | null;
  /**
   * O aviso de quem entrou sem organização (#6449), montado pela página: sem
   * organização nenhuma seção sobra e o índice ficava só com o título.
   */
  avisoSemOrganizacao?: ReactNode;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const frase = t("tudo que dá para ajustar, em um lugar");
  const termo = busca.trim().toLocaleLowerCase();
  const visiveis = secoes
    .map((s) => ({
      ...s,
      itens: termo
        ? s.itens.filter((i) =>
            `${t(rotuloDoItem(i))} ${i.frase ? t(i.frase) : ""}`
              .toLocaleLowerCase()
              .includes(termo),
          )
        : s.itens,
    }))
    .filter((s) => s.itens.length > 0);

  return (
    <div className="grid content-start gap-4 lg:gap-6" data-testid="hub-das-configuracoes">
      {/* Celular (protótipo mobile-novo `#/configuracoes`): o título fica na barra do topo
          (aqui só para leitor de tela) e a frase da empresa aparece, em 13px. */}
      <header>
        <h1 className="font-display text-4xl leading-[1.05] font-[650] tracking-[-0.03em] max-lg:sr-only">
          {t("Configurações")}
        </h1>
        <p className="mt-1.5 text-base text-text-muted max-lg:mt-0 max-lg:text-[13px]">
          {nomeDaEmpresa
            ? `${nomeDaEmpresa} · ${frase}`
            : frase.charAt(0).toUpperCase() + frase.slice(1)}
        </p>
      </header>

      {avisoSemOrganizacao}

      <div className="relative w-full max-w-[360px] max-lg:max-w-none">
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
        <div className="grid gap-7 max-lg:gap-5">
          {visiveis.map((secao) => {
            const id = idDaSecao(secao.titulo);
            return (
              // Versão A (24/12/2026): o grupo é um título com a contagem, e cada
              // configuração um cartão com ícone, nome e frase. 3 colunas no
              // computador; no celular, um cartão por linha com a seta à direita.
              <section key={secao.titulo} className="grid gap-3 max-lg:gap-2" aria-labelledby={id}>
                <h2
                  id={id}
                  className="flex items-baseline gap-2 font-display text-[15px] leading-[1.2] font-[650] text-text max-lg:font-sans max-lg:text-[13px] max-lg:font-semibold max-lg:tracking-[0.05em] max-lg:text-text-subtle max-lg:uppercase"
                >
                  {t(secao.titulo)}
                  <small className="font-sans text-[13px] font-medium tracking-normal text-text-subtle normal-case">
                    {secao.itens.length}
                  </small>
                </h2>
                <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 max-lg:gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {secao.itens.map((item) => (
                    <li key={item.href} className="min-w-0">
                      <Link
                        href={item.href}
                        className="flex h-full min-h-16 items-start gap-3 rounded-md border border-border bg-surface p-3.5 text-text no-underline shadow-xs transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-border-strong hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-lg:items-center max-lg:p-3 max-lg:hover:translate-y-0"
                      >
                        <span
                          aria-hidden
                          className="grid size-[38px] shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted"
                        >
                          <IconeDoMenu nome={item.icone} />
                        </span>
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <b className="text-[14.5px] leading-snug font-[650]">
                            {t(rotuloDoItem(item))}
                          </b>
                          {item.frase ? (
                            <small className="text-[13px] leading-[1.35] text-text-subtle">
                              {t(item.frase)}
                            </small>
                          ) : null}
                        </span>
                        <CaretRight
                          size={16}
                          aria-hidden
                          className="shrink-0 self-center text-text-subtle lg:hidden"
                        />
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
