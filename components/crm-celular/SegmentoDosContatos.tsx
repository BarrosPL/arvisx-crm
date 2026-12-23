"use client";

import Link from "next/link";

import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

type Aba = "contatos" | "empresas" | "pessoas";

const ABAS: { aba: Aba; href: string; rotulo: string }[] = [
  { aba: "contatos", href: "/app/contacts", rotulo: "Contatos" },
  { aba: "empresas", href: "/app/companies", rotulo: "Empresas" },
  { aba: "pessoas", href: "/app/people", rotulo: "Pessoas" },
];

/**
 * O SEGMENTADO "Contatos · Empresas · Pessoas" do topo da aba Contatos no
 * celular (protótipo `mobile-novo`, `.seg` de `#/contatos`, `#/empresas` e
 * `#/pessoas`). No computador os três moram no menu lateral, então quem monta
 * isto é só o desenho do celular.
 *
 * Empresas e Pessoas são módulo opcional (`crm_b2b`): com o módulo desligado
 * para quem vê, as duas abas somem e, sobrando só Contatos, o segmentado
 * inteiro some (um segmento de uma opção não escolhe nada).
 */
export function SegmentoDosContatos({ atual }: { atual: Aba }) {
  const t = useT();
  const { visiveis } = useDestinosVisiveis();
  const abas = ABAS.filter((a) => a.aba === "contatos" || visiveis.has(a.href));
  if (abas.length < 2) return null;
  return (
    <nav
      aria-label={t("Contatos, empresas e pessoas")}
      className="grid gap-0.5 rounded-[12px] bg-surface-elevated p-[3px]"
      style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}
      data-testid="segmento-dos-contatos"
    >
      {abas.map((a) => (
        <Link
          key={a.aba}
          href={a.href}
          aria-current={a.aba === atual ? "page" : undefined}
          className={cn(
            "grid min-h-10 place-items-center rounded-[9px] text-[14.5px] font-semibold no-underline",
            a.aba === atual ? "bg-surface text-text shadow-sm" : "text-text-muted",
          )}
        >
          {t(a.rotulo)}
        </Link>
      ))}
    </nav>
  );
}
