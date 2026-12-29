"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useT } from "@/hooks/i18n/useT";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PontoDaEtiqueta } from "@/components/tags/PontoDaEtiqueta";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useAssignableAgents } from "@/hooks/kanban/useAssignableAgents";
import type { Lead, OwnerKind } from "@/lib/types/leads";
import { marcadoresDoCard } from "@/lib/kanban/marcadores-do-card";
import { OwnerBadge } from "./OwnerBadge";
import {
  agentOwnerFilter,
  estaAtrasado,
  marcadoresDoFiltro,
  parseAgentOwnerFilter,
  type LeadFilters,
} from "@/lib/kanban/filters";
import { SEM_CATEGORIA, categoriaDoMotivo, categoriasDoFunil } from "@/lib/leads/motivos-de-perda-do-funil";
import { rotuloDoMotivoDePerda } from "@/lib/schemas/leads";
import { cn } from "@/lib/utils";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { Funnel, MagnifyingGlass, CaretDown } from "@/lib/ui/icons";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

interface FilterBarProps {
  filters: LeadFilters;
  onChange: (next: LeadFilters) => void;
  leads: Lead[];
  /**
   * O `settings` do funil do quadro (issue #1537) — é dele que sai a categoria
   * de cada motivo, que não é coluna do lead nem está no card. Sem isto o filtro
   * de categoria não teria o que oferecer.
   */
  settings?: Record<string, unknown>;
  /**
   * Os controles da TELA que moram na mesma barra (2ª passada do visual,
   * protótipo `.fbar`): Calendário, Compacta e Cor na coluna ANTES dos filtros,
   * e o atalho para Funis DEPOIS. São do quadro, não do filtro — por isso vêm de
   * fora e o FilterBar só os põe no lugar.
   */
  antes?: ReactNode;
  /** Entre a etiqueta e o responsável: o "Selecionar" do protótipo. */
  meio?: ReactNode;
  depois?: ReactNode;
  /**
   * Dentro da folha "Filtrar leads" do celular (protótipo `mobile-novo`,
   * `filtros-funil`): os filtros quebram linha em vez de rolar de lado, a
   * busca sai (no celular ela tem a folha "Buscar" própria) e "Limpar filtros"
   * mora no rodapé da folha.
   */
  emFolha?: boolean;
}

/** O `.chip` do protótipo: pílula, contorno fino; ligado vira tinta cheia. */
const CHIP =
  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors";
const CHIP_LIGADO = "border-text bg-text text-surface";
const CHIP_DESLIGADO =
  "border-border-control bg-surface text-text-muted hover:border-text-muted hover:text-text";

const STATUS_OPTIONS: Array<{ value: NonNullable<LeadFilters["status"]>; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "open", label: "Abertos" },
  { value: "won", label: "Ganhos" },
  { value: "lost", label: "Perdidos" },
];

/**
 * QUANTOS FILTROS ESTÃO LIGADOS — o número do botão «Filtros» no celular
 * (#6466), a mesma régua do Inbox (#5465).
 *
 * A busca ENTRA aqui: abaixo de `md` ela também mora dentro da gaveta, então
 * esconder o termo digitado sem contá-lo faria a lista parecer vazia por
 * defeito. "Todos"/"all" explícitos não são filtro escolhido.
 */
export function contarFiltrosAtivos(filters: LeadFilters): number {
  return [
    !!filters.search?.trim(),
    !!filters.owner && filters.owner !== "any",
    !!filters.status && filters.status !== "all",
    !!filters.overdueOnly,
    !!filters.lostReason,
    !!filters.lostCategory,
    marcadoresDoFiltro(filters.tag).length > 0,
  ].filter(Boolean).length;
}

export function FilterBar({
  filters,
  onChange,
  leads,
  settings,
  antes,
  meio,
  depois,
  emFolha = false,
}: FilterBarProps) {
  const t = useT();
  const user = useUser();
  const { data: members } = useAssignableMembers(true);
  const { data: agents } = useAssignableAgents(true);
  const [searchInput, setSearchInput] = useState(filters.search ?? "");

  // Debounce search 250ms
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filters.search ?? "") !== searchInput) {
        onChange({ ...filters, search: searchInput });
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  /**
   * Quem OFERECE lê a MESMA regra de quem FILTRA (`applyFilters`) — ver
   * lib/kanban/marcadores-do-card.ts. Antes eram só `l.tags`, a caixa do
   * negócio: o marcador escrito no CONTATO não aparecia aqui nem casava lá.
   *
   * A varredura alcança o funil inteiro: a rota do quadro devolve todos os
   * cards de uma vez, sem paginar.
   */
  const tagOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) for (const t of marcadoresDoCard(l)) set.add(t);
    return Array.from(set).sort();
  }, [leads]);

  const filteredAgentId = parseAgentOwnerFilter(filters.owner);
  // O número do chip "Atrasados": a mesma régua do filtro (`estaAtrasado`).
  const atrasados = useMemo(() => {
    const hoje = diaDeHojeLocal();
    return leads.filter((l) => estaAtrasado(l, hoje)).length;
  }, [leads]);
  const meus = !!filters.owner && filters.owner === user.id;

  /**
   * Responsáveis atribuíveis numa lista única — humanos e agentes ordenados
   * juntos. O dono de um lead é UM campo; quem pode ser dono aparece numa lista
   * só. A distinção é geométrica (avatar), nunca posicional.
   */
  const assignees = useMemo(() => {
    type Row = {
      key: string;
      owner: string;
      name: string;
      kind: OwnerKind;
      version: number | null;
    };
    const rows: Row[] = [
      ...(members ?? [])
        .filter((m) => m.user_id !== user.id)
        .map((m) => ({
          key: `u:${m.user_id}`,
          owner: m.user_id,
          name: rotuloDoMembro(m, t),
          kind: "user" as OwnerKind,
          version: null,
        })),
      ...(agents ?? []).map((a) => ({
        key: `a:${a.agent_id}`,
        owner: agentOwnerFilter(a.agent_id),
        name: a.name,
        kind: "ai" as OwnerKind,
        version: a.version_number,
      })),
    ];
    return rows.sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
  }, [members, agents, user.id, t]);
  const ownerLabel =
    !filters.owner || filters.owner === "any"
      ? t("Responsável: todos")
      : `${t("Responsável")}: ${ownerNome()}`;
  function ownerNome(): string {
    return filters.owner === "unassigned"
      ? t("Sem responsável")
      : !filters.owner || filters.owner === "any"
        ? t("Todos")
        : filteredAgentId
          ? (agents?.find((a) => a.agent_id === filteredAgentId)?.name ?? t("Agente"))
          : filters.owner === user.id
            ? t("Eu")
            : (members?.find((m) => m.user_id === filters.owner)?.full_name ??
              t("Responsável"));
  }

  const statusLabel = t(
    STATUS_OPTIONS.find((o) => o.value === (filters.status ?? "open"))?.label ?? "Abertos",
  );

  // ⚠️ O RÓTULO DO GATILHO RESUME, E NÃO CORTA O FILTRO (#1274). O nome da
  // primeira etiqueta e o resto viram contagem: o que importa na tela é que há
  // filtro com DUAS etiquetas, e não qual é a segunda — ela está no menu, com a
  // caixa marcada. Uma etiqueta só mostra o nome dela, como sempre.
  const marcadoresEscolhidos = marcadoresDoFiltro(filters.tag);
  const tagLabel =
    marcadoresEscolhidos.length === 0
      ? t("Tag: todas")
      : marcadoresEscolhidos.length === 1
        ? `${t("Tag")}: ${marcadoresEscolhidos[0]}`
        : `${t("Tag")}: ${marcadoresEscolhidos[0]} +${marcadoresEscolhidos.length - 1}`;
  const alternaEtiqueta = (tag: string) => {
    const escolhida = marcadoresEscolhidos.includes(tag);
    const proximas = escolhida
      ? marcadoresEscolhidos.filter((m) => m !== tag)
      : [...marcadoresEscolhidos, tag];
    onChange({
      ...filters,
      tag: proximas.length === 0 ? undefined : proximas,
      // O modo só faz sentido com DUAS: `?tag=vip&modo=ou` é um link que não
      // significa nada, e a chave de cache/url mudaria à toa.
      tagMode: proximas.length > 1 ? filters.tagMode : undefined,
    });
  };

  /**
   * Motivo e categoria da perda (issue #1537). As opções vêm do que ESTÁ no
   * quadro, não do cadastro: um motivo que nenhum card tem nunca acharia nada.
   * A categoria resolve pela MESMA régua de quem filtra (`applyFilters` →
   * `categoriaDoMotivo`), porque filtrar por uma regra e mostrar por outra é o
   * defeito que o filtro de marcador já teve.
   */
  const motivosPerdidos = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) if (l.status === "lost" && l.lost_reason) set.add(l.lost_reason);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [leads]);
  const categoriasPerdidas = useMemo(() => {
    /**
     * AS CATEGORIAS DO FUNIL ENTRAM AQUI (#4437). A conta antiga era só o que
     * está no quadro, e isso tem dois buracos: a categoria que o funil declara
     * mas nenhum card perdido usa ainda não aparece (ninguém consegue filtrar
     * por ela depois de cadastrá-la), e o motivo SEM categoria não aparecia de
     * jeito nenhum — perdido, e inalcançável por qualquer recorte de categoria.
     * `categoriasDoFunil` é a régua do funil (declaradas + em uso); o sentinela
     * entra só quando existe card nesse estado, e é o MESMO texto do relatório.
     */
    const set = new Set<string>(categoriasDoFunil(settings));
    let temSemCategoria = false;
    for (const motivo of motivosPerdidos) {
      const categoria = categoriaDoMotivo(motivo, settings);
      if (categoria) set.add(categoria);
      else temSemCategoria = true;
    }
    if (temSemCategoria) set.add(SEM_CATEGORIA);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [motivosPerdidos, settings]);
  // Canônico vira o rótulo traduzido; motivo próprio do funil é dado e sai como está.
  const rotuloDoMotivo = (motivo: string) => {
    const rotulo = rotuloDoMotivoDePerda(motivo);
    return rotulo === motivo ? motivo : t(rotulo);
  };

  return (
    // Design "Órbita", 2ª passada: as duas linhas do protótipo. Em cima a barra
    // `.fbar` (controles da tela, etiqueta, responsável, status, limpar e
    // Funis); embaixo a busca com o chip de atrasados. Sem moldura: no
    // protótipo a barra mora direto na página.
    <div className="flex flex-col gap-3" data-testid="barra-do-funil">
      {/* No celular a barra é UMA linha que rola de lado, como no protótipo. */}
      <div
        className={cn(
          "flex items-center gap-2",
          emFolha
            ? "order-2 flex-wrap px-3"
            : "max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:[&>*]:shrink-0 lg:flex-wrap",
        )}
      >
        {antes}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              ativo={marcadoresEscolhidos.length > 0}
              disabled={tagOptions.length === 0}
              className="font-normal"
            >
              {marcadoresEscolhidos[0] ? (
                <PontoDaEtiqueta tag={marcadoresEscolhidos[0]} className="mr-2" />
              ) : null}
              {tagLabel}
              <CaretDown size={16} aria-hidden className="ml-1.5 text-text-muted" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              onClick={() => onChange({ ...filters, tag: undefined, tagMode: undefined })}
            >
              {t("Todas")}
            </DropdownMenuItem>
            {/* O E/OU só aparece com DUAS etiquetas. Com uma só o parâmetro não
                muda o resultado — e um controle que não muda nada é pior do que
                nenhum. */}
            {marcadoresEscolhidos.length > 1 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup
                  value={filters.tagMode === "ou" ? "ou" : "e"}
                  onValueChange={(modo) =>
                    onChange({ ...filters, tagMode: modo === "ou" ? "ou" : undefined })
                  }
                >
                  <DropdownMenuRadioItem value="e">{t("Todas (E)")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="ou">{t("Qualquer uma (OU)")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </>
            )}
            <DropdownMenuSeparator />
            {/* Checkbox, e não item comum: `DropdownMenuCheckboxItem` marca e NÃO
                fecha o menu, que é o que permite escolher a segunda etiqueta sem
                reabrir o menu. O `onSelect` com `preventDefault` trava esse
                comportamento, porque o item de checkbox fecha por padrão. */}
            {tagOptions.map((tag) => (
              <DropdownMenuCheckboxItem
                key={tag}
                checked={marcadoresEscolhidos.includes(tag)}
                onCheckedChange={() => alternaEtiqueta(tag)}
                onSelect={(e) => e.preventDefault()}
              >
                <PontoDaEtiqueta tag={tag} className="mr-2" />
                {tag}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {meio}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              ativo={!!filters.owner && filters.owner !== "any"}
              className="font-normal"
            >
              {ownerLabel}
              <CaretDown size={16} aria-hidden className="ml-1.5 text-text-muted" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{t("Responsável")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onChange({ ...filters, owner: "any" })}>
              {t("Todos")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onChange({ ...filters, owner: "unassigned" })}>
              {t("Sem responsável")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onChange({ ...filters, owner: user.id })}>
              {t("Eu")}
            </DropdownMenuItem>
            {/*
              Humanos e agentes numa lista SÓ, ordenados juntos por nome. Não existe
              separador entre eles: separador agrupa, e agrupar comunica "as pessoas,
              e depois também os bots" — segregação por posição, que é a mesma ideia
              do badge "AI" colorido que o contrato de UI proíbe. Quem distingue é o
              avatar (disco preenchido = humano, círculo vazado com anel = agente),
              reusando o OwnerBadge do card para os dois não divergirem.
              O separador ACIMA (linha do "Eu") fica: ele divide as opções meta
              (Todos / Sem responsável / Eu) das pessoas, e ali agrupar está certo.
            */}
            {assignees.length > 0 && (
              <>
                <DropdownMenuSeparator />
                {assignees.map((a) => (
                  <DropdownMenuItem key={a.key} onClick={() => onChange({ ...filters, owner: a.owner })}>
                    <OwnerBadge
                      ownerKind={a.kind}
                      ownerName={a.name}
                      agentVersion={a.version}
                    />
                  </DropdownMenuItem>
                ))}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              ativo={!!filters.status && filters.status !== "open"}
              aria-label={`${t("Status")}: ${statusLabel}`}
              className="font-normal"
            >
              {statusLabel}
              <CaretDown size={16} aria-hidden className="ml-1.5 text-text-muted" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {STATUS_OPTIONS.map((o) => (
              <DropdownMenuItem
                key={o.value}
                onClick={() => onChange({ ...filters, status: o.value })}
              >
                {t(o.label)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>


        {/* Sempre à vista, como no protótipo (o `.fbar` termina em "Limpar filtros"). */}
        {!emFolha && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchInput("");
              onChange({ status: "open" });
            }}
          >
            {t("Limpar filtros")}
          </Button>
        )}
        {depois}
      </div>
      <div className={cn("flex flex-wrap items-center gap-2", emFolha && "order-1 px-3")}>
        {/* A busca do protótipo (`.search`): lupa à esquerda, fundo da
            superfície 2, sem contorno até o passar do mouse. */}
        <div className={cn("relative min-w-[200px] flex-1", emFolha && "hidden")}>
          <MagnifyingGlass
            size={16}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted"
          />
          <Input
            type="search"
            placeholder={t("Buscar por título…")}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-10 w-full border-transparent bg-surface-elevated pl-9 hover:border-border-strong"
          />
        </div>
        {/* Os chips do protótipo (`.chips-row`): Meus, Atrasados (com o número),
            Com IA e Mais filtros (motivo e categoria da perda). */}
        <div
          className={cn(
            "flex items-center gap-2",
            emFolha
              ? "flex-wrap"
              : "max-lg:-mx-4 max-lg:w-[calc(100%+2rem)] max-lg:overflow-x-auto max-lg:px-4 lg:flex-wrap",
          )}
          role="group"
          aria-label={t("Filtros")}
        >
          <button
            type="button"
            aria-pressed={meus}
            data-testid="chip-meus"
            onClick={() => onChange({ ...filters, owner: meus ? undefined : user.id })}
            className={cn(CHIP, meus ? CHIP_LIGADO : CHIP_DESLIGADO)}
          >
            {t("Meus")}
          </button>
          <button
            type="button"
            aria-pressed={!!filters.overdueOnly}
            data-testid="chip-atrasados"
            onClick={() => onChange({ ...filters, overdueOnly: !filters.overdueOnly })}
            className={cn(CHIP, filters.overdueOnly ? CHIP_LIGADO : CHIP_DESLIGADO)}
          >
            {t("Atrasados")}
            <span
              className={cn(
                "inline-grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] leading-[18px] font-semibold tabular-nums",
                filters.overdueOnly ? "bg-surface/20" : "bg-surface-elevated text-text-muted",
              )}
            >
              {atrasados}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={!!filters.iaOnly}
            data-testid="chip-com-ia"
            onClick={() => onChange({ ...filters, iaOnly: !filters.iaOnly || undefined })}
            className={cn(CHIP, filters.iaOnly ? CHIP_LIGADO : CHIP_DESLIGADO)}
          >
            {t("Com IA")}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="chip-mais-filtros"
                className={cn(
                  CHIP,
                  filters.lostReason || filters.lostCategory ? CHIP_LIGADO : CHIP_DESLIGADO,
                )}
              >
                <Funnel size={14} aria-hidden />
                {t("Mais filtros")}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-[60vh] overflow-y-auto">
              <DropdownMenuLabel>{t("Motivo de perda")}</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => onChange({ ...filters, lostReason: undefined })}>
                {t("Todos")}
              </DropdownMenuItem>
              {motivosPerdidos.map((motivo) => (
                <DropdownMenuCheckboxItem
                  key={motivo}
                  checked={filters.lostReason === motivo}
                  // Motivo só existe em negócio perdido: escolher um leva o status junto.
                  onCheckedChange={() => onChange({ ...filters, status: "lost", lostReason: motivo })}
                >
                  {rotuloDoMotivo(motivo)}
                </DropdownMenuCheckboxItem>
              ))}
              {categoriasPerdidas.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>{t("Categoria do motivo de perda")}</DropdownMenuLabel>
                  <DropdownMenuItem
                    onClick={() => onChange({ ...filters, lostCategory: undefined })}
                  >
                    {t("Todas")}
                  </DropdownMenuItem>
                  {categoriasPerdidas.map((categoria) => (
                    <DropdownMenuCheckboxItem
                      key={categoria}
                      checked={filters.lostCategory === categoria}
                      onCheckedChange={() =>
                        onChange({ ...filters, status: "lost", lostCategory: categoria })
                      }
                    >
                      {categoria === SEM_CATEGORIA ? t("Sem categoria") : categoria}
                    </DropdownMenuCheckboxItem>
                  ))}
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
