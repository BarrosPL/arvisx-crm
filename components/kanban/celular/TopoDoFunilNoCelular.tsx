"use client";

import { useMemo, useState, type ReactNode } from "react";

import { Folha, GrupoDaFolha, OpcaoDaFolha } from "@/components/crm-celular/Folha";
import { IconeDoCelular } from "@/components/crm-celular/icones";
import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { marcadoresDoFiltro, type LeadFilters } from "@/lib/kanban/filters";
import { CONFIGURAR_DA_AREA, itensVisiveis } from "@/lib/navigation/areas";
import type { Lead } from "@/lib/types/leads";
import { cn } from "@/lib/utils";

type Visao = "quadro" | "lista";

const BOTAO_ICONE =
  "relative grid size-10 shrink-0 place-items-center rounded-full text-text-muted active:bg-surface-elevated";

/**
 * O TOPO DO FUNIL NO CELULAR (protótipo `mobile-novo`, `#/funil`):
 *
 * - "Funil de vendas" com três ícones: Buscar (folha "Buscar", busca por
 *   título), Filtros (folha alta "Filtrar leads", com um ponto quando há filtro
 *   ligado) e "Mais ações do funil" (folha com Quadro/Lista, Calendário,
 *   Selecionar, Exibição e Configurar);
 * - o funil aberto embaixo, que troca de funil;
 * - a faixa "Mostrando: … · Limpar filtros" quando há filtro ligado;
 * - o botão redondo "Novo lead" no canto, acima da barra de abas.
 *
 * Nada aqui decide filtro, visão ou seleção: tudo volta pela página, pelos
 * MESMOS fios da barra do computador.
 */
export function TopoDoFunilNoCelular({
  seletorDoFunil,
  resumo,
  barraDeFiltros,
  leads,
  filtros,
  aoFiltrar,
  visao,
  aoMudarVisao,
  hrefDoCalendario,
  arquivado,
  modoSelecao,
  aoAlternarSelecao,
  compacta,
  aoAlternarCompacta,
  corNaColuna,
  aoAlternarCor,
  podeVerFunis,
  hrefDoNegocio,
  aoNovoLead,
  podeCriar,
}: {
  seletorDoFunil: ReactNode;
  resumo: ReactNode;
  barraDeFiltros: ReactNode;
  leads: Lead[];
  filtros: LeadFilters;
  aoFiltrar: (f: LeadFilters) => void;
  visao: Visao;
  aoMudarVisao: (v: Visao) => void;
  hrefDoCalendario: string;
  arquivado: boolean;
  modoSelecao: boolean;
  aoAlternarSelecao: () => void;
  compacta: boolean;
  aoAlternarCompacta: () => void;
  corNaColuna: boolean;
  aoAlternarCor: () => void;
  podeVerFunis: boolean;
  hrefDoNegocio: (leadId: string) => string;
  aoNovoLead: () => void;
  podeCriar: boolean;
}) {
  const t = useT();
  const user = useUser();
  const [folha, setFolha] = useState<null | "buscar" | "filtros" | "mais" | "configurar">(null);
  const [busca, setBusca] = useState("");
  const fechar = (aberta: boolean) => {
    if (!aberta) setFolha(null);
  };
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const configurar = itensVisiveis(CONFIGURAR_DA_AREA.funil.itens, visiveis, doCatalogo);

  const ativos = useMemo(() => {
    const a: string[] = [];
    if (filtros.owner && filtros.owner === user.id) a.push(t("Meus"));
    else if (filtros.owner && filtros.owner !== "any") a.push(t("Responsável"));
    if (filtros.overdueOnly) a.push(t("Atrasados"));
    if (filtros.iaOnly) a.push(t("Com IA"));
    a.push(...marcadoresDoFiltro(filtros.tag));
    if (filtros.status && filtros.status !== "open") {
      a.push(t(filtros.status === "won" ? "Ganhos" : filtros.status === "lost" ? "Perdidos" : "Todos"));
    }
    if (filtros.lostReason || filtros.lostCategory) a.push(t("Mais filtros"));
    if (filtros.search) a.push(`“${filtros.search}”`);
    return a;
  }, [filtros, user.id, t]);

  const resultados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return [];
    return leads
      .filter((l) => `${l.title} ${l.contact_name ?? ""}`.toLocaleLowerCase("pt-BR").includes(termo))
      .slice(0, 30);
  }, [busca, leads]);

  const limpar = () => aoFiltrar({ status: "open" });

  return (
    <>
      <header>
        <div className="flex min-h-12 items-center">
          <h1 className="min-w-0 flex-1 truncate font-display text-[30px] leading-[1.05] font-semibold tracking-[-0.025em]">
            {t("Funil de vendas")}
          </h1>
          <button
            type="button"
            className={BOTAO_ICONE}
            aria-label={t("Buscar por título")}
            onClick={() => {
              setBusca(filtros.search ?? "");
              setFolha("buscar");
            }}
          >
            <IconeDoMenu nome="search" />
          </button>
          <button
            type="button"
            className={BOTAO_ICONE}
            aria-label={t("Filtros: meus, atrasados, com IA, tag, responsável, status")}
            data-testid="abrir-filtros-no-celular"
            onClick={() => setFolha("filtros")}
          >
            <IconeDoCelular nome="filter" />
            {ativos.length > 0 && (
              <span
                aria-hidden
                className="absolute top-[9px] right-[9px] size-2 rounded-full bg-accent shadow-[0_0_0_2px_var(--color-background)]"
              />
            )}
          </button>
          <button
            type="button"
            className={BOTAO_ICONE}
            aria-label={t("Mais ações do funil")}
            data-testid="mais-acoes-do-funil-no-celular"
            onClick={() => setFolha("mais")}
          >
            <IconeDoMenu nome="more" />
          </button>
        </div>
        <div className="flex min-h-8 items-center justify-between [&_*]:text-[13.5px] [&_*]:font-semibold">
          {seletorDoFunil}
        </div>
        {resumo}
      </header>

      {ativos.length > 0 && (
        <div className="-mb-2 flex items-center justify-between gap-2 text-[13px] text-text-subtle">
          <span className="min-w-0 truncate">
            {t("Mostrando:")} <b className="font-semibold text-text">{ativos.join(", ")}</b>
          </span>
          <button
            type="button"
            onClick={limpar}
            className="min-h-8 shrink-0 font-semibold text-accent"
          >
            {t("Limpar filtros")}
          </button>
        </div>
      )}

      <Folha aberta={folha === "buscar"} aoMudar={fechar} titulo={t("Buscar")}>
        <div className="px-3 pb-2">
          <label className="flex h-11 items-center gap-2 rounded-[12px] bg-surface-elevated px-3 text-text-subtle">
            <IconeDoMenu nome="search" pequeno />
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={t("Buscar por título…")}
              aria-label={t("Buscar por título")}
              className="min-w-0 flex-1 bg-transparent text-base text-text outline-hidden placeholder:text-text-subtle"
            />
          </label>
        </div>
        {busca.trim() &&
          (resultados.length > 0 ? (
            <div role="list">
              {resultados.map((l) => (
                <OpcaoDaFolha
                  key={l.id}
                  role="listitem"
                  icone={<IconeDoMenu nome="funil" />}
                  rotulo={l.title}
                  detalhe={l.contact_name ?? undefined}
                  href={hrefDoNegocio(l.id)}
                />
              ))}
            </div>
          ) : (
            <p className="px-3 py-2 text-sm text-text-subtle">{t("Nenhum lead com este filtro.")}</p>
          ))}
      </Folha>

      <Folha
        aberta={folha === "filtros"}
        aoMudar={fechar}
        titulo={t("Filtrar leads")}
        alta
        testid="folha-filtrar-leads"
        rodape={
          <>
            <Button variant="ghost" onClick={limpar}>
              {t("Limpar filtros")}
            </Button>
            <Button variant="primary" onClick={() => setFolha(null)}>
              {t("Aplicar")}
            </Button>
          </>
        }
      >
        {barraDeFiltros}
      </Folha>

      <Folha aberta={folha === "mais"} aoMudar={fechar} titulo={t("Funil de vendas")}>
        {!arquivado && (
          <div className="px-3 pb-2">
            <div role="radiogroup" aria-label={t("Visualização")} className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-surface-elevated p-[3px]">
              {(["quadro", "lista"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={visao === v}
                  onClick={() => {
                    aoMudarVisao(v);
                    setFolha(null);
                  }}
                  className={cn(
                    "min-h-10 rounded-[8px] text-sm font-semibold",
                    visao === v ? "bg-surface text-text shadow-sm" : "text-text-muted",
                  )}
                >
                  {v === "quadro" ? t("Quadro") : t("Lista")}
                </button>
              ))}
            </div>
          </div>
        )}
        {!arquivado && (
          <OpcaoDaFolha
            role="link"
            icone={<IconeDoMenu nome="agenda" />}
            rotulo={t("Calendário")}
            detalhe={t("Leads pela data de fechamento prevista")}
            href={hrefDoCalendario}
          />
        )}
        {!arquivado && visao === "quadro" && (
          <OpcaoDaFolha
            role="button"
            icone={<IconeDoCelular nome="check" />}
            rotulo={modoSelecao ? t("Cancelar seleção") : t("Selecionar")}
            detalhe={t("Também dá para tocar e segurar um cartão")}
            aoTocar={() => {
              aoAlternarSelecao();
              setFolha(null);
            }}
          />
        )}
        {visao === "quadro" && (
          <>
            <GrupoDaFolha>{t("Exibição")}</GrupoDaFolha>
            <div className="grid gap-1 px-3 pb-2">
              <label className="flex min-h-12 items-center justify-between gap-3 text-base">
                {t("Compacta")}
                <Switch checked={compacta} onCheckedChange={aoAlternarCompacta} aria-label={t("Compacta")} />
              </label>
              <label className="flex min-h-12 items-center justify-between gap-3 text-base">
                <span className="grid">
                  {t("Cor na coluna")}
                  <small className="text-[13px] text-text-subtle">{t("Pintar a coluna com a cor da etapa")}</small>
                </span>
                <Switch checked={corNaColuna} onCheckedChange={aoAlternarCor} aria-label={t("Cor na coluna")} />
              </label>
            </div>
          </>
        )}
        {podeVerFunis && (
          <>
            <GrupoDaFolha>{t("Mais ações do funil")}</GrupoDaFolha>
            <OpcaoDaFolha
              role="link"
              icone={<IconeDoMenu nome="upload" />}
              rotulo={t("Importar planilha")}
              href="/app/kanban?lista=1"
            />
            <OpcaoDaFolha
              role="link"
              icone={<IconeDoMenu nome="list" />}
              rotulo={t("Funis")}
              href="/app/kanban?lista=1"
            />
            {configurar.length > 0 && (
              <OpcaoDaFolha
                role="button"
                icone={<IconeDoMenu nome="config" />}
                rotulo={t("Configurar")}
                detalhe={configurar.map((i) => t(i.label)).join(" · ")}
                aoTocar={() => setFolha("configurar")}
              />
            )}
          </>
        )}
      </Folha>

      <Folha aberta={folha === "configurar"} aoMudar={fechar} titulo={t("Configurar")}>
        {configurar.map((item) => (
          <OpcaoDaFolha
            key={item.slug}
            role="link"
            icone={<IconeDoMenu nome="config" />}
            rotulo={t(item.label)}
            href={item.href}
          />
        ))}
      </Folha>

      {podeCriar && (
        <button
          type="button"
          onClick={aoNovoLead}
          aria-label={t("Novo lead")}
          data-testid="novo-lead-no-celular"
          className="fixed right-4 bottom-[calc(var(--rodape-ocupado,0px)+1rem)] z-30 grid size-[52px] place-items-center rounded-[16px] bg-cta text-cta-foreground shadow-lg active:scale-[.97]"
        >
          <IconeDoCelular nome="plus" tamanho={24} />
        </button>
      )}
    </>
  );
}
