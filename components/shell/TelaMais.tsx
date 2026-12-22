"use client";

import Link from "next/link";
import { useTransition } from "react";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useMostrarItemDosComentarios } from "@/hooks/comentarios/useMostrarItemDosComentarios";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoPapel } from "@/lib/auth/types";
import { menuLateral } from "@/lib/navigation/menu-lateral";
import { useTheme } from "@/lib/theme";
import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContadorDeAlertas } from "@/components/shell/ContadorDeAlertas";
import { ContadorDeComentarios } from "@/components/shell/ContadorDeComentarios";
import { ContadorDeTarefas } from "@/components/shell/ContadorDeTarefas";
import { ConnectionHealthDot } from "@/components/connections/ConnectionHealthDot";
import { SeletorDeIdioma } from "@/components/shell/SeletorDeIdioma";
import { useAtalhosDoMenu } from "@/lib/branding/atalhos-contexto";
import { hostDoAtalho } from "@/lib/branding/atalhos-do-menu";
import { TenantSwitcher } from "@/components/shell/TenantSwitcher";

function iniciais(nome: string | null, email: string): string {
  if (nome && nome.trim()) return nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return email.slice(0, 2).toUpperCase();
}

/** `.list__item` do protótipo com o quadrado do ícone (`.kb__icon`). */
const LINHA =
  "flex min-h-14 w-full items-center gap-3 border-b border-border px-4 py-3 text-left text-text no-underline last:border-b-0 hover:bg-surface-elevated";
const QUADRO_DO_ICONE =
  "grid h-10 w-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted";

function Linha({ href, icone, titulo, sub, children }: { href: string; icone: NomeDoIcone; titulo: string; sub?: string; children?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className={LINHA}>
        <span className={QUADRO_DO_ICONE}>
          <IconeDoMenu nome={icone} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{titulo}</span>
          {sub ? <span className="block truncate text-[13px] text-text-subtle">{sub}</span> : null}
        </span>
        {children}
        <IconeDoMenu nome="right" pequeno className="text-text-subtle" />
      </Link>
    </li>
  );
}

/**
 * A tela "Mais" do celular, igual ao protótipo (`mais()` em `assets/app.js`).
 * Os grupos são os do menu lateral (`menuLateral`), com a mesma régua de papel,
 * plano e módulo: nada aparece aqui que o menu do computador não mostraria.
 */
export function TelaMais() {
  const t = useT();
  const { user, activeOrg, signOut } = useAuth();
  const vix = useVixPresente();
  const mostrarComentarios = useMostrarItemDosComentarios();
  const { theme, setTheme } = useTheme();
  const [saindo, startTransition] = useTransition();
  const grupos = menuLateral(
    user.is_platform_admin && !user.support,
    activeOrg?.role ?? null,
    activeOrg?.interface_settings,
    activeOrg?.modulos_ligados ?? [],
    activeOrg?.capacidades_ligadas ?? [],
    activeOrg?.modulos_conectados ?? [],
    mostrarComentarios,
  );
  const atalhos = useAtalhosDoMenu();
  const sub = [activeOrg?.name, activeOrg?.role ? t(rotuloDoPapel(activeOrg.role)) : null].filter(Boolean).join(" · ");

  return (
    <div className="grid gap-4">
      <h1 className="sr-only">{t("Mais")}</h1>
      <div className="flex items-center gap-3 py-1">
        <span className="relative shrink-0">
          <Avatar className="h-12 w-12">
            {user.avatar_url && <AvatarImage src={user.avatar_url} alt="" />}
            <AvatarFallback className="font-display text-lg">{iniciais(user.full_name, user.email)}</AvatarFallback>
          </Avatar>
          <span aria-hidden className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-bg" />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block truncate">{user.full_name ?? user.email}</b>
          {sub ? <div className="truncate text-[13px] text-text-subtle">{sub}</div> : null}
        </div>
        <Link
          href="/app/ai/inbox"
          className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-border-control bg-surface px-3 text-[13px] font-semibold text-text no-underline hover:bg-surface-elevated"
        >
          <IconeDoMenu nome="bell" pequeno />
          <span>{t("Avisos")}</span>
        </Link>
      </div>

      {vix ? (
        <button
          type="button"
          onClick={() => abrirOVix()}
          className="flex min-h-14 w-full items-center gap-3 rounded-md border border-border bg-surface px-4 py-3 text-left"
        >
          <span className="orbe" aria-hidden>
            <span className="orbe__core" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t("Falar com o Vix")}</span>
            <span className="block text-[13px] text-text-subtle">{t("Seu assistente")}</span>
          </span>
          <IconeDoMenu nome="right" pequeno className="text-text-subtle" />
        </button>
      ) : null}

      {grupos.map(({ group, items }) => (
        <section key={group.id} className="grid gap-2">
          <h2 className="font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-text-subtle uppercase">
            {t(group.label)}
          </h2>
          <div className="overflow-hidden rounded-md border border-border bg-surface">
            <ul>
              {items.map((i) => (
                <Linha key={i.href} href={i.href} icone={i.icone} titulo={t(i.label)}>
                  {i.contador === "fila" && <ContadorDaFila compacto={false} />}
                  {i.contador === "alertas" && <ContadorDeAlertas compacto={false} />}
                  {i.contador === "comentarios" && <ContadorDeComentarios compacto={false} />}
                  {i.contador === "tarefas" && <ContadorDeTarefas compacto={false} />}
                  {i.saude && <ConnectionHealthDot className="ml-auto" />}
                </Linha>
              ))}
              {group.hub ? <Linha href={group.hub.href} icone="right" titulo={t(group.hub.label)} /> : null}
            </ul>
          </div>
        </section>
      ))}

      {atalhos.length > 0 ? (
        // Os atalhos externos da empresa (os mesmos do menu lateral). O protótipo
        // não os mostra; no celular moram aqui, logo depois dos grupos do menu.
        <section className="grid gap-2">
          <h2 className="font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-text-subtle uppercase">
            {t("Atalhos")}
          </h2>
          <div className="overflow-hidden rounded-md border border-border bg-surface">
            <ul>
              {atalhos.map((atalho) => (
                <li key={atalho.nome}>
                  <a
                    href={atalho.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-atalho-externo=""
                    title={hostDoAtalho(atalho.url)}
                    aria-label={`${atalho.nome} ${t("(abre em nova aba)")}`}
                    className={LINHA}
                  >
                    <span className={QUADRO_DO_ICONE}>
                      <IconeDoMenu nome="link" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{atalho.nome}</span>
                    <IconeDoMenu nome="right" pequeno className="text-text-subtle" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <div className="overflow-hidden rounded-md border border-border bg-surface">
        <ul>
          <li>
            <TenantSwitcher lugar="linha" />
          </li>
          <li className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3">
            <span className={QUADRO_DO_ICONE}>
              <IconeDoMenu nome="globe" />
            </span>
            <span className="min-w-0 flex-1 font-semibold">{t("Idioma")}</span>
            <SeletorDeIdioma />
          </li>
          <li>
            <button
              type="button"
              className={LINHA}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              suppressHydrationWarning
            >
              <span className={QUADRO_DO_ICONE}>
                <IconeDoMenu nome="moon" />
              </span>
              <span className="min-w-0 flex-1 font-semibold">{t("Tema escuro")}</span>
            </button>
          </li>
          {user.is_platform_admin ? (
            <Linha href="/admin/dashboard" icone="server" titulo={t("Admin da plataforma")} sub={t("Só para quem administra a instalação")} />
          ) : null}
          <li>
            <button
              type="button"
              className={`${LINHA} text-error`}
              disabled={saindo}
              onClick={() => startTransition(async () => { await signOut(); })}
            >
              <span className={QUADRO_DO_ICONE}>
                <IconeDoMenu nome="logout" />
              </span>
              <span className="min-w-0 flex-1 font-semibold">{t("Sair")}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
