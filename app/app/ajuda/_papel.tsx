"use client";

import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { ajudaDoPapel } from "@/lib/ajuda/papel";
import { Check, X } from "@/lib/ui/icons";

/**
 * "O QUE O SEU PAPEL PODE FAZER" (issue #3567, fatia F2).
 *
 * Fica ACIMA do índice: a pessoa chega sabendo o que pode, e só então desce
 * para o atalho da tarefa. Sem papel resolvido (instalação sem vínculo, papel
 * de máquina ou papel desconhecido) o bloco simplesmente não renderiza — o
 * índice abaixo continua valendo.
 *
 * `destinos` é a MESMA lista que filtra o índice (`destinosDaInterface`): um
 * atalho só aparece se a porta existe no menu desta pessoa. Sem isso o bloco
 * ofereceria link para tela que a empresa escondeu.
 */
export function BlocoDoPapel({
  papel,
  destinos,
}: {
  papel: string | null | undefined;
  destinos: readonly { href: string }[];
}) {
  const t = useT();
  const ajuda = ajudaDoPapel(papel);
  if (!ajuda) return null;

  const visiveis = new Set(destinos.map((destino) => destino.href));
  const poderes = ajuda.poderes.filter((item) => visiveis.has(item.href));

  // Desenho do protótipo (`#/ajuda`): dois cartões lado a lado, cada linha com
  // o ícone em quadrado (✓ pode, ✕ não abre). O resumo do papel fica na dica.
  const linha = "flex min-h-11 items-center gap-3 border-b border-border px-4 py-3 text-sm font-semibold";
  const quadrado = "grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted";
  return (
    <div data-testid="ajuda-do-papel" className="grid gap-4 md:grid-cols-[repeat(auto-fill,minmax(320px,365px))]">
      <section aria-labelledby="ajuda-do-papel-titulo" title={t(ajuda.resumo)} className="rounded-lg border border-border bg-surface p-5">
        <h2 id="ajuda-do-papel-titulo" className="mb-2 font-display text-base leading-tight font-semibold text-text">
          {t("O que o seu papel pode fazer")}
        </h2>
        <ul className="flex flex-col">
          {poderes.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`${linha} hover:text-text`}
                data-testid={`ajuda-papel-${item.href.replace(/\//g, "-")}`}
              >
                <span aria-hidden className={quadrado}><Check size={16} /></span>
                {t(item.texto)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {ajuda.limites.length > 0 && (
        <section className="rounded-lg border border-border bg-surface p-5">
          <h2 className="mb-2 font-display text-base leading-tight font-semibold text-text">{t("O que este papel não abre")}</h2>
          <ul className="flex flex-col">
            {ajuda.limites.map((item) => (
              <li key={item.href} data-testid={`ajuda-limite-${item.href.replace(/\//g, "-")}`} className={linha}>
                <span aria-hidden className={quadrado}><X size={16} /></span>
                {t(item.texto)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
