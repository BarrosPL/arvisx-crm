"use client";

import Link from "next/link";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { blocosVisiveis, rotuloDaVersao } from "@/lib/ajuda/hub";
import { destinosDaInterface } from "@/lib/navigation/interface";
import { BookOpen, CaretRight } from "@/lib/ui/icons";
import { BlocoDoPapel } from "./_papel";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";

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

  // Desenho do protótipo (`#/ajuda`): título "Ajuda e treinamento", o Guia de
  // uso num cartão largo, os blocos em quatro colunas, a nota de que os blocos
  // seguem o menu e, por último, o que o papel pode e não pode abrir.
  return (
    <div className="flex h-full flex-col gap-6">
      <CabecalhoDaPagina
        titulo={t("Ajuda e treinamento")}
        voltar={{ href: "/app/mais", rotulo: t("Mais") }}
        sub={t("O caminho para cada tarefa, e onde ir quando algo não sai como esperado.")}
      />

      {treinamento && (
        <Link
          href="/app/ajuda/treinamento"
          data-testid="ajuda-treinamento"
          className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3.5 text-text hover:border-border-strong"
        >
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
          >
            <BookOpen size={18} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold">{t(treinamento.label)}</span>
            <span className="text-xs text-text-muted">{t(treinamento.description)}</span>
          </span>
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {blocos.map((bloco) => (
          <section
            key={bloco.titulo}
            className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5"
          >
            <h2 className="font-display text-base leading-tight font-semibold text-text">{t(bloco.titulo)}</h2>
            <ul className="flex flex-col">
              {bloco.itens.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={t(item.detalhe)}
                    data-testid={`ajuda-${item.href.replace(/\//g, "-")}`}
                    className="flex min-h-11 items-center gap-3 border-b border-border px-4 py-3 text-text"
                  >
                    <span
                      aria-hidden
                      className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
                    >
                      <CaretRight size={16} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">{t(item.texto)}</span>
                      {/* Só o rótulo, sem comparar com a instalação (#3863, doc
                          517): o artigo vem na mesma imagem que o exibe, então o
                          aviso de atraso aqui só apareceria falso. Ele é da F3. */}
                      <span className="text-[11px] text-text-muted">
                        {t("Vale a partir da versão {versao}").replace(
                          "{versao}",
                          rotuloDaVersao(item.desde),
                        )}
                      </span>
                    </span>
                    <CaretRight size={14} aria-hidden className="shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <p className="text-[13px] text-text-muted">{t("Os blocos aparecem conforme o que está no seu menu.")}</p>

      <BlocoDoPapel papel={activeOrg?.role ?? null} destinos={destinos} />
    </div>
  );
}
