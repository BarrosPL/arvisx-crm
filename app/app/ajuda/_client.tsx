"use client";

import Link from "next/link";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { blocosVisiveis } from "@/lib/ajuda/hub";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { BookOpen, CaretRight } from "@/lib/ui/icons";
import { BlocoDoPapel } from "./_papel";

export function AjudaConteudo({
  atualizacaoPelaTela = false,
}: {
  /**
   * ArvisX: `ATUALIZACAO_PELA_TELA=on` no servidor (lido em `page.tsx`).
   * Desligado (padrão), o atalho do instalador não aparece: a tela dá 404.
   */
  atualizacaoPelaTela?: boolean;
} = {}) {
  const t = useT();
  const { user, activeOrg } = useAuth();
  // O mesmo contexto enriquecido pelo layout e a mesma régua do Sidebar.
  // Arrays vazios são intencionais: undefined desligaria esses filtros.
  const destinos = destinosDaInterface(
    activeOrg?.interface_settings,
    user.is_platform_admin && !user.support,
    activeOrg?.role ?? null,
    activeOrg?.modulos_ligados ?? [],
    activeOrg?.capacidades_ligadas ?? [],
  );
  // A leitura de Atualização aceita plataforma também em suporte; não é o
  // bypass de papel dos atalhos regulares (settings/atualizacao/page.tsx).
  const blocos = blocosVisiveis(user.is_platform_admin && atualizacaoPelaTela, destinos);
  // ArvisX: o treinamento do cliente segue a mesma régua (é item do catálogo).
  const treinamento = destinos.find((d) => d.href === "/app/ajuda/treinamento");

  return (
    <div className="flex h-full flex-col gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{t("Ajuda")}</h1>
        <p className="mt-1.5 text-sm text-text-muted lg:text-lg">
          {t("Aprenda a usar no seu ritmo")}
        </p>
      </header>

      {/* O alcance do papel vem ANTES do índice: "posso" antes de "onde". */}
      <BlocoDoPapel papel={activeOrg?.role ?? null} destinos={destinos} />
      {/*
        Desenho "Órbita" (protótipo `#/ajuda`): o treinamento num cartão largo com
        ícone, e cada bloco num cartão com a lista de atalhos (seta em quadrado).
        O detalhe de cada atalho continua embaixo do nome.
      */}
      {treinamento && (
        <Link
          href="/app/ajuda/treinamento"
          data-testid="ajuda-treinamento"
          className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-surface p-4 text-text hover:border-border-strong"
        >
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
          >
            <BookOpen size={18} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-base font-semibold">{t(treinamento.label)}</span>
            <span className="text-sm text-text-muted">{t(treinamento.description)}</span>
          </span>
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {blocos.map((bloco) => (
          <section
            key={bloco.titulo}
            className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5"
          >
            <h2 className="text-base font-semibold text-text">{t(bloco.titulo)}</h2>
            <ul className="flex flex-col divide-y divide-border">
              {bloco.itens.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    data-testid={`ajuda-${item.href.replace(/\//g, "-")}`}
                    className="flex min-h-11 items-center gap-3 py-3 hover:text-text"
                  >
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
                    >
                      <CaretRight size={16} />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-semibold">{t(item.texto)}</span>
                      <span className="text-xs text-text-muted">{t(item.detalhe)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
