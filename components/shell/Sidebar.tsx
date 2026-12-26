"use client";
import type React from "react";
import Link from "next/link";
import { useT } from "@/hooks/i18n/useT";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowSquareOut, CaretDoubleLeft, CaretDoubleRight } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { toggleSidebar } from "@/app/actions/shell/toggleSidebar";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { ConnectionHealthDot } from "@/components/connections/ConnectionHealthDot";
import { ContadorDeAlertas } from "@/components/shell/ContadorDeAlertas";
import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { ContadorDeComentarios } from "@/components/shell/ContadorDeComentarios";
import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContadorDeTarefas } from "@/components/shell/ContadorDeTarefas";
import { VersionFooter } from "@/components/shell/VersionFooter";
import { LogotipoDoProduto, SimboloDoProduto } from "@/components/branding/MarcaDoProduto";
import { marcaEhADoProduto } from "@/lib/branding";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { useAtalhosDoMenu } from "@/lib/branding/atalhos-contexto";
import { hostDoAtalho } from "@/lib/branding/atalhos-do-menu";
import { casaComOItem, menuLateral } from "@/lib/navigation/menu-lateral";
import { useMostrarItemDosComentarios } from "@/hooks/comentarios/useMostrarItemDosComentarios";
import {
  CLASSE_DO_ITEM_ATIVO,
  classeDoGrupo,
  classeDoItem,
} from "@/lib/navigation/classes-estaveis";
import type { usePrefetchPorIntencao as UsePrefetch } from "@/hooks/navigation/prefetchPorIntencao";
import { usePrefetchPorIntencao } from "@/hooks/navigation/prefetchPorIntencao";
import { useTelaLarga } from "@/lib/ui/tela-larga";
import { PainelDoModuloProvider } from "@/components/modulo/PainelDoModulo";
import { ContaNoRodapeDoMenu, ControlesDoAltoDoMenu } from "@/components/shell/ControlesDoMenu";
import { PerguntarAoVix } from "@/components/shell/PerguntarAoVix";

/**
 * Design "Órbita" (etapa 1b): os grupos começam como no protótipo — abertos só
 * Atendimento, Vendas e CRM e o grupo da tela atual. O que a pessoa abre ou
 * fecha fica lembrado por navegador nesta chave, como `{ [grupo]: aberto }`.
 * A chave antiga (`sidebar-grupos-fechados`, o conjunto dos fechados com tudo
 * aberto por padrão) não é lida: o padrão mudou, e ela o desfaria.
 */
const CHAVE_GRUPOS = "sidebar-grupos-abertos";
const GRUPOS_ABERTOS_POR_PADRAO = new Set(["atendimento", "crm"]);

/**
 * Um item do menu, como o `.nav__item` do protótipo: 38px, ícone de 20px, 14px
 * de texto; o da tela aberta com o fundo e o ícone do destaque.
 */
function ItemDoMenuLateral({
  href,
  label,
  icone,
  ativo,
  collapsed,
  onNavigate,
  intencao,
  children,
}: {
  href: string;
  /** Já traduzido por quem chama (`t(item.label)`). */
  label: string;
  icone: NomeDoIcone;
  ativo: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
  intencao: ReturnType<typeof UsePrefetch>;
  children?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      {...intencao(href)}
      title={collapsed ? label : undefined}
      aria-current={ativo ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        // A classe do DESTINO é contrato estável para o CSS da tela Marca (#4463).
        classeDoItem(href),
        ativo && CLASSE_DO_ITEM_ATIVO,
        "relative flex min-h-[38px] items-center gap-2.5 rounded-sm px-2.5 text-sm font-medium no-underline",
        ativo
          ? "bg-sidebar-active font-semibold text-sidebar-active-foreground [&>[data-icone]]:text-ouro-texto"
          : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      <IconeDoMenu nome={icone} className="size-6" />
      {collapsed ? <span className="sr-only">{label}</span> : <span className="min-w-0 truncate">{label}</span>}
      {children}
    </Link>
  );
}

interface SidebarContentProps {
  collapsed: boolean;
  showCollapseControl?: boolean;
  onNavigate?: () => void;
  /**
   * Monta os controles globais (organização, busca, sino, painel do módulo e a
   * conta) nesta coluna. Só a barra lateral do computador pede; a gaveta do
   * celular não, porque lá eles moram no cabeçalho.
   */
  comControles?: boolean;
  /**
   * O dono da instalação vê recados (`recadosNoCabecalho`, no servidor): no
   * computador o ícone mora no alto desta coluna, ao lado do sino.
   */
  recados?: boolean;
}

/**
 * Navegação principal, agrupada por objetivo.
 *
 * Não decide nada: `sidebarGroups()` (lib/navigation/registry.ts) resolve quais
 * grupos e destinos este papel vê, e este componente desenha. Antes, a lista de
 * itens e sete `usePermission()` viviam aqui — e divergiam do hub de
 * Configurações e das abas de IA, que mantinham suas próprias listas.
 */
export function SidebarContent({
  collapsed,
  showCollapseControl = true,
  onNavigate,
  comControles = false,
  recados = false,
}: SidebarContentProps) {
  // A barra lateral aparece em TODA tela — traduzi-la aqui é o que faz a
  // escolha de idioma virar algo visível no primeiro clique.
  const t = useT();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const { user, activeOrg } = useAuth();
  /**
   * O menu não prefetcha sozinho (#3170): um render RSC por link do menu (19
   * destinos × as duas instâncias, lateral e móvel), e eles disputam o servidor
   * com o render que o clique pediu. O prefetch passa a ser
   * por intenção (ponteiro/foco) — ver `hooks/navigation/prefetchPorIntencao.ts`.
   */
  const intencao = usePrefetchPorIntencao();
  // Comentários entra só com conexão direta com a Meta (ver `useMostrarItemDosComentarios`).
  const mostrarComentarios = useMostrarItemDosComentarios();
  const grupos = menuLateral(
    user.is_platform_admin && !user.support,
    activeOrg?.role ?? null,
    activeOrg?.interface_settings,
    activeOrg?.modulos_ligados ?? [],
    activeOrg?.capacidades_ligadas ?? [],
    activeOrg?.modulos_conectados ?? [],
    mostrarComentarios,
  );
  /** O item marcado é o de endereço mais longo que contém a tela atual (como `navMatch` do protótipo). */
  const hrefAtivo = grupos
    .flatMap((g) => g.items)
    .map((item) => ({ href: item.href, casou: casaComOItem(item, pathname) }))
    .filter((c) => c.casou > 0)
    .sort((a, b) => b.casou - a.casou)[0]?.href;

  /**
   * Grupo aberto ou fechado é preferência POR NAVEGADOR, não por conta. Sem nada
   * salvo, valem os abertos do protótipo (Atendimento e Vendas e CRM) mais o
   * grupo da tela atual — calculado do pathname, então servidor e primeira
   * pintura do cliente concordam. O `localStorage` só entra depois do mount.
   */
  const grupoAtual = grupos.find(({ group, items }) =>
    [...items.map((i) => i.href), ...(group.hub ? [group.hub.href] : [])].some(
      (href) => href === hrefAtivo || pathname === href,
    ),
  )?.group.id;
  const [escolhas, setEscolhas] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const salvo = window.localStorage.getItem(CHAVE_GRUPOS);
      if (salvo) setEscolhas(JSON.parse(salvo) as Record<string, boolean>);
    } catch {
      // Storage bloqueado (aba privada) — fica o padrão.
    }
  }, []);
  function estaAberto(id: string): boolean {
    if (id in escolhas) return escolhas[id] === true;
    return GRUPOS_ABERTOS_POR_PADRAO.has(id) || id === grupoAtual;
  }
  function toggleGrupo(id: string) {
    setEscolhas((prev) => {
      const aberto = id in prev ? prev[id] === true : GRUPOS_ABERTOS_POR_PADRAO.has(id) || id === grupoAtual;
      const next = { ...prev, [id]: !aberto };
      try {
        window.localStorage.setItem(CHAVE_GRUPOS, JSON.stringify(next));
      } catch {
        // Clique continua funcionando nesta sessão; só não sobrevive a um F5.
      }
      return next;
    });
  }
  /**
   * Os controles globais moram aqui só na tela larga (`useTelaLarga`); `null` é
   * "ainda não sei" (servidor e hidratação), e aí a coluna reserva o espaço.
   */
  const telaLarga = useTelaLarga();
  const controles = comControles && telaLarga !== false;
  const controlesReservados = telaLarga === null;

  const brand = useMarcaDaInstalacao();
  /**
   * O CONSUMIDOR do nome por organização.
   *
   * Sem ele, `settings.branding.app_name` seria campo decorativo: medido, o nome
   * da org não aparece em lugar nenhum da casca para o cliente típico de um
   * revendedor — o único leitor é o `TenantSwitcher`, e ele devolve `null` com
   * uma organização só.
   *
   * A marca da INSTALAÇÃO continua embaixo: a organização que não definiu nome
   * vê exatamente o que via antes. O que mudou é POR ONDE ela chega — era
   * `branding()`, que no navegador lê `window.__PUBLIC_ENV__` e no servidor lê
   * `process.env`, e essas duas fontes passaram a divergir quando o layout raiz
   * começou a injetar a marca do BANCO. Divergência entre SSR e cliente aqui não
   * é detalhe: com logo no banco e `APP_LOGO_URL` vazio, o servidor desenhava o
   * `<span>` de baixo e o cliente desenhava o `<img>` — React #418 em toda tela.
   * Hoje a marca vem por PROP do servidor (`useMarcaDaInstalacao`), pela mesma
   * rota de `activeOrg`, e os dois lados leem o mesmo objeto por construção.
   */
  const nome = activeOrg?.marca?.nome ?? brand.name;
  /**
   * O mesmo desenho para o LOGO — e é este par de linhas que fecha o caminho do
   * `logo_url` gravado até a tela.
   *
   * `||` e não `??`: vazio é AUSÊNCIA de logo, não "logo em branco". É a regra
   * que `resolveBranding` e `primeiroDefinido` já aplicam nas camadas de baixo, e
   * com `??` um `""` vindo de cima apagaria o logo do revendedor em vez de
   * descer para ele — que é o contrário do que a precedência por campo promete.
   */
  const logo = activeOrg?.marca?.logoUrl || brand.logoUrl;
  const logoEscuro =
    activeOrg?.marca?.logoDarkUrl !== undefined
      ? activeOrg.marca.logoDarkUrl
      : activeOrg?.marca?.logoUrl
        ? null
        : brand.logoDarkUrl;
  // Só quando NINGUÉM — nem a instalação, nem a organização — pôs marca própria:
  // é a condição de `lib/branding.ts`, avaliada sobre o que a barra vai mostrar.
  const marcaDoProduto = marcaEhADoProduto({ name: nome, logoUrl: logo ?? null });
  /**
   * O símbolo do trilho recolhido (64px), onde o logotipo inteiro não cabe.
   *
   * É o ícone da aba que a INSTALAÇÃO subiu (`platform_branding.favicon_path`,
   * migration 0443) — o mesmo arquivo que o `<head>` já usa, entregue por prop
   * do servidor junto do resto da marca. Por isso só vale quando a barra está
   * mostrando a marca da instalação: uma organização com nome ou logo próprios
   * (cliente de revendedor) veria o símbolo do revendedor ao lado do nome dela,
   * e recolher o menu trocaria a marca — nesse caso, a inicial, como antes.
   */
  const marcaDaOrganizacao = Boolean(activeOrg?.marca?.nome || activeOrg?.marca?.logoUrl);
  const simbolo = marcaDaOrganizacao ? null : brand.simboloUrl || null;

  return (
    <>
      <div
        data-casca="linha-da-logo"
        className={cn(
          // Protótipo `.nav__brand`: 4px 8px 14px, logo de 22px de altura.
          "flex shrink-0 items-center px-2 pt-1 pb-3.5",
          collapsed ? "justify-center px-0" : "justify-start",
        )}
      >
        {(logo || logoEscuro) && !collapsed ? (
          // Sem arte própria para o escuro, preserva a proteção de contraste.
          // As classes são `dark:` porque, no design "Folha", a barra segue o
          // tema (`--color-sidebar` é claro no claro e escuro no escuro): o chip
          // e a arte escura só entram no tema escuro. Enquanto a barra era navy
          // nos dois temas eles valiam sempre, e ficaram assim depois que ela
          // clareou — a arte feita para fundo escuro aparecia sobre a barra clara.
          // Medido por tests/e2e/logo-moldura-no-tema-escuro.spec.ts, casos 2 e 7.
          <div
            // `data-logo-selo`: sem logo do tema escuro, o selo branco do modo
            // escuro também vale no menu escuro de um template (`aparencia.css`).
            data-logo-selo={logoEscuro ? undefined : ""}
            className={cn(
              // `min-w-0`: item de flex não encolhe abaixo do `min-width: auto`,
              // que é o valor padrão — sem isso, uma arte própria larga empurra o
              // botão de recolher para fora da barra em vez de encolher.
              "min-w-0 rounded-md",
              !logoEscuro && "dark:bg-white dark:px-2 dark:py-1 dark:shadow-sm",
            )}
          >
            {/* <img> em vez de next/image de propósito: a URL vem de quem hospeda
              (banco ou .env), e next/image exige allowlist de domínios fechada em
              build — a imagem pré-buildada rejeitaria o domínio do self-hoster.
              Altura fixa e largura livre porque a arte enviada tem proporção
              desconhecida; forçar as duas distorceria o logo de quem configurou. */}
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt={nome}
                data-logo={logoEscuro ? "claro" : undefined}
                className={cn(
                  // `max-w-[min(10rem,100%)]` e não `max-w-[10rem]` sozinho, como o
                  // review mediu (#2723): a linha da logo tem ~207px úteis na barra
                  // aberta e o botão de recolher disputa o mesmo espaço. Uma arte
                  // própria larga (160px) vazava 7px do fundo claro e ficava a 1px
                  // do botão. O teto de 10rem continua valendo, mas agora a imagem
                  // encolhe antes de estourar.
                  //
                  // `max-w-[10rem]` + `max-w-full` não valem os dois: disputam a
                  // MESMA propriedade no CSS e só um sobrevive — a pegadinha que o
                  // review apontou, e por isso o teto é um único `min()`.
                  "h-7 w-auto max-w-[min(10rem,100%)] object-contain",
                  logoEscuro && "dark:hidden",
                )}
              />
            ) : (
              // `truncate` + `title`: o nome longo (uma clínica com nome grande,
              // medido no review) virava 3 linhas dentro de uma linha de 56px e
              // estourava a barra. Uma linha com reticências, e o nome completo
              // continua no tooltip. `block` porque este wrapper não é flex: inline,
              // o `truncate` não corta e o nome passa por cima do botão.
              <span className="block min-w-0 truncate text-text dark:hidden" title={nome}>
                {nome}
              </span>
            )}
            {logoEscuro ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoEscuro}
                alt={nome}
                data-logo="escuro"
                className="hidden h-7 w-auto max-w-[min(10rem,100%)] object-contain dark:block"
              />
            ) : null}
          </div>
        ) : marcaDoProduto ? (
          // O desenho do produto, inline (ver `components/branding/MarcaDoProduto.tsx`):
          // logotipo com a barra aberta, só o símbolo com ela recolhida.
          collapsed ? (
            <SimboloDoProduto nome={nome} className="h-8 w-8" />
          ) : (
            <LogotipoDoProduto nome={nome} className="h-[22px] w-auto max-w-[185px]" />
          )
        ) : (
          <span
            className={cn(
              "min-w-0 truncate font-semibold tracking-tight text-text",
              collapsed && "sr-only",
            )}
            title={nome}
          >
            {nome}
          </span>
        )}
        {collapsed && !marcaDoProduto && simbolo ? (
          // `alt=""` + `aria-hidden`: o nome já está no `<span className="sr-only">`
          // acima; repetir no `alt` faria o leitor de tela dizer a marca duas vezes.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={simbolo}
            alt=""
            aria-hidden
            data-simbolo-da-marca=""
            className="h-8 w-8 max-w-none shrink-0 object-contain"
          />
        ) : collapsed && !marcaDoProduto ? (
          <span aria-hidden className="text-lg font-bold text-cta">
            {/* Spread e não `[0]`: nome começando com emoji ou acento composto
                quebraria no meio do code point. Mesma regra de `resolveBranding`
                — a inicial precisa acompanhar o nome que a barra mostra, senão
                recolher o menu troca a marca. */}
            {[...nome][0]?.toUpperCase() ?? brand.initial}
          </span>
        ) : null}
        {/* Issue #2722 — o controle de recolher mora no ALTO, como no
            mercado: na linha da logo, à direita, quando a barra está aberta. */}
        {showCollapseControl && !collapsed && !controles && (
          // `shrink-0`: sem isso o botão é o primeiro a ser espremido quando a
          // marca é larga — e ele é o controle, não sobra.
          <div className="ml-auto shrink-0 pl-2">
            <BotaoDeRecolher
              collapsed={false}
              isPending={isPending}
              soIcone
              onClick={() => startTransition(() => toggleSidebar(collapsed))}
            />
          </div>
        )}
      </div>
      {/* Issue #2722 — no trilho recolhido (64px) não cabe controle ao lado
          do símbolo: ele vira uma faixa imediatamente abaixo da marca. */}
      {showCollapseControl && collapsed && (
        <div className="px-2 py-1">
          <BotaoDeRecolher
            collapsed
            isPending={isPending}
            onClick={() => startTransition(() => toggleSidebar(collapsed))}
          />
        </div>
      )}
      {controles && (
        <ControlesDoAltoDoMenu
          collapsed={collapsed}
          reservado={controlesReservados}
          recados={recados}
          botaoDeRecolher={
            showCollapseControl && !collapsed ? (
              <BotaoDeRecolher
                collapsed={false}
                isPending={isPending}
                soIcone
                naLinhaDaBusca
                onClick={() => startTransition(() => toggleSidebar(collapsed))}
              />
            ) : null
          }
        />
      )}
      {/*
        RODADA DE FIDELIDADE (21/12/2026): o menu é o do protótipo aprovado —
        grupos, nomes, ordem e ícones de `lib/navigation/menu-lateral.ts`. A
        área dos grupos rola (como no protótipo, `.nav__scroll`); o pé fixo tem
        "Perguntar ao Vix", o aviso de versão nova e o cartão da conta.
      */}
      <nav
        className="-mx-1.5 min-h-0 flex-1 overflow-y-auto px-1.5 [scrollbar-width:thin]"
        aria-label={t("Navegação principal")}
      >
        {grupos.map(({ group, items }) => {
          const tituloId = `nav-grupo-${group.id}`;
          // Recolhido o sidebar inteiro (trilho), o grupo sempre mostra
          // seus itens — não há onde desenhar cabeçalho nem seta para fechá-lo.
          const aberto = collapsed || estaAberto(group.id);
          return (
            // `nav-grupo` (comum a todo grupo) e `nav-grupo-<id>` são contrato
            // público do CSS personalizado de /admin/marca (#4463).
            <div key={group.id} className={cn("mt-0.5 first:mt-0 nav-grupo", classeDoGrupo(group.id))}>
              {collapsed ? (
                <div aria-hidden className="mx-2 my-1.5 border-t border-sidebar-border first:hidden" />
              ) : (
                <h2 id={tituloId}>
                  <button
                    type="button"
                    onClick={() => toggleGrupo(group.id)}
                    aria-expanded={aberto}
                    aria-controls={`${tituloId}-itens`}
                    className="flex w-full cursor-pointer items-center gap-1.5 rounded-sm px-2.5 pt-3 pb-1.5 font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-sidebar-muted uppercase hover:text-text"
                  >
                    {t(group.label)}
                    <IconeDoMenu
                      nome="down"
                      className={cn("ml-auto size-3.5 transition-transform motion-reduce:transition-none", !aberto && "-rotate-90")}
                    />
                  </button>
                </h2>
              )}
              <ul
                id={`${tituloId}-itens`}
                hidden={!aberto}
                aria-labelledby={collapsed ? undefined : tituloId}
                aria-label={collapsed ? t(group.label) : undefined}
                className="grid gap-px"
              >
                {items.map((item) =>
                  item.ferramenta === "link" ? (
                    // Ferramenta externa em modo link (upstream #6197): outro
                    // sistema, então `<a>` em nova aba, sem prefetch; o nome é
                    // DADO da empresa e não passa por `t()`.
                    <li key={`${item.href}-${item.label}`}>
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-ferramenta-externa-link=""
                        title={collapsed ? item.label : hostDoAtalho(item.href)}
                        aria-label={`${item.label} ${t("(abre em nova aba)")}`}
                        onClick={onNavigate}
                        className={cn(
                          classeDoItem(item.href),
                          "relative flex min-h-[38px] items-center gap-2.5 rounded-sm px-2.5 text-sm font-medium no-underline",
                          "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
                          collapsed && "justify-center px-0",
                        )}
                      >
                        <IconeDoMenu nome={item.icone} className="size-6" />
                        {collapsed ? (
                          <span className="sr-only">{item.label}</span>
                        ) : (
                          <span className="min-w-0 truncate">{item.label}</span>
                        )}
                      </a>
                    </li>
                  ) : (
                  <li key={item.href}>
                    <ItemDoMenuLateral
                      href={item.href}
                      label={item.ferramenta ? item.label : t(item.label)}
                      icone={item.icone}
                      ativo={hrefAtivo === item.href}
                      collapsed={collapsed}
                      onNavigate={onNavigate}
                      intencao={intencao}
                    >
                      {item.saude && (
                        <ConnectionHealthDot className={cn(collapsed ? "absolute top-1.5 right-1.5" : "ml-auto")} />
                      )}
                      {item.contador === "fila" && <ContadorDaFila compacto={collapsed} />}
                      {item.contador === "alertas" && <ContadorDeAlertas compacto={collapsed} />}
                      {item.contador === "comentarios" && <ContadorDeComentarios compacto={collapsed} />}
                      {item.contador === "tarefas" && <ContadorDeTarefas compacto={collapsed} />}
                    </ItemDoMenuLateral>
                  </li>
                  ),
                )}
                {group.hub && (
                  <li>
                    <ItemDoMenuLateral
                      href={group.hub.href}
                      label={t(group.hub.label)}
                      icone="right"
                      ativo={pathname === group.hub.href}
                      collapsed={collapsed}
                      onNavigate={onNavigate}
                      intencao={intencao}
                    />
                  </li>
                )}
              </ul>
            </div>
          );
        })}
        <AtalhosExternos collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
      {/* Organização virou grupo do menu (protótipo); o pé fixo não é grupo. */}
      <div className="shrink-0 pt-2">
        {/* Protótipo "Órbita": o atalho do Vix abre o pé do menu. */}
        <PerguntarAoVix collapsed={collapsed} aoAbrir={onNavigate} />
        <VersionFooter collapsed={collapsed} onNavigate={onNavigate} />
        {controles && (
          <ContaNoRodapeDoMenu collapsed={collapsed} reservado={controlesReservados} />
        )}
      </div>
    </>
  );
}

/**
 * ATALHOS EXTERNOS NO MENU (`/admin/marca`): até 3 links da INSTALAÇÃO, vistos
 * por todo membro de toda organização.
 *
 * ── Onde, e por quê ──────────────────────────────────────────────────────────
 *
 * No FIM desta `<nav>`, que rola — nunca no rodapé fixo: o rodapé (Configurações,
 * Ajuda) é medido para o menu caber em 1280×900 (`tests/e2e/navegacao.spec.ts`),
 * e três linhas a mais ali o empurrariam para fora da dobra. Aqui, quem tem
 * atalhos rola até eles; quem não tem não ganha um pixel.
 *
 * ── Por que `<a>`, e não o Link do Next ──────────────────────────────────────
 *
 * O destino é outro sistema: nada de prefetch (a cerca
 * `menu-prefetch-so-por-intencao` continua valendo para os destinos internos),
 * nova aba com `rel="noopener noreferrer"` (sem tabnabbing e sem Referer), e o
 * HOST no `title` — quem passa o mouse vê para onde vai. Não entra no
 * `NAV_CATALOG`, no ⌘K nem nos hubs: não é tela do produto.
 *
 * Recolhido, cada atalho vira a INICIAL do nome num círculo (`Array.from`, para
 * não partir um emoji): três ícones iguais seriam indistinguíveis. Nunca o
 * favicon do destino — seria uma requisição externa a cada render.
 *
 * O NOME é dado, não texto da interface: não passa por `t()`.
 */
function AtalhosExternos({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const t = useT();
  const atalhos = useAtalhosDoMenu();
  if (atalhos.length === 0) return null;
  const tituloId = "nav-grupo-atalhos-externos";
  return (
    <div className="space-y-1 nav-grupo nav-grupo-atalhos-externos">
      {collapsed ? (
        <div aria-hidden className="mx-2 border-t" />
      ) : (
        <h2 id={tituloId} className="px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.08em] text-sidebar-muted uppercase">
          {t("Atalhos")}
        </h2>
      )}
      <ul
        aria-labelledby={collapsed ? undefined : tituloId}
        aria-label={collapsed ? t("Atalhos") : undefined}
        className="space-y-1"
      >
        {atalhos.map((atalho) => {
          const host = hostDoAtalho(atalho.url);
          const rotulo = `${atalho.nome} ${t("(abre em nova aba)")}`;
          return (
            <li key={atalho.nome}>
              <a
                href={atalho.url}
                target="_blank"
                rel="noopener noreferrer"
                data-atalho-externo=""
                title={collapsed ? `${atalho.nome} — ${host}` : host}
                aria-label={rotulo}
                onClick={onNavigate}
                className={cn(
                  "relative flex items-center gap-3 rounded-sm px-3 py-1 text-[13px] text-sidebar-foreground transition-colors hover:bg-sidebar-hover hover:text-sidebar-active-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  collapsed && "justify-center px-2",
                )}
              >
                {collapsed ? (
                  <span
                    aria-hidden
                    className="flex size-[18px] items-center justify-center rounded-full border text-[10px] font-semibold uppercase"
                  >
                    {Array.from(atalho.nome)[0]}
                  </span>
                ) : (
                  <>
                    {/* Na coluna dos ícones dos outros itens: o nome alinha com o deles. */}
                    <ArrowSquareOut size={18} className="shrink-0" aria-hidden />
                    <span className="truncate">{atalho.nome}</span>
                  </>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Issue #2722 — o MESMO controle de antes (classes, `toggleSidebar` via
 * `startTransition`, `isPending`, `aria-label` Recolher/Expandir), só que no
 * ALTO: na linha da logo quando aberta (padrão de mercado), e numa faixa sob
 * o símbolo quando recolhida — os 64px do trilho não comportam botão ao lado
 * da marca sem espremer.
 */
function BotaoDeRecolher({
  collapsed,
  isPending,
  onClick,
  soIcone = false,
  naLinhaDaBusca = false,
}: {
  collapsed: boolean;
  isPending: boolean;
  onClick: () => void;
  /**
   * Barra aberta, sem o rótulo. O review mediu (#2723) que o rótulo custa
   * ~54px de uma linha com ~207px úteis, e uma logo-palavra de 5:1 (140px)
   * já estourava por causa disso. Só o ícone devolve ~161px para a marca.
   *
   * Acessibilidade não muda: o `aria-label` é o mesmo ("Recolher sidebar"),
   * e o `title` cobre o hover para quem só enxerga o desenho.
   */
  soIcone?: boolean;
  /** Protótipo: `.btn--ghost.btn--icon.btn--sm` (32px) no fim da linha da busca. */
  naLinhaDaBusca?: boolean;
}) {
  const t = useT();
  // Um rótulo só para `aria-label` e `title`: os dois nomeiam a MESMA ação.
  const rotulo = collapsed ? t("Expandir sidebar") : t("Recolher sidebar");
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isPending}
      className={cn(
        naLinhaDaBusca
          ? "inline-flex h-8 w-[22px] shrink-0 items-center justify-center rounded-sm text-text hover:bg-surface-elevated"
          : "flex w-full items-center gap-2 rounded-sm px-3 py-2 text-xs text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
        !naLinhaDaBusca && (collapsed || soIcone) && "justify-center px-2",
      )}
      aria-label={rotulo}
      title={collapsed || soIcone ? rotulo : undefined}
    >
      {naLinhaDaBusca ? (
        <IconeDoMenu nome="left" pequeno />
      ) : collapsed ? (
        <CaretDoubleRight size={14} aria-hidden />
      ) : (
        <CaretDoubleLeft size={14} aria-hidden />
      )}
      {!collapsed && !soIcone && <span>{t("Recolher")}</span>}
    </button>
  );
}

export function Sidebar({ collapsed, recados = false }: { collapsed: boolean; recados?: boolean }) {
  return (
    // O painel do módulo acompanha o botão que o abre, que no computador mora
    // nesta coluna (etapa 1b). O painel é `fixed`, e fica FORA do `<aside>`
    // de propósito: um template de vidro (`backdrop-filter`) no menu faria do
    // aside o bloco de contenção e prenderia o painel dentro dele.
    <PainelDoModuloProvider>
    <aside
      // Ganchos da tela Aparência (`app/app/aparencia.css`): sem template
      // escolhido nenhuma regra os usa, e o menu é exatamente o de antes.
      data-casca="menu"
      data-casca-lugar="lateral"
      className={cn(
        // ⚠️ `sticky`, e NUNCA `fixed`.
        //
        // Com `fixed` a barra sai do fluxo: ela não ocupa lugar nenhum na linha,
        // e quem afastava o conteúdo era um `md:ml-16`/`md:ml-60` do lado de lá.
        // Duas medidas para a mesma coisa, em componentes diferentes — e no dia
        // em que discordassem (largura de 60 com margem de 16), a barra passava
        // POR CIMA da lista de conversas, escondendo o começo de cada linha.
        //
        // Foi assim que apareceu numa instalação real: a barra expandida, com as
        // etiquetas legíveis, e a lista atrás dela cortada. Um F5 "consertava",
        // que é a assinatura de servidor e navegador terem pintado estados
        // diferentes — e `AppShell` e `Sidebar` são ambos `"use client"`.
        //
        // `sticky top-0 h-dvh` dá o mesmo efeito visual (a barra não rola com
        // a página) e ela VOLTA a ocupar lugar: sobra para o conteúdo exatamente
        // o que ela não usou, e não há segunda medida para discordar.
        //
        // `h-dvh` e não `h-screen`: `100vh` é a janela com a barra de endereço
        // RECOLHIDA, e o navegador nunca corrige esse valor. No tablet entre 768
        // e 1023px — onde esta barra JÁ aparece, porque a casca a mostra a partir
        // de `md` — a barra media mais que a janela e o fim dela ficava fora do
        // alcance. `dvh` acompanha a barra do navegador aparecendo e sumindo.
        // Princípio 2 de `docs/design-system/screen-flow/07-responsive-strategy.md`.
        //
        // O topo e a altura descontam `--faixas-de-cima` (`FaixasDeCima`): as
        // faixas grudam em `top-0` com z-50, e uma barra em `top-0` passaria
        // por baixo delas ao rolar — e com `h-dvh` cheio o documento mediria a
        // tela mais a faixa.
        //
        // `shrink-0` porque item de flex encolhe por padrão, e uma barra de 60
        // espremida para caber é o mesmo defeito por outro caminho.
        //
        // `duration-base` em vez do `duration-200` literal: 200ms é o mesmo
        // número, mas vindo de `--duration-base`. A Lei de movimento fecha a
        // tabela de durações, e número solto é o que a faz apodrecer.
        "sticky top-[var(--faixas-de-cima,0px)] z-30 flex h-[calc(100dvh-var(--faixas-de-cima,0px))] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sm text-sidebar-foreground transition-[width] duration-base",
        // Protótipo: `--nav-w: 236px`; recolhido, 72px (`.nav-collapsed`).
        collapsed ? "w-[72px]" : "w-[236px]",
      )}
    >
      {/*
        O painel que DESENHA o menu num template de menu flutuante: o recuo vira
        padding do `<aside>`, e é este painel que ganha fundo, raio e vidro — a
        altura do `<aside>` (e do menu inteiro, medido por `navegacao.spec.ts`)
        não muda. Sem template, é uma coluna flex que só repassa os filhos.
      */}
      <div data-casca="menu-painel" className="flex h-full min-h-0 flex-col gap-1 px-3 py-4">
        <SidebarContent collapsed={collapsed} comControles recados={recados} />
      </div>
    </aside>
    </PainelDoModuloProvider>
  );
}
