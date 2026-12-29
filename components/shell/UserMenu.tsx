"use client";
import type React from "react";
import { useTransition } from "react";
import { useUser, useAuth, useActiveOrg } from "@/hooks/auth/AuthProvider";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { useHotkeys } from "react-hotkeys-hook";
import { trocarIdioma } from "@/app/actions/settings/trocarIdioma";
import { useTheme } from "@/lib/theme";
import { useAplicarIdioma, useIdioma } from "@/lib/i18n/IdiomaProvider";
import { type Idioma } from "@/lib/i18n/idiomas";
import { IDIOMAS_VISIVEIS, idiomaVisivelPorCodigo } from "@/lib/i18n/registro";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SeletorDeIdioma } from "@/components/shell/SeletorDeIdioma";
import { useT } from "@/hooks/i18n/useT";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConviteDeInstalacao } from "@/lib/pwa/convite-de-instalacao";
import { pedirInstalacao } from "@/lib/pwa/pedido-de-instalacao";
import { Check, DownloadSimple, SignOut, ShieldCheck } from "@/lib/ui/icons";

function initials(name: string | null, email: string): string {
  if (name && name.trim()) {
    return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

/**
 * `lugar`: "topo" é o cabeçalho do celular; "menu" é o rodapé da coluna do menu
 * no computador (protótipo "Órbita": avatar, nome e organização numa linha, e o
 * menu da conta abre para cima); "trilho" é o menu recolhido de 64px, em coluna.
 * Idioma e tema continuam a um clique, ao lado do avatar, nos três lugares — no
 * menu e no trilho o botão da conta vem primeiro (`order-first`).
 *
 * `cedeAosRecados`: com o ícone de recados ao lado (só o dono da instalação),
 * o tema no topo cede o lugar até 411px.
 */
export function UserMenu({
  lugar = "topo",
  cedeAosRecados = false,
}: {
  lugar?: "topo" | "menu" | "trilho";
  cedeAosRecados?: boolean;
}) {
  const t = useT();
  const user = useUser();
  const org = useActiveOrg();
  const { signOut } = useAuth();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const convite = useConviteDeInstalacao();

  if (lugar === "menu") return <ContaNoMenu />;

  return (
    <div
      className={cn(
        "flex items-center gap-2",
        lugar === "trilho" && "flex-col gap-1",
      )}
    >
      <SeletorDeIdioma />
      {/*
        ABAIXO DE 360px O TEMA SAI DO TOPO, E ISSO É O QUE LIBERTA A BUSCA.

        Medido (issue #5096): em 320px os quatro controles da direita (sino,
        idioma, tema, avatar) somam 200px e a coluna da busca fica com 0px — o
        botão Buscar passa por cima do seletor de organização. Tirar o tema
        (44px + 8px de vão) é o menor corte possível que não mexe no que a
        pessoa precisa para ser atendida: idioma fica (quem não lê a interface
        precisa dele), navegação fica, avisos ficam.

        Por que 359 e não `sm`: em 360px a conta fecha com o tema visível e a
        issue manda preservar o desenho de 360 para cima. `max-[359px]` é o
        único corte que deixa 360/375 pixel a pixel como estão. O tema continua
        em `prefers-color-scheme` e a preferência salva vale; em 360px ou mais
        o botão segue na tela.
      */}
      {/*
        Com o ícone de recados no topo (só o dono da instalação), a conta de
        360px não fecha mais com os dois: o tema cede o lugar até 411px, e o
        ícone de recados é quem some abaixo de 360px.
      */}
      <ThemeToggle
        className={
          lugar === "topo" ? (cedeAosRecados ? "max-[411px]:hidden" : "max-[359px]:hidden") : undefined
        }
      />
      <DropdownMenu>
        {
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn("rounded-full", lugar === "trilho" && "order-first")}
              aria-label={`${t("Menu do usuário")}: ${initials(user.full_name, user.email)}`}
            >
              <Avatar className="h-8 w-8">
                {user.avatar_url && <AvatarImage src={user.avatar_url} alt="" />}
                <AvatarFallback>{initials(user.full_name, user.email)}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
        }
        <DropdownMenuContent
          align={lugar === "topo" ? "end" : "start"}
          side={lugar === "topo" ? undefined : "right"}
          className="min-w-[220px]"
        >
          <DropdownMenuLabel>
            <div className="flex flex-col">
              <span className="text-sm font-medium">{user.full_name ?? user.email}</span>
              <span className="truncate text-xs text-muted-foreground">{user.email}</span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {/*
            A PORTA DO MODO ADMINISTRADOR.

            Até aqui só se chegava ao painel da instalação digitando /admin na
            barra de endereços, ou por um item chamado "Gerenciar organizações"
            escondido no seletor de organização — que leva a UMA tela do painel e
            não anuncia que existe um painel.

            Ela não entra em `lib/navigation/registry.ts` de propósito: aquele
            registro descreve a navegação do TENANT (`app/app/**`), e o teste de
            completude varre só aquela raiz — uma entrada para /admin reprovaria
            o CI como link morto. Além disso o registro não sabe expressar "só o
            dono do servidor": o campo `platform` que existe lá é um atalho que
            ABRE tudo para quem é dono, não um cadeado que restringe aos outros.
            Mesmo precedente de `VersionFooter`: porta bespoke, gate próprio.

            O rótulo diz MODO, não "admin": para quem instalou o sistema, o que
            ele quer não é "uma área chamada admin", é "ir para onde eu mexo no
            servidor" — e o subtítulo diz de que servidor se trata.
          */}
          {user.is_platform_admin && (
            <>
              <DropdownMenuItem
                asChild
                /*
                  ⚠️ QUEM NAVEGA É O `onClick` DAQUI, E NÃO O `<Link>`.

                  Medido no CI do #3608 (run 40791878045, job 123178915982): o
                  caso "a porta do modo administrador é achável sem digitar URL"
                  reprovou com a URL em `/app/inbox` — o clique FECHOU o menu
                  (`data-state="closed"` no trace) e **nenhuma** requisição de
                  navegação saiu, nem documento nem `_rsc`. Ou seja: o item foi
                  selecionado e a navegação do `<Link>` se perdeu no meio.

                  O mecanismo é a ORDEM dos handlers: o Next chama o `onClick`
                  que recebe por prop ANTES do `linkClicked` dele (`next/link`
                  16.4.2, `app-dir/link.js`), e esse `onClick` aqui é o do Radix,
                  que termina em `handleSelect` → fecha o menu no meio do MESMO
                  evento. A navegação do `<Link>` é, portanto, a ÚLTIMA coisa a
                  rodar, depois de o menu já ter sido fechado — e foi ela que
                  faltou no CI.

                  Por isso a porta não depende mais dela: não há como provar de
                  fora por que aquele trecho não rodou; há como não depender.
                  `preventDefault` faz o Radix PULAR o `onSelect` (que é quem
                  fecha o menu) e faz o próprio Link desistir no
                  `if (e.defaultPrevented) return` dele; quem leva ao painel é a
                  linha seguinte, uma só vez. O `<a href>` continua ali — clique
                  com ⌘/Ctrl/Shift/Alt ou com o botão do meio não é nosso, e o
                  navegador abre em aba nova como manda o href.
                */
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  ) {
                    return;
                  }
                  event.preventDefault();
                  router.push("/admin");
                }}
              >
                <Link href="/admin" data-testid="porta-modo-administrador">
                  <ShieldCheck size={16} className="mr-2" aria-hidden />
                  <span className="flex flex-col">
                    <span>{t("Modo administrador")}</span>
                    <span className="text-xs text-muted-foreground">
                      {t("Configurar este servidor")}
                    </span>
                  </span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {/*
            INSTALAR O APLICATIVO (ADR-0006, F5). Só aparece quando há uma ação
            direta: o navegador já ofereceu a instalação (abre o diálogo dele) ou é
            iPhone (leva ao passo a passo). Some depois de instalar.
          */}
          {convite !== null && (
            <DropdownMenuItem
              data-testid="instalar-aplicativo-no-menu"
              onClick={() => {
                if (convite === "pedido") void pedirInstalacao().catch(() => undefined);
                else router.push("/app/settings/aplicativo");
              }}
            >
              <DownloadSimple size={16} className="mr-2" aria-hidden />
              {t("Instalar o aplicativo")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={isPending} onClick={() => startTransition(async () => { await signOut(); })}>
            <SignOut size={16} className="mr-2" aria-hidden />
            {t("Sair")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/**
 * O cartão da conta no pé do menu, como no protótipo (`.nav__me`): avatar com o
 * ponto de "online", nome e empresa, e o botão "…" que abre o menu da conta com
 * Meu perfil, Notificações, Trocar de empresa, Alternar tema, Idioma, Modo
 * administrador, Ajuda, Admin da plataforma e Sair. Idioma e tema, que antes
 * eram botões ao lado do avatar, moram dentro deste menu (rodada de fidelidade).
 */
function ContaNoMenu() {
  const t = useT();
  const user = useUser();
  const org = useActiveOrg();
  const { signOut } = useAuth();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const convite = useConviteDeInstalacao();
  const { theme, setTheme } = useTheme();
  const idioma = useIdioma();
  const emVigor = idiomaVisivelPorCodigo(idioma);
  const aplicar = useAplicarIdioma();
  const alternarTema = () => setTheme(theme === "dark" ? "light" : "dark");
  // O mesmo atalho do botão de tema (Cmd/Ctrl+Shift+L), agora que o botão mora no menu.
  useHotkeys("mod+shift+l", alternarTema, { preventDefault: true }, [theme]);

  const escolherIdioma = (novo: Idioma) => {
    if (novo === idioma) return;
    const anterior = idioma;
    aplicar(novo);
    startTransition(async () => {
      const r = await trocarIdioma(novo);
      if (!r.ok) {
        aplicar(anterior);
        toast.error(t("Não foi possível trocar o idioma. Tente de novo."));
        return;
      }
      window.location.reload();
    });
  };
  const irPara = (href: string) => (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    router.push(href);
  };
  const item = "flex min-h-[38px] items-center gap-2.5 px-2.5 text-sm text-text [&>svg]:text-text-subtle";

  return (
    <div className="flex w-full min-w-0 items-center gap-2.5 px-2 py-2.5">
      <span className="relative shrink-0">
        <Avatar className="h-7 w-7">
          {user.avatar_url && <AvatarImage src={user.avatar_url} alt="" />}
          <AvatarFallback className="font-display text-[10.5px]">{initials(user.full_name, user.email)}</AvatarFallback>
        </Avatar>
        <span aria-hidden className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-sidebar" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] leading-[1.2] font-semibold text-sidebar-active-foreground">
          {user.full_name ?? user.email}
        </div>
        {org?.name ? <div className="text-xs text-sidebar-muted">{org.name}</div> : null}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t("Menu do usuário")}
            title={t("Menu do usuário")}
            data-testid="menu-da-conta"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-text hover:bg-surface-elevated"
          >
            <IconeDoMenu nome="more" pequeno />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="min-w-[220px]">
          <DropdownMenuItem asChild className={item}>
            <Link href="/app/settings/profile" onClick={irPara("/app/settings/profile")}>
              <IconeDoMenu nome="user" />
              {t("Meu perfil")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <Link href="/app/settings/notifications" onClick={irPara("/app/settings/notifications")}>
              <IconeDoMenu nome="bell" />
              {t("Notificações")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            className={item}
            onSelect={() => {
              // Abre o MESMO seletor do bloco da empresa no alto do menu.
              window.setTimeout(() => {
                document.querySelector<HTMLButtonElement>('[data-testid="tenant-switcher"]')?.click();
              }, 0);
            }}
          >
            <IconeDoMenu nome="building" />
            {t("Trocar de empresa")}
          </DropdownMenuItem>
          <DropdownMenuItem className={item} onSelect={alternarTema} data-testid="alternar-tema" suppressHydrationWarning>
            <IconeDoMenu nome="moon" />
            {t("Alternar tema")}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className={item} data-testid="seletor-de-idioma" disabled={isPending}>
              <IconeDoMenu nome="globe" />
              {`${t("Idioma")}: ${emVigor.nomeNativo}`}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-[180px]">
              {IDIOMAS_VISIVEIS.map(({ codigo, nomeNativo }) => (
                <DropdownMenuItem
                  key={codigo}
                  onClick={() => escolherIdioma(codigo)}
                  data-testid={`idioma-${codigo}`}
                  aria-current={codigo === idioma}
                >
                  <Check size={16} className={`mr-2 ${codigo === idioma ? "" : "invisible"}`} aria-hidden />
                  {nomeNativo}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {user.is_platform_admin && (
            <DropdownMenuItem asChild className={item}>
              <Link href="/admin" data-testid="porta-modo-administrador" onClick={irPara("/admin")}>
                <IconeDoMenu nome="shield" />
                <span className="flex flex-col items-start">
                  <span>{t("Modo administrador")}</span>
                  <span className="text-xs text-text-subtle">{t("Configurar este servidor")}</span>
                </span>
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild className={item}>
            <Link href="/app/ajuda" onClick={irPara("/app/ajuda")}>
              <IconeDoMenu nome="help" />
              {t("Ajuda")}
            </Link>
          </DropdownMenuItem>
          {user.is_platform_admin && (
            <DropdownMenuItem asChild className={item}>
              <Link href="/admin/dashboard" onClick={irPara("/admin/dashboard")}>
                <IconeDoMenu nome="server" />
                {t("Admin da plataforma")}
              </Link>
            </DropdownMenuItem>
          )}
          {/* INSTALAR O APLICATIVO (ADR-0006, F5): só com ação direta; some depois de instalar. */}
          {convite !== null && (
            <DropdownMenuItem
              className={item}
              data-testid="instalar-aplicativo-no-menu"
              onClick={() => {
                if (convite === "pedido") void pedirInstalacao().catch(() => undefined);
                else router.push("/app/settings/aplicativo");
              }}
            >
              <DownloadSimple size={16} aria-hidden />
              {t("Instalar o aplicativo")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className={item}
            disabled={isPending}
            onClick={() => startTransition(async () => { await signOut(); })}
          >
            <IconeDoMenu nome="logout" />
            {t("Sair")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
