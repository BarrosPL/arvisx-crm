"use client";

import { usePathname } from "next/navigation";
import { useT } from "@/hooks/i18n/useT";

import { cn } from "@/lib/utils";
import { Check } from "@/lib/ui/icons";

export interface PassoVisivel {
  segmento: string;
  rotulo: string;
  cumprido: boolean;
}

/**
 * O indicador de progresso.
 *
 * Duas coisas mudaram, e as duas eram defeito:
 *
 * 1. A lista era FIXA aqui dentro. Ela mostrava "Loja" mesmo quando a
 *    integração estava desligada — o padrão de toda instalação pelo kit — e a
 *    pessoa via um passo que nunca lhe seria oferecido. Agora os passos chegam
 *    de `lib/onboarding/passos.ts`, a mesma fonte que decide a ordem e monta o
 *    resumo final.
 *
 * 2. "Concluído" era `índice < atual`: bastava estar num passo adiante para os
 *    anteriores ficarem verdes, inclusive os que a pessoa pulou e os que nunca
 *    apareceram. Agora quem responde é o estado gravado.
 *
 * O passo ATUAL continua saindo da rota — o header `x-pathname` que alimentava
 * isso antes nunca era escrito por ninguém, e o indicador ficava travado no
 * primeiro passo o wizard inteiro.
 */
export function Stepper({ passos }: { passos: PassoVisivel[] }) {
  const t = useT();
  const pathname = usePathname() ?? "";
  const idx = passos.findIndex((p) => pathname.includes(`/${p.segmento}`));

  // `.ksteps` do protótipo: os passos em linha (quebram quando não cabem),
  // número num círculo de 24px; feito = verde com o check, atual = contorno
  // ouro com o halo e o rótulo em negrito.
  return (
    <nav>
      <ol aria-label={t("Etapas da configuração")} className="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-1.5 p-0">
        {passos.map((p, i) => {
          const isActive = i === idx;
          const feito = !isActive && p.cumprido;
          return (
            <li
              key={p.segmento}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 text-[13px]",
                isActive ? "font-semibold text-text" : feito ? "text-text" : "text-text-muted",
              )}
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] font-mono text-xs font-semibold",
                  isActive && "border-ouro text-ouro-texto shadow-[0_0_0_3px_var(--color-ouro-fundo)]",
                  feito && "border-success bg-success text-on-status",
                  !isActive && !feito && "border-border-control",
                )}
              >
                {feito ? <Check size={12} weight="bold" aria-hidden /> : <span aria-hidden>{i + 1}</span>}
              </span>
              {/* Some visualmente abaixo de `sm`: os rótulos são frases (`Quem
                  trabalha com ele`, `Onde ele organiza`), não palavras — com 7
                  passos espremidos num celular de 375px não havia como ler o
                  resto. A tela de cada passo já mostra o título por extenso
                  (`<h2>`), então o rótulo aqui é reforço, não a única fonte —
                  `sr-only` mantém ele lido por leitor de tela mesmo escondido. */}
              <span className="sr-only sm:not-sr-only">
                {t(p.rotulo)}
                {/* O check é só desenho: quem usa leitor de tela ouve que a etapa foi concluída. */}
                {feito ? <span className="sr-only"> ({t("Concluída")})</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
