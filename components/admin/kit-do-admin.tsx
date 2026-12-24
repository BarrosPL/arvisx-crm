"use client";
import { IconeDoAdmin } from "./IconeDoAdmin";
import { cn } from "@/lib/utils";

/**
 * Peças que as listas do admin repetem no protótipo aprovado
 * (`assets/completo-admin.js` + `kit.js`), num lugar só para as telas do
 * `/admin/*` ficarem iguais entre si — RODADA DE FIDELIDADE (22/12/2026).
 */

/** Caixa da tabela (`.table-wrap`): borda, fundo do cartão e canto médio. */
export const CAIXA_DA_TABELA = "overflow-hidden rounded-md border border-border bg-surface";

/**
 * `K.search` do protótipo (`.search.tb-search`): lupa à esquerda, fundo cinza,
 * sem borda, entre 220px e 360px. O rótulo acessível e o texto de exemplo
 * são separados, como no protótipo ("Buscar tenants" / "Buscar por nome...").
 */
export function BuscaDoAdmin({
  rotulo,
  exemplo,
  valor,
  aoMudar,
  className,
}: {
  rotulo: string;
  exemplo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative min-w-[220px] flex-1 basis-[220px] sm:max-w-[360px]", className)}>
      <IconeDoAdmin
        nome="search"
        pequeno
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-subtle"
      />
      <input
        type="search"
        autoComplete="off"
        placeholder={exemplo}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-label={rotulo}
        className="h-10 w-full rounded-sm border border-transparent bg-surface-elevated pr-3 pl-[38px] text-sm text-text placeholder:text-text-subtle hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:outline-hidden"
      />
    </div>
  );
}

/**
 * Data como o protótipo escreve nas listas do admin: "hoje 09:40" no mesmo
 * dia e "20/11/2026" nos outros.
 */
export function dataDoAdmin(
  iso: string | null | undefined,
  idioma: string,
  hoje: string,
  ontem?: string,
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const agora = new Date();
  if (d.toDateString() === agora.toDateString()) {
    const hora = new Intl.DateTimeFormat(idioma, { hour: "2-digit", minute: "2-digit" }).format(d);
    return `${hoje} ${hora}`;
  }
  const vespera = new Date(agora);
  vespera.setDate(agora.getDate() - 1);
  if (ontem && d.toDateString() === vespera.toDateString()) {
    const hora = new Intl.DateTimeFormat(idioma, { hour: "2-digit", minute: "2-digit" }).format(d);
    return `${ontem} ${hora}`;
  }
  return new Intl.DateTimeFormat(idioma, { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

/**
 * `APP.empty` do protótipo: a arte da órbita (88px), o título e o texto. A arte
 * é a mesma das telas vazias do CRM: elipse em ouro tracejada, o disco e o
 * sinal no meio.
 */
export function VazioDoAdmin({ titulo, texto }: { titulo: string; texto?: string }) {
  return (
    <div className="grid justify-items-center gap-3 px-6 py-10 text-center">
      <svg viewBox="0 0 88 88" aria-hidden className="size-[88px]">
        <ellipse
          cx="44"
          cy="46"
          rx="36"
          ry="13"
          fill="none"
          stroke="var(--color-ouro)"
          strokeWidth="1.5"
          transform="rotate(-14 44 46)"
          strokeDasharray="150 30"
        />
        <circle cx="44" cy="44" r="18" fill="var(--color-surface-elevated)" stroke="var(--color-border-strong)" />
        <g transform="translate(32 32)" stroke="var(--color-text-muted)" fill="none" strokeWidth="1.6" strokeLinecap="round">
          <path d="M5 12l5 5 9-10" />
        </g>
        <circle cx="78" cy="34" r="3" fill="var(--color-ouro)" />
      </svg>
      <h2 className="font-display text-xl leading-tight font-semibold">{titulo}</h2>
      {texto ? <p className="max-w-[40ch] text-text-muted">{texto}</p> : null}
    </div>
  );
}
