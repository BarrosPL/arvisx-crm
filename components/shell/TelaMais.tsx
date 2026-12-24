"use client";

import Link from "next/link";
import { useTransition } from "react";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { OrbeDoVix } from "@/components/shell/AcoesDoTopo";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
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
  if (nome && nome.trim())
    return nome
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase();
  return email.slice(0, 2).toUpperCase();
}

/**
 * `.opt.mais__i` do protótipo `mobile-novo` (`m.css` + `m-telas.css`): linha de
 * 56px sem divisória, ícone solto de 22px em `--ink-2`, texto de 16px e a seta
 * pequena à direita. O cartão (`.card.mais`) dá 4px em cima e embaixo; a linha,
 * 8px de cada lado.
 */
const LINHA =
  "flex min-h-14 w-full items-center gap-3 rounded-[12px] px-2 text-left text-base text-text no-underline active:bg-surface-elevated [&>svg:first-child]:text-text-muted";
const CARTAO = "rounded-[16px] border border-border bg-surface py-1";
const TITULO_DO_GRUPO =
  "px-4 pt-3.5 pb-1.5 font-mono text-[12px] leading-none font-semibold tracking-[0.04em] text-text-subtle uppercase";
/** `.mais__i .badge`: o número escuro de 22px (cor do botão principal). */
const SELO_DA_LINHA =
  // Só o selo COM número vira o escuro de 22px; o ponto de estado (ex.:
  // Conexões fora do ar) continua ponto.
  "ml-auto [&>span]:ml-0 [&>span:not(:empty)]:h-[22px] [&>span:not(:empty)]:min-w-[22px] [&>span:not(:empty)]:bg-cta [&>span:not(:empty)]:px-1.5 [&>span:not(:empty)]:text-[12px] [&>span:not(:empty)]:text-cta-foreground";

function Linha({
  href,
  icone,
  titulo,
  sub,
  children,
}: {
  href: string;
  icone: NomeDoIcone;
  titulo: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <li>
      <Link href={href} className={LINHA}>
        <IconeDoMenu nome={icone} />
        <span className="grid min-w-0 flex-1">
          <span className="truncate">{titulo}</span>
          {sub ? <small className="text-[13px] leading-[1.3] text-text-subtle">{sub}</small> : null}
        </span>
        {children ? <span className={SELO_DA_LINHA}>{children}</span> : null}
        <IconeDoMenu nome="right" pequeno className="shrink-0 text-text-subtle" />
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
  const sub = [activeOrg?.name, activeOrg?.role ? t(rotuloDoPapel(activeOrg.role)) : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid gap-3">
      <h1 className="sr-only">{t("Mais")}</h1>
      {/* `.card.mais__me`: o perfil, com o botão Avisos. */}
      <div className={`${CARTAO} flex items-center gap-3 px-4 py-3`}>
        <span className="relative shrink-0">
          <Avatar className="h-9 w-9">
            {user.avatar_url && <AvatarImage src={user.avatar_url} alt="" />}
            <AvatarFallback className="font-display text-[13px]">
              {iniciais(user.full_name, user.email)}
            </AvatarFallback>
          </Avatar>
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <b className="truncate">{user.full_name ?? user.email}</b>
          {sub ? <small className="text-[13px] text-text-muted">{sub}</small> : null}
        </div>
        <Link
          href="/app/ai/inbox"
          className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[9px] border border-border-control bg-surface px-3 text-[13.5px] font-[650] whitespace-nowrap text-text no-underline active:scale-[.98]"
        >
          <IconeDoMenu nome="bell" pequeno />
          <span>{t("Avisos")}</span>
        </Link>
      </div>

      {vix ? (
        <ul className={CARTAO}>
          <li>
            <button type="button" onClick={() => abrirOVix()} className={LINHA}>
              <OrbeDoVix className="h-5 w-5 text-ouro-texto" />
              <span className="grid min-w-0 flex-1">
                <span>{t("Falar com o Vix")}</span>
                <small className="text-[13px] leading-[1.3] text-text-subtle">
                  {t("Seu assistente")}
                </small>
              </span>
              <IconeDoMenu nome="right" pequeno className="shrink-0 text-text-subtle" />
            </button>
          </li>
          <Linha
            href="/app/ai/vix"
            icone="sparkle"
            titulo={t("Página do Vix")}
            sub={t("Conversas anteriores, implantação e resumo do dia")}
          />
        </ul>
      ) : null}

      {grupos.map(({ group, items }) => (
        <section key={group.id} className="grid">
          <h2 className={TITULO_DO_GRUPO}>{t(group.label)}</h2>
          <ul className={CARTAO}>
            {items.map((i) => (
              <Linha key={i.href} href={i.href} icone={i.icone} titulo={t(i.label)}>
                {i.contador === "fila" && <ContadorDaFila compacto={false} />}
                {i.contador === "alertas" && <ContadorDeAlertas compacto={false} />}
                {i.contador === "comentarios" && <ContadorDeComentarios compacto={false} />}
                {i.contador === "tarefas" && <ContadorDeTarefas compacto={false} />}
                {i.saude && <ConnectionHealthDot className="ml-auto" />}
              </Linha>
            ))}
            {group.hub ? (
              <Linha href={group.hub.href} icone="layers" titulo={t(group.hub.label)} />
            ) : null}
          </ul>
        </section>
      ))}

      {atalhos.length > 0 ? (
        // Os atalhos externos da empresa (os mesmos do menu lateral). O protótipo
        // não os mostra; no celular moram aqui, logo depois dos grupos do menu.
        <section className="grid">
          <h2 className={TITULO_DO_GRUPO}>{t("Atalhos")}</h2>
          <ul className={CARTAO}>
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
                  <IconeDoMenu nome="link" />
                  <span className="min-w-0 flex-1 truncate">{atalho.nome}</span>
                  <IconeDoMenu nome="right" pequeno className="shrink-0 text-text-subtle" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ul className={CARTAO}>
        <li>
          <TenantSwitcher lugar="linha" />
        </li>
        <li>
          {/* `label.opt` com o interruptor (`.fsw--inline`) no fim da linha. */}
          <label className={`${LINHA} cursor-pointer`} suppressHydrationWarning>
            <IconeDoMenu nome="moon" />
            <span className="min-w-0 flex-1">{t("Tema escuro")}</span>
            <Switch
              checked={theme === "dark"}
              onCheckedChange={(ligado) => setTheme(ligado ? "dark" : "light")}
              aria-label={t("Tema escuro")}
            />
          </label>
        </li>
        <li className="flex min-h-14 items-center gap-3 px-2">
          {/* Idioma: o protótipo não desenha esta linha, mas o menu do computador
              troca o idioma — o celular não perde a função. */}
          <span className="text-text-muted">
            <IconeDoMenu nome="globe" />
          </span>
          <span className="min-w-0 flex-1">{t("Idioma")}</span>
          <SeletorDeIdioma />
        </li>
        {user.is_platform_admin ? (
          <Linha
            href="/admin/dashboard"
            icone="shield"
            titulo={t("Admin da plataforma")}
            sub={t("Só para quem administra a instalação")}
          />
        ) : null}
        <li>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className={`${LINHA} text-error [&>svg:first-child]:text-error`}
                disabled={saindo}
              >
                <IconeDoMenu nome="logout" />
                <span className="min-w-0 flex-1">{t("Sair")}</span>
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("Sair da conta?")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t(
                    "Você volta para a tela de entrada. As conversas continuam com a equipe e com a IA.",
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    startTransition(async () => {
                      await signOut();
                    })
                  }
                >
                  {t("Sair")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </li>
      </ul>
    </div>
  );
}
