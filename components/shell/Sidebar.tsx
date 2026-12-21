"use client";
import Link from "next/link";
import { useT } from "@/hooks/i18n/useT";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  ArrowRight,
  ArrowSquareOut,
  BookOpen,
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretDown,
  Gear,
  Question,
} from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { toggleSidebar } from "@/app/actions/shell/toggleSidebar";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { ConnectionHealthDot } from "@/components/connections/ConnectionHealthDot";
import { ContadorDeCasos } from "@/components/shell/ContadorDeCasos";
import { ContadorDeComentarios } from "@/components/shell/ContadorDeComentarios";
import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContadorDeTarefas } from "@/components/shell/ContadorDeTarefas";
import { VersionFooter } from "@/components/shell/VersionFooter";
import { LogotipoDoProduto, SimboloDoProduto } from "@/components/branding/MarcaDoProduto";
import { marcaEhADoProduto } from "@/lib/branding";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { useAtalhosDoMenu } from "@/lib/branding/atalhos-contexto";
import { hostDoAtalho } from "@/lib/branding/atalhos-do-menu";
import { GRUPO_NO_RODAPE, comItemDosComentarios, sidebarGroups } from "@/lib/navigation/registry";
import { useMostrarItemDosComentarios } from "@/hooks/comentarios/useMostrarItemDosComentarios";
import {
  CLASSE_DO_ITEM_ATIVO,
  classeDoGrupo,
  classeDoItem,
} from "@/lib/navigation/classes-estaveis";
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
  const todos = sidebarGroups(
    user.is_platform_admin && !user.support,
    activeOrg?.role ?? null,
    activeOrg?.interface_settings,
    activeOrg?.modulos_ligados ?? [],
    activeOrg?.capacidades_ligadas ?? [],
    activeOrg?.modulos_conectados ?? [],
  );
  // Configurações sai da área que rola e vai para o rodapé fixo: medido em
  // 1280x768, ele caía fora da dobra mesmo em telas de 1080px.
  // Comentários entra só com conexão direta com a Meta (ver `comItemDosComentarios`).
  const mostrarComentarios = useMostrarItemDosComentarios();
  const grupos = comItemDosComentarios(
    todos.filter((g) => g.group.id !== GRUPO_NO_RODAPE),
    mostrarComentarios,
  );
  const grupoDoRodape = todos.find((g) => g.group.id === GRUPO_NO_RODAPE);
  const rodape = grupoDoRodape?.group.hub;
  /**
   * "Ajuda" é o ÚLTIMO item do rodapé fixo (issue #3567), e chega por `href` em
   * vez de uma segunda lista escrita aqui: a entrada vive no `NAV_CATALOG` com
   * `sidebar: true`, então atravessa o mesmo filtro de papel, de módulo e de
   * área personalizada que todo o resto do menu. Um `Link` de Ajuda escrito à
   * mão aqui faria o link sobreviver a uma empresa que tirou a tela das áreas
   * dela — e a pessoa cairia num 403 saindo do socorro.
   *
   * O comentário NÃO pode citar a tag com os sinais: a cerca
   * `menu-prefetch-so-por-intencao` lê o TEXTO do arquivo, comentário incluído,
   * e uma tag de exemplo aqui é indistinguível de um link de verdade para ela.
   */
  const ajuda = grupoDoRodape?.items.find((d) => d.href === "/app/ajuda");
  /** ArvisX: o "Guia de uso" (treinamento do cliente) chega pelo mesmo caminho. */
  const guia = grupoDoRodape?.items.find((d) => d.href === "/app/ajuda/treinamento");

  /**
   * Grupo aberto ou fechado é preferência POR NAVEGADOR, não por conta. Sem nada
   * salvo, valem os abertos do protótipo (Atendimento e Vendas e CRM) mais o
   * grupo da tela atual — calculado do pathname, então servidor e primeira
   * pintura do cliente concordam. O `localStorage` só entra depois do mount.
   */
  const grupoAtual = grupos.find(({ group, items }) =>
    [...items.map((i) => i.href), ...(group.hub ? [group.hub.href] : [])].some(
      (href) => pathname === href || pathname.startsWith(href + "/"),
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
        className={cn(
          "flex h-16 items-center px-4 pt-2",
          collapsed ? "justify-center" : "justify-start",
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
            <LogotipoDoProduto nome={nome} className="h-auto w-full max-w-[170px]" />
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
        {showCollapseControl && !collapsed && (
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
        <ControlesDoAltoDoMenu collapsed={collapsed} reservado={controlesReservados} />
      )}
      {/*
        A DENSIDADE É MEDIDA, NÃO ESTÉTICA.

        O e2e `navegacao.spec.ts` exige que o menu inteiro caiba em 1280×900 sem
        rolar — porque um grupo abaixo da dobra é indistinguível de um grupo que
        não existe. Com 18 links a margem era de ~4px: a tela nova de Produtos
        estourou a dobra por uma linha, e reprovou no CI.

        `py-1.5` → `py-1` (linha de 32px para 28px) e o intervalo entre grupos de
        12px para 8px devolvem ~90px — folga para o próximo item, em vez de
        deixar a próxima tela nova repetir esta corrida.

        ⚠️ Isto é remendo de densidade, não conserto estrutural. O menu vai
        estourar de novo: a saída existente é o HUB (o grupo IA já a usa — nove
        das treze telas dele moram atrás do "Ver tudo em IA"), e o CRM ainda não
        tem um. Quando o quinto destino de CRM aparecer, é hub que se cria, não
        mais 4px que se raspa.

        ✅ O QUINTO APARECEU, e a promessa foi paga. Tarefas (PR #546) levou o
        CRM a cinco telas e a dobra estourou em 13px — medido em 1280×900,
        `scrollHeight` 776 contra 763 de altura. O conserto foi `/app/crm`, o
        hub do grupo: Produtos e Etapas do funil saíram do menu para dentro
        dele, e nenhum valor deste arquivo mudou por causa disso.

        Fica valendo o mesmo, agora para o próximo grupo: com hub em CRM, IA e
        Organização, tela nova de qualquer um dos três não pressiona mais o
        menu. Quem pressionar é um grupo SEM hub — Atendimento (4), Canais (3)
        ou Análise (3). Quando um deles passar de quatro, a resposta é a mesma:
        cria-se o hub, não se raspa densidade.

        ✅ ANÁLISE FOI A SEGUINTE, e a regra valeu igual. Atividades (PR #583)
        levou o grupo a cinco telas e a dobra estourou de novo — medido em
        1280×900, logado como admin: `scrollHeight` 776 contra 763 de altura
        visível, 13px de excesso, com o link "Audit Log" 13px abaixo da caixa de
        conteúdo da nav. O conserto foi `/app/analise`, o hub do grupo: Evolução
        da IA e Audit Log saíram do menu para dentro dele, e NENHUM valor deste
        arquivo mudou por causa disso. Sobrou 19px de folga — a mesma que havia
        antes de Atividades chegar.

        Ficam sem hub Atendimento e Canais (4 e 2 destinos quando isto foi
        medido) — em qualquer um deles, o quinto destino é que cria o hub, nunca
        mais densidade raspada. A conta é fechada e vale conferir antes de abrir
        o PR: cada linha custa 32px (28px de altura + 4px de `space-y-1`), e
        trocar N destinos do menu por um único link de hub devolve (N-1)×32px.
        ✅ O RODAPÉ TAMBÉM PESA — e ele não tem hub. O link da Ajuda (#3567) entrou
        na coluna fixa embaixo: uma linha de 32px (28px de item + `mb-1`) que sai
        direto da altura desta nav. Medido em 1280×900, o conteúdo daqui NÃO mudou
        — 744px —, mas a caixa visível caiu de 763 para 731 e o `navegacao.spec.ts`
        reprovou por 13px. Os 16px devolvidos vieram da MOLDURA, não de item:
        4px no topo/rodapé desta nav (`p-2` → `px-2 py-1`), 4px no rodapé fixo e
        2px entre os dois links fixos (`mb-1` → `mb-0.5`). Os `py-1`/`text-sm` de
        cada destino continuam os mesmos: a regra do hub vale para destino novo,
        e nenhum destino novo apareceu aqui.
      */}
      <nav
        className="flex-1 space-y-2 overflow-y-auto px-2 py-1"
        aria-label={t("Navegação principal")}
      >
        {grupos.map(({ group, items }) => {
          const tituloId = `nav-grupo-${group.id}`;
          // Recolhido o sidebar inteiro (rail de 64px), o grupo sempre mostra
          // seus itens — não há onde desenhar cabeçalho nem seta para fechá-lo.
          const aberto = collapsed || estaAberto(group.id);
          return (
            // `nav-grupo` (comum a todo grupo) e `nav-grupo-<id>` são contrato
            // público: é por elas que o CSS personalizado de /admin/marca, que só
            // aceita seletor de classe, dá cor ao menu inteiro ou a uma seção dele
            // (#4463). Renomear quebra a folha de quem já instalou; documentado em
            // docs/white-label.md.
            <div key={group.id} className={cn("space-y-1 nav-grupo", classeDoGrupo(group.id))}>
              {/* Colapsado, o sidebar tem 64px: seis rótulos ali seriam ilegíveis.
                  Vira um filete separador, que preserva o agrupamento sem texto. */}
              {collapsed ? (
                <div aria-hidden className="mx-2 border-t first:hidden" />
              ) : (
                <h2 id={tituloId}>
                  <button
                    type="button"
                    onClick={() => toggleGrupo(group.id)}
                    aria-expanded={aberto}
                    aria-controls={`${tituloId}-itens`}
                    className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-sidebar-muted uppercase transition-colors hover:text-sidebar-active-foreground"
                  >
                    {t(group.label)}
                    <CaretDown
                      size={12}
                      weight="bold"
                      className={cn(
                        "shrink-0 text-sidebar-muted transition-transform",
                        !aberto && "-rotate-90",
                      )}
                      aria-hidden
                    />
                  </button>
                </h2>
              )}
              {/* Fechado, o grupo continua na árvore com `hidden` (como no
                  protótipo): some da tela e da árvore acessível, e volta sem
                  remontar os contadores. */}
              {(
                <ul
                  id={`${tituloId}-itens`}
                  hidden={!aberto}
                  aria-labelledby={collapsed ? undefined : tituloId}
                  aria-label={collapsed ? t(group.label) : undefined}
                  className="space-y-1"
                >
                  {items.map((item) => {
                    const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          {...intencao(item.href)}
                          title={collapsed ? t(item.label) : undefined}
                          aria-current={isActive ? "page" : undefined}
                          onClick={onNavigate}
                          className={cn(
                            // A classe do DESTINO é contrato estável para o CSS da
                            // tela Marca (#4463): `nav-item-inbox`, `nav-item-kanban`…
                            classeDoItem(item.href),
                            // O item da tela aberta é o único com fundo na cor de
                            // destaque; a classe estável é o que deixa o dono
                            // pintá-lo — ou tirá-lo da regra do grupo — sem
                            // atributo e sem `:not()` (#4463).
                            isActive && CLASSE_DO_ITEM_ATIVO,
                            "relative flex h-[34px] items-center gap-2.5 rounded-sm px-3 text-[13px] font-medium transition-colors",
                            isActive
                              ? "bg-sidebar-active font-semibold text-sidebar-active-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-sm before:bg-ouro [&>svg]:text-ouro-texto"
                              : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
                            collapsed && "justify-center px-2",
                          )}
                        >
                          <Icon size={18} weight={isActive ? "regular" : "light"} aria-hidden />
                          {!collapsed && <span className="truncate">{t(item.label)}</span>}
                          {item.healthDot && (
                            <ConnectionHealthDot
                              className={cn(collapsed ? "absolute top-1.5 right-1.5" : "ml-auto")}
                            />
                          )}
                          {item.contador === "casos" && <ContadorDeCasos compacto={collapsed} />}
                          {item.contador === "fila" && <ContadorDaFila compacto={collapsed} />}
                          {item.contador === "comentarios" && <ContadorDeComentarios compacto={collapsed} />}
                          {item.contador === "tarefas" && (
                            <ContadorDeTarefas compacto={collapsed} />
                          )}
                        </Link>
                      </li>
                    );
                  })}
                  {group.hub && (
                    <li>
                      <Link
                        href={group.hub.href}
                        {...intencao(group.hub.href)}
                        title={collapsed ? t(group.hub.label) : undefined}
                        aria-current={pathname === group.hub.href ? "page" : undefined}
                        onClick={onNavigate}
                        className={cn(
                          // O hub é destino como qualquer outro: leva a classe do
                          // próprio href (`nav-item-crm`, `nav-item-ai`…). Sem ela,
                          // "Ver tudo em …" — a única porta de três grupos — ficava
                          // fora do contrato que a doc promete (#4463).
                          classeDoItem(group.hub.href),
                          pathname === group.hub.href && CLASSE_DO_ITEM_ATIVO,
                          "relative flex h-[34px] items-center gap-2.5 rounded-sm px-3 text-xs font-medium transition-colors",
                          pathname === group.hub.href
                            ? "bg-sidebar-active font-semibold text-sidebar-active-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-sm before:bg-ouro [&>svg]:text-ouro-texto"
                            : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
                          collapsed && "justify-center px-2",
                        )}
                      >
                        <ArrowRight size={18} aria-hidden />
                        {!collapsed && <span className="truncate">{t(group.hub.label)}</span>}
                      </Link>
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
        <AtalhosExternos collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
      <div className={cn("p-2 nav-grupo", classeDoGrupo(GRUPO_NO_RODAPE))}>
        {/* Protótipo "Órbita": o atalho do Vix abre o pé do menu. */}
        <PerguntarAoVix collapsed={collapsed} aoAbrir={onNavigate} />
        {rodape && (
          <Link
            href={rodape.href}
            {...intencao(rodape.href)}
            title={collapsed ? t(rodape.label) : undefined}
            aria-current={pathname.startsWith(rodape.href) ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "relative mb-0.5 flex h-[34px] items-center gap-2.5 rounded-sm px-3 text-[13px] font-medium transition-colors",
              classeDoItem(rodape.href),
              pathname.startsWith(rodape.href) && CLASSE_DO_ITEM_ATIVO,
              pathname.startsWith(rodape.href)
                ? "bg-sidebar-active font-semibold text-sidebar-active-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-sm before:bg-ouro [&>svg]:text-ouro-texto"
                : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
              collapsed && "justify-center px-2",
            )}
          >
            <Gear size={18} aria-hidden />
            {!collapsed && <span className="truncate">{t(rodape.label)}</span>}
          </Link>
        )}
        {guia && (
          // ArvisX: mesmas classes do link de Configurações acima.
          <Link
            href={guia.href}
            {...intencao(guia.href)}
            title={collapsed ? t(guia.label) : undefined}
            aria-current={pathname.startsWith(guia.href) ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "relative mb-0.5 flex h-[34px] items-center gap-2.5 rounded-sm px-3 text-[13px] font-medium transition-colors",
              classeDoItem(guia.href),
              pathname.startsWith(guia.href) && CLASSE_DO_ITEM_ATIVO,
              pathname.startsWith(guia.href)
                ? "bg-sidebar-active font-semibold text-sidebar-active-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-sm before:bg-ouro [&>svg]:text-ouro-texto"
                : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
              collapsed && "justify-center px-2",
            )}
          >
            <Question size={18} aria-hidden />
            {!collapsed && <span className="truncate">{t(guia.label)}</span>}
          </Link>
        )}
        {ajuda && (
          // Último link do rodapé, como pedido na issue #3567: é o que se
          // procura quando o resto não respondeu. Mesmas classes do link de
          // Configurações acima — rodapé com dois pesos diferentes lê-se como
          // dois assuntos diferentes.
          <Link
            href={ajuda.href}
            {...intencao(ajuda.href)}
            title={collapsed ? t(ajuda.label) : undefined}
            aria-current={pathname.startsWith(ajuda.href) ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "relative mb-0.5 flex h-[34px] items-center gap-2.5 rounded-sm px-3 text-[13px] font-medium transition-colors",
              classeDoItem(ajuda.href),
              pathname.startsWith(ajuda.href) && CLASSE_DO_ITEM_ATIVO,
              pathname.startsWith(ajuda.href)
                ? "bg-sidebar-active font-semibold text-sidebar-active-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-sm before:bg-ouro [&>svg]:text-ouro-texto"
                : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
              collapsed && "justify-center px-2",
            )}
          >
            <BookOpen size={18} aria-hidden />
            {!collapsed && <span className="truncate">{t(ajuda.label)}</span>}
          </Link>
        )}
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
        "flex w-full items-center gap-2 rounded-sm px-3 py-2 text-xs text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
        (collapsed || soIcone) && "justify-center px-2",
      )}
      aria-label={rotulo}
      title={collapsed || soIcone ? rotulo : undefined}
    >
      {collapsed ? (
        <CaretDoubleRight size={14} aria-hidden />
      ) : (
        <CaretDoubleLeft size={14} aria-hidden />
      )}
      {!collapsed && !soIcone && <span>{t("Recolher")}</span>}
    </button>
  );
}

export function Sidebar({ collapsed }: { collapsed: boolean }) {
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
        "sticky top-[var(--faixas-de-cima,0px)] z-30 flex h-[calc(100dvh-var(--faixas-de-cima,0px))] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-base",
        collapsed ? "w-16" : "w-60",
      )}
    >
      {/*
        O painel que DESENHA o menu num template de menu flutuante: o recuo vira
        padding do `<aside>`, e é este painel que ganha fundo, raio e vidro — a
        altura do `<aside>` (e do menu inteiro, medido por `navegacao.spec.ts`)
        não muda. Sem template, é uma coluna flex que só repassa os filhos.
      */}
      <div data-casca="menu-painel" className="flex h-full min-h-0 flex-col">
        <SidebarContent collapsed={collapsed} comControles />
      </div>
    </aside>
    </PainelDoModuloProvider>
  );
}
