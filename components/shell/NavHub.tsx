import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import { SecaoRecolhivelNoCelular } from "@/components/area/SecaoRecolhivelNoCelular";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import Link from "next/link";
import type { ReactNode } from "react";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { AvisoSemOrganizacao } from "@/components/shell/AvisoSemOrganizacao";
import { Card } from "@/components/ui/card";
import type { Role } from "@/lib/auth/types";
import { permissaoDaCapacidade } from "@/lib/extensions/capacidades";
import { portasLegiveis } from "@/lib/extensions/portas-legiveis";
import { localize, type ExtensionManifest } from "@/lib/extensions/manifest";
import type { ExtensionGuideView } from "@/lib/extensions/view";
import { traduzir } from "@/lib/i18n/dicionario";
import { IDIOMA_PADRAO, type Idioma } from "@/lib/i18n/idiomas";
import { hubSections, type NavDestination, type NavGroupId } from "@/lib/navigation/registry";
import { BookOpen, CaretRight, Lightbulb, ListChecks, Warning } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

interface NavHubProps {
  interfaceSettings?: InterfaceSettings;
  /**
   * Módulos opcionais ligados na instalação. OBRIGATÓRIO: quando era opcional,
   * ausente queria dizer "não filtra", e o hub de IA mostrava a porta de um
   * módulo desligado — o clique dava 404 (revisão do #1573, B1).
   */
  modulosLigados: readonly ModuloOpcional[];
  /**
   * Capacidades que a organização ligou. OBRIGATÓRIO pelo mesmo motivo de
   * `modulosLigados`: opcional, o hub da Análise não a passava e mostrava a porta
   * de Honorários a uma empresa que o desligou — o clique dava 404 (prova de tela
   * do #5811).
   */
  capacidadesLigadas: readonly CapacidadeDaOrganizacao[];
  group: NavGroupId;
  isPlatformAdmin: boolean;
  role: Role | null;
  title: string;
  subtitle: string;
  extensionGuides?: ExtensionGuideView[];
  extensionsUnavailable?: boolean;
  /**
   * Idioma da interface. `traduzir` é pura — roda em Server Component sem
   * provider. O default mantém os demais hubs (ex.: /app/ai) como estão até
   * que a página deles passe o locale; o que não tem entrada no dicionário
   * degrada para pt-BR, que é o comportamento de antes.
   */
  locale?: Idioma;
  /**
   * Seções já montadas, para a tela cujo protótipo tem seções, nomes ou ordem
   * próprios (ex.: o hub da IA). Ausente, o hub segue o registro como sempre.
   * Quem passa continua responsável por filtrar pelo registro (`hubSections`):
   * esta prop reordena e renomeia, nunca concede porta.
   */
  secoes?: Array<{ section: string; items: NavDestination[] }>;
  /**
   * Como as seções se desenham. "cartao" (padrão, protótipo `#/analise`): cada
   * seção num cartão com o título dentro. "eyebrow" (protótipo `#/ia`): o título
   * da seção é um rótulo mono em caixa alta, sem caixa nem borda, e embaixo a
   * grade `repeat(auto-fill, minmax(220px, 1fr))` com 12px de vão.
   */
  /**
   * `grade` (protótipo `#/crm`): todos os destinos numa grade única de 4
   * colunas, sem moldura de seção, e as guias das extensões num cartão de lista.
   */
  estilo?: "cartao" | "eyebrow" | "grade";
  /**
   * A linha curta de cada cartão, por `href`, já no idioma da tela (protótipo
   * `#/crm`: "186 pessoas", "7 em aberto"). Sem resumo para o destino, o cartão
   * mostra a descrição do catálogo.
   */
  resumos?: Partial<Record<string, string>>;
  /**
   * O nome do cartão no hub, por `href`, já no idioma da tela, quando o
   * protótipo do hub chama a tela de outro jeito que o menu (`#/crm`: "Funil",
   * no menu "Funis"). Ausente, o rótulo do catálogo.
   */
  rotulos?: Partial<Record<string, string>>;
  /**
   * Um cartão que NÃO vem do catálogo, posto no fim de uma seção — para a porta
   * cuja régua de quem vê não é papel na organização. Quem passa já decidiu
   * que esta pessoa vê.
   */
  cartaoExtra?: { section: string; node: ReactNode };
}

/**
 * No celular (abaixo de `lg`), a grade de cartões dos hubs vira UMA lista num
 * cartão só (protótipo mobile-novo, `.card.mais`: raio 16px, fio, 4px de
 * respiro e um fio entre as linhas). No desktop nada disso se aplica.
 */
const LISTA_NO_CELULAR =
  "max-lg:grid-cols-1! max-lg:gap-0 max-lg:divide-y max-lg:divide-border max-lg:overflow-hidden max-lg:rounded-2xl max-lg:border max-lg:border-border max-lg:bg-surface max-lg:py-1";

const EXTENSION_ICONS: Record<ExtensionManifest["display"]["icon"], typeof ListChecks> = {
  ListChecks,
  BookOpen,
  Lightbulb,
};

/**
 * Vitrine de um grupo do registro de navegação.
 *
 * O sidebar carrega o uso diário; o hub carrega o inventário — todas as telas
 * do grupo, cada uma com a frase que explica para que serve. Era isso que
 * faltava: telas como Conhecimento e Credenciais existiam só como aba dentro de
 * `/app/ai`, invisíveis para quem ainda não estava lá.
 *
 * As seções vêm do campo `section` do registro e são a JORNADA de quem usa o
 * grupo (montar → ensinar → acompanhar), não uma taxonomia técnica. Reordenar a
 * jornada é reordenar o array do registro.
 */
/**
 * `aria-labelledby` separa múltiplos ids por ESPAÇO — então um id com espaço
 * ("hub-ia-Ensinar o agente") vira três referências quebradas e a seção fica sem
 * rótulo acessível. O slug é o que mantém a região anunciável.
 */
function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function NavHub({
  group,
  isPlatformAdmin,
  role,
  title,
  subtitle,
  interfaceSettings,
  modulosLigados,
  capacidadesLigadas,
  locale = IDIOMA_PADRAO,
  extensionGuides = [],
  extensionsUnavailable = false,
  secoes: secoesProntas,
  estilo = "cartao",
  resumos,
  rotulos,
  cartaoExtra,
}: NavHubProps) {
  const doCatalogo =
    secoesProntas ??
    hubSections(group, isPlatformAdmin, role, interfaceSettings, modulosLigados, capacidadesLigadas);
  // O dono sem organização ativa não tem seção nenhuma do catálogo: a do cartão extra nasce só com ele.
  const secoes =
    cartaoExtra && !doCatalogo.some((s) => s.section === cartaoExtra.section)
      ? [...doCatalogo, { section: cartaoExtra.section, items: [] }]
      : doCatalogo;

  return (
    <div className="flex h-full flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{traduzir(title, locale)}</h1>
        {subtitle && (
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-base">{traduzir(subtitle, locale)}</p>
        )}
      </header>

      {/* Sem organização, `role` é null e nenhuma seção sobra: sem isto o hub
          fica só com o título, sem dizer o que falta nem onde ligar (#6449). */}
      {role === null && (
        <AvisoSemOrganizacao
          idioma={locale}
          podeEscolherOrg={isPlatformAdmin}
          className="flex flex-col items-start gap-3 text-sm text-muted-foreground"
        />
      )}

      {/*
        Desenho "Órbita" (protótipo `#/analise`, `#/crm`): cada seção é um
        cartão com o título dentro, e os destinos em grade de até 4 colunas,
        ícone ao lado do nome e a descrição embaixo.
      */}
      {estilo === "grade" ? (
        <GradeDoHub
          itens={secoes.flatMap((s) => s.items)}
          resumos={resumos}
          rotulos={rotulos}
          locale={locale}
          extensionGuides={extensionGuides}
          extensionsUnavailable={extensionsUnavailable}
          mostrarGuias={group === "crm"}
        />
      ) : null}
      {estilo !== "grade" && secoes.map(({ section, items }) => {
        const tituloId = `hub-${group}-${slug(section)}`;
        const cartoes = items.map((item) => {
          const descricao =
            resumos?.[item.href] ?? (item.description?.trim() ? traduzir(item.description, locale) : "");
          return (
            <Link key={item.href} href={item.href} className="block">
              {/*
                Celular (protótipo mobile-novo, regra 636): o cartão vira LINHA da lista,
                como as do Mais (`.opt.mais__i`): 56px, ícone solto, nome 16/400, a
                descrição embaixo e a seta à direita. Tudo em `max-lg:`: o desktop
                não muda.
              */}
              <Card className="flex h-full items-start gap-3 p-4 transition-[border-color,transform,box-shadow] hover:-translate-y-px hover:border-border-strong hover:shadow-lg max-lg:min-h-14 max-lg:items-center max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:px-3 max-lg:py-2 max-lg:hover:translate-y-0 max-lg:hover:shadow-none max-lg:active:bg-surface-elevated">
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-elevated text-text-muted max-lg:h-auto max-lg:w-auto max-lg:bg-transparent"
                >
                  <IconeDoDestino item={item} />
                </span>
                <div className="min-w-0 max-lg:flex-1">
                  {/* Protótipo `.kitem__t` (650 16px/1.25) e `.small.muted` (13px/1.5). */}
                  <h3 className="font-display text-base leading-[1.25] font-[650] max-lg:font-sans max-lg:font-normal">{rotulos?.[item.href] ?? traduzir(item.label, locale)}</h3>
                  {descricao ? (
                    <p className="mt-0.5 text-[13px] leading-normal text-text-subtle max-lg:leading-[1.3]">{descricao}</p>
                  ) : null}
                </div>
                <CaretRight size={16} aria-hidden className="shrink-0 text-text-subtle lg:hidden" />
              </Card>
            </Link>
          );
        });
        if (estilo === "eyebrow") {
          return (
            <section key={section} aria-labelledby={tituloId} className="space-y-3">
              <h2
                id={tituloId}
                className="eyebrow font-mono text-[11px] font-semibold tracking-[0.08em] text-text-subtle uppercase max-lg:text-xs max-lg:tracking-[0.04em]"
              >
                {traduzir(section, locale)}
              </h2>
              <div className={cn("grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3", LISTA_NO_CELULAR)}>
                {cartoes}
                {section === cartaoExtra?.section && cartaoExtra.node}
              </div>
            </section>
          );
        }
        // Celular (regra 624): a seção é um cartão recolhível, aberto de início
        // (ilha client só para o recolher; o desktop segue com o mesmo título).
        return (
          <SecaoRecolhivelNoCelular
            key={section}
            tituloId={tituloId}
            titulo={traduzir(section, locale)}
            className="space-y-4 rounded-lg border border-border bg-surface p-5 max-lg:space-y-3 max-lg:rounded-2xl max-lg:p-4"
            classeDoTitulo="text-base font-semibold text-text"
          >
            <div className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4", LISTA_NO_CELULAR)}>
              {cartoes}
              {section === cartaoExtra?.section && cartaoExtra.node}
            </div>
          </SecaoRecolhivelNoCelular>
        );
      })}

      {estilo !== "grade" && group === "crm" && (extensionGuides.length > 0 || extensionsUnavailable) ? (
        <section aria-labelledby="hub-crm-orientacoes-instaladas" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="hub-crm-orientacoes-instaladas"
                className="text-xs font-medium text-muted-foreground"
              >
                {traduzir("Orientações instaladas", locale)}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {traduzir(
                  "Guias adicionados depois da instalação, sem acesso aos dados do CRM.",
                  locale,
                )}
              </p>
            </div>
            <Link
              href="/app/extensions"
              className="text-xs font-medium text-accent underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:outline-hidden"
            >
              {traduzir("Gerenciar extensões", locale)}
            </Link>
          </div>

          {extensionsUnavailable ? (
            <Card className="flex gap-3 border-warning/40 bg-warning-bg p-4">
              <Warning
                size={20}
                weight="duotone"
                aria-hidden
                className="mt-0.5 shrink-0 text-warning-fg"
              />
              <div>
                <h3 className="text-sm font-semibold">
                  {traduzir("Não foi possível conferir as orientações instaladas", locale)}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {traduzir(
                    "Abra Extensões para tentar novamente e ver o estado registrado no servidor.",
                    locale,
                  )}
                </p>
              </div>
            </Card>
          ) : (
            <CartoesDasContribuicoes extensionGuides={extensionGuides} locale={locale} />
          )}
        </section>
      ) : null}
    </div>
  );
}

/**
 * Os cartões que cada extensão ativa contribui ao hub do CRM (`crm_cards`): um
 * por contribuição, com o endereço da sua porta (`?card=`), a densidade e a
 * descrição que a organização configurou e as permissões que a porta usa. Os
 * dois desenhos do hub (cartão e grade do protótipo) mostram os mesmos.
 */
function CartoesDasContribuicoes({
  extensionGuides,
  locale,
}: {
  extensionGuides: ExtensionGuideView[];
  locale: Idioma;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {extensionGuides.flatMap((guide) =>
        // `?? []`: módulo de DADOS não contribui card; ele aparece na ficha do contato,
        // não no hub. Sem a guarda, o hub quebraria ao encontrar um instalado.
        (guide.manifest.contributions.crm_cards ?? []).map((contribution) => {
          const Icon = EXTENSION_ICONS[contribution.icon];
          const compact = guide.configuration.density === "compact";
          return (
            <Link
              key={`${guide.installation_id}:${contribution.id}`}
              href={`/app/extensions/${encodeURIComponent(guide.installation_id)}?card=${encodeURIComponent(contribution.id)}`}
              data-testid={`extension-contribution-${guide.installation_id}-${contribution.id}`}
              className="block rounded-lg focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:outline-hidden"
            >
              <Card
                className={`flex h-full gap-3 transition-colors hover:border-border-strong ${compact ? "p-3" : "p-4"}`}
              >
                <Icon
                  size={20}
                  weight="duotone"
                  aria-hidden
                  className="mt-0.5 shrink-0 text-accent"
                />
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-muted-foreground">
                    {localize(guide.manifest.display.title, locale).text}
                  </p>
                  <h3 className="mt-0.5 text-sm font-semibold">
                    {localize(contribution.title, locale).text}
                  </h3>
                  {guide.configuration.show_description ? (
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {localize(contribution.description, locale).text}
                    </p>
                  ) : null}
                  {localize(contribution.title, locale).fallback ||
                  (guide.configuration.show_description &&
                    localize(contribution.description, locale).fallback) ? (
                    <p className="mt-1 text-[11px] text-warning-fg">
                      {traduzir("Texto disponível em português.", locale)}
                    </p>
                  ) : null}
                  <p className="mt-2 text-[11px] text-text-subtle">
                    {portasLegiveis(
                      [permissaoDaCapacidade(contribution.action.capability)],
                      (texto) => traduzir(texto, locale),
                    )}
                  </p>
                </div>
              </Card>
            </Link>
          );
        }),
      )}
    </div>
  );
}

/**
 * O desenho do protótipo quando o catálogo o declara (`iconeDoPrototipo`); sem
 * ele, o Phosphor do registro.
 */
function IconeDoDestino({ item }: { item: NavDestination }) {
  if (item.iconeDoPrototipo) return <IconeDoMenu nome={item.iconeDoPrototipo} />;
  const Icon = item.icon;
  return <Icon size={20} weight="regular" />;
}

/**
 * A grade do protótipo `#/crm` (`.kgrid` de `.kitem`): cartão de 16px de
 * respiro, ícone num quadrado de 40px, título 16/650 na Familjen e a linha curta
 * (a descrição do catálogo) em 13px. Embaixo, "Guias das extensões ativas" como
 * lista (ícone, nome, resumo, seta); se as extensões não responderem, a nota
 * "Extensões indisponíveis no momento".
 */
function GradeDoHub({
  itens,
  resumos,
  rotulos,
  locale,
  extensionGuides,
  extensionsUnavailable,
  mostrarGuias,
}: {
  itens: NavDestination[];
  resumos?: Partial<Record<string, string>>;
  rotulos?: Partial<Record<string, string>>;
  locale: Idioma;
  extensionGuides: ExtensionGuideView[];
  extensionsUnavailable: boolean;
  mostrarGuias: boolean;
}) {
  const t = (texto: string) => traduzir(texto, locale);
  return (
    <>
      <div className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4", LISTA_NO_CELULAR)} data-testid="grade-do-hub">
        {itens.map((item) => {
          const linha = resumos?.[item.href] ?? (item.description?.trim() ? t(item.description) : "");
          return (
            <Link
              key={item.href}
              href={item.href}
              className="grid content-start rounded-md border border-border bg-surface p-4 text-text no-underline transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-lg:min-h-14 max-lg:content-center max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:px-3 max-lg:py-2 max-lg:hover:shadow-none max-lg:active:bg-surface-elevated"
            >
              <span className="flex items-start gap-3 max-lg:items-center">
                <span
                  aria-hidden
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted max-lg:h-auto max-lg:w-auto max-lg:bg-transparent"
                >
                  <IconeDoDestino item={item} />
                </span>
                <span className="min-w-0 max-lg:flex-1">
                  <span className="block font-display text-base leading-[1.25] font-[650] max-lg:font-sans max-lg:font-normal">{rotulos?.[item.href] ?? t(item.label)}</span>
                  {linha ? <span className="mt-px block text-[13px] text-text-subtle max-lg:leading-[1.3]">{linha}</span> : null}
                </span>
                <CaretRight size={16} aria-hidden className="shrink-0 text-text-subtle lg:hidden" />
              </span>
            </Link>
          );
        })}
      </div>
      {mostrarGuias && (extensionGuides.length > 0 || extensionsUnavailable) ? (
        <section
          aria-labelledby="hub-crm-guias-das-extensoes"
          className="grid gap-4 rounded-md border border-border bg-surface p-5"
        >
          <h2 id="hub-crm-guias-das-extensoes" className="font-display text-base leading-[1.2] font-[650]">
            {t("Guias das extensões ativas")}
          </h2>
          {extensionGuides.length > 0 ? (
            <ul className="m-0 list-none p-0">
              {extensionGuides.map((guide) => {
                const Icon = EXTENSION_ICONS[guide.manifest.display.icon];
                return (
                  <li key={guide.installation_id} className="border-b border-border">
                    <Link
                      href={`/app/extensions/${encodeURIComponent(guide.installation_id)}`}
                      data-testid={`guia-da-extensao-${guide.installation_id}`}
                      className="flex items-center gap-3 px-4 py-3 text-text no-underline hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    >
                      <span
                        aria-hidden
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
                      >
                        <Icon size={20} weight="regular" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {localize(guide.manifest.display.title, locale).text}
                        </span>
                        <span className="block truncate text-[13px] text-text-subtle">
                          {localize(guide.manifest.display.summary, locale).text}
                        </span>
                      </span>
                      <CaretRight size={20} aria-hidden className="shrink-0 text-text-subtle" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {extensionGuides.length > 0 ? (
            <CartoesDasContribuicoes extensionGuides={extensionGuides} locale={locale} />
          ) : null}
          {extensionsUnavailable ? (
            <p className="text-[13px] text-text-subtle">{t("Extensões indisponíveis no momento")}</p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
