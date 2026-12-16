"use client";

/**
 * As sub-telas de Comentários, cada uma com endereço próprio (seção 9.2 da spec
 * dos agentes de comentários): "Para aprovar (N)", "Todos" e "Com a equipe".
 * O N é o mesmo número do menu (`useContagemDeSugestoes`).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useContagemDeSugestoes } from "@/hooks/comentarios/useContagemDeSugestoes";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

export const ABAS_DOS_COMENTARIOS = [
  { href: "/app/inbox/comentarios/aprovar", rotulo: "Para aprovar" },
  { href: "/app/inbox/comentarios", rotulo: "Todos" },
  { href: "/app/inbox/comentarios/equipe", rotulo: "Com a equipe" },
] as const;

export function AbasDosComentarios() {
  const t = useT();
  const atual = usePathname();
  const aguardando = useContagemDeSugestoes();
  return (
    <nav aria-label={t("Sub-telas de Comentários")} className="flex gap-1 border-b" data-testid="abas-dos-comentarios">
      {ABAS_DOS_COMENTARIOS.map((aba) => {
        const ativa = atual === aba.href;
        return (
          <Link
            key={aba.href}
            href={aba.href}
            aria-current={ativa ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              ativa ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t(aba.rotulo)}
            {aba.href.endsWith("/aprovar") && aguardando > 0 ? ` (${aguardando})` : ""}
          </Link>
        );
      })}
    </nav>
  );
}
