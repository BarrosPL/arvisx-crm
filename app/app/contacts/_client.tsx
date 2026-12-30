"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useT } from "@/hooks/i18n/useT";
import {
  Plus,
  DotsThree,
  MagnifyingGlass,
  UploadSimple,
  UsersThree,
  ArrowsClockwise,
  Tag,
  CaretDown,
  DownloadSimple,
} from "@/lib/ui/icons";
import { useContactDuplicates } from "@/hooks/contacts/useContactDuplicates";
import { Input } from "@/components/ui/input";
import { PaginacaoPorCursor } from "@/components/ui/paginacao-por-cursor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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
import { useContactList } from "@/hooks/contacts/useContactList";
import { useBulkContacts, type AcaoEmLoteDeContatos } from "@/hooks/contacts/useBulkContacts";
import { useSelecaoEmLote } from "@/hooks/contacts/useSelecaoEmLote";
import { ContactsTable } from "@/components/contacts/ContactsTable";
import { BarraDeContatosEmLote } from "@/components/contacts/BarraDeContatosEmLote";
import { PontoDaEtiqueta } from "@/components/tags/PontoDaEtiqueta";
import { NewContactDialog } from "@/components/contacts/NewContactDialog";
import { ImportContactsDialog } from "@/components/contacts/ImportContactsDialog";
import { ImportWhatsAppLabelsDialog } from "@/components/contacts/ImportWhatsAppLabelsDialog";
import { SyncPhoneContactsDialog } from "@/components/contacts/SyncPhoneContactsDialog";
import { TAG_DE_CLIENTE } from "@/lib/contacts/cliente";
import { queryDaExportacao, type FormatoDeExport } from "@/lib/contacts/exportar";
import { roleAtLeast } from "@/lib/auth/types";
import { ORIGEM_AGENDA_DO_CELULAR } from "@/lib/leads/origem-do-contato";
import { type ModoDeEtiqueta } from "@/lib/inbox/marcador-da-conversa";
import { useActiveOrg, usePermission, useUser } from "@/hooks/auth/AuthProvider";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { EmptyContacts } from "@/components/empty";
import type { ContactOrderBy } from "@/lib/schemas/contacts";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO, PontoDoBotao } from "@/components/shell/AcoesDoTopo";
import { BotaoFlutuante } from "@/components/shell/BotaoFlutuante";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Folha, GrupoDaFolha, OpcaoDaFolha } from "@/components/crm-celular/Folha";
import { IconeDoCelular } from "@/components/crm-celular/icones";
import { SegmentoDosContatos } from "@/components/crm-celular/SegmentoDosContatos";
import { cn } from "@/lib/utils";

const SOURCE_OPTIONS = [
  { value: undefined, label: "Todas as origens" },
  { value: "manual", label: "Manual" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "site", label: "Site (landing page)" },
  { value: "nuvemshop", label: "Nuvemshop" },
  { value: "import_csv", label: "Importado (CSV)" },
  { value: ORIGEM_AGENDA_DO_CELULAR, label: "Agenda do celular" },
  // Os dois valores que a atribuição de anúncio grava em `contacts.source`
  // (`PlataformaDeAnuncio` em lib/leads/atribuicao-de-anuncio.ts). Sem eles, o
  // contato que veio de um clique em anúncio existe no banco e não é
  // alcançável por nenhum filtro desta tela. O handler aceita qualquer valor
  // (`_handler.ts:167` faz `eq("source", q.source)`), então a lista é a única
  // porta — e ela estava incompleta desde que a atribuição passou a existir.
  { value: "meta_ads", label: "Anúncio da Meta" },
  { value: "google_ads", label: "Anúncio do Google" },
];

const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

export function ContactsListClient() {
  const t = useT();
  // O número do "Duplicados (N)" do protótipo: os grupos que a varredura acha.
  const duplicados = useContactDuplicates(true);
  const nDuplicados = duplicados.data?.data.length;
  const orgAtiva = useActiveOrg();
  const usuario = useUser();
  const clientesLigado = orgAtiva?.cliente_pela_agenda === true;
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  // VÁRIAS etiquetas com E/OU (#1274). O estado é a LISTA, e uma etiqueta só é
  // a lista de um — o que faz "nenhuma escolha" e "vip escolhida" passarem pelo
  // mesmo caminho, e impede a segunda forma de nascer daqui.
  const [tags, setTags] = useState<string[]>([]);
  const [opcoesDaSelecao, setOpcoesDaSelecao] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<ModoDeEtiqueta | undefined>(undefined);
  const [source, setSource] = useState<string | undefined>(undefined);
  // Responsável: `undefined` = todos, `ninguem` = sem responsável, senão o id.
  const [responsavel, setResponsavel] = useState<string | undefined>(undefined);
  // Só pessoais (spec 21, etapa 15 — filtro "Pessoais"): ligado lista SÓ
  // pessoais (`?pessoais=true`, etapa 13); desligado é o padrão que exclui.
  const [soPessoais, setSoPessoais] = useState(false);
  const [orderBy, setOrderBy] = useState<ContactOrderBy>("last_activity_at");
  const [orderDir, setOrderDir] = useState<"asc" | "desc">("desc");
  const [limit, setLimit] = useState<number>(20);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [importEtiquetasOpen, setImportEtiquetasOpen] = useState(false);
  // O desenho do celular (protótipo `mobile-novo`, `#/contatos`): só abaixo de
  // `lg`; no computador e nos testes de unidade, a tela de sempre.
  const celular = useTelaDeCelular();
  const [folhaDoCelular, setFolhaDoCelular] = useState<null | "mais" | "filtros">(null);
  const [modoSelecao, setModoSelecao] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filters = useMemo(
    () => ({
      search,
      tag: tags.length > 0 ? tags : undefined,
      tagMode,
      source,
      responsavel,
      pessoais: soPessoais || undefined,
      order_by: orderBy,
      order_dir: orderDir,
      limit,
    }),
    [search, tags, tagMode, source, responsavel, soPessoais, orderBy, orderDir, limit],
  );
  const chaveDoFiltro = JSON.stringify(filters);
  const [chaveDaPagina, setChaveDaPagina] = useState(chaveDoFiltro);
  const [pagina, setPagina] = useState(1);
  const chaveAtual = useRef(chaveDoFiltro);
  useEffect(() => {
    chaveAtual.current = chaveDoFiltro;
  }, [chaveDoFiltro]);
  if (chaveDaPagina !== chaveDoFiltro) {
    setChaveDaPagina(chaveDoFiltro);
    setPagina(1);
  }
  const q = useContactList(filters);

  // LOTE (#2484, fatia F3): a seleção múltipla e a barra de ações dos contatos.
  // O portão de tela é o MESMO piso da edição individual (`contact.update` —
  // agent+); quem só lê nem vê a barra. (A rota ainda valida por conta própria:
  // este portão é de tela, a fonte da regra é a API.)
  const podeAgirEmLote = usePermission("contact.update");
  const podeMudarResponsavel = usePermission("contact.carteira");
  // O filtro é de Atendente para cima, a mesma régua da carteira.
  const { data: membros } = useAssignableMembers(podeAgirEmLote);
  const colegas = (membros ?? []).filter((m) => m.user_id !== usuario.id);
  const escolhido = colegas.find((m) => m.user_id === responsavel);
  const rotuloDoResponsavel = !responsavel
    ? t("Todos")
    : responsavel === usuario.id
      ? t("Meus")
      : responsavel === "ninguem"
        ? t("Sem responsável")
        : escolhido
          ? rotuloDoMembro(escolhido, t)
          : "";
  const selecao = useSelecaoEmLote();
  const lote = useBulkContacts();

  const rodarLote = useCallback(
    (args: AcaoEmLoteDeContatos) => {
      const ids = Array.from(selecao.selecionados);
      if (ids.length === 0) return;
      lote.mutate(
        { ids, ...args },
        {
          // A seleção é limpa depois do lote, aconteça o que acontecer: manter
          // marcados os contatos recusados (de outra organização, inexistentes)
          // deixaria a barra no lugar mensageando um lote que não existe mais.
          onSuccess: () => selecao.limpar(),
        },
      );
    },
    [lote, selecao],
  );

  const allContacts = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);

  // Cada página é a resposta de um cursor. As páginas já visitadas ficam no
  // cache; o número total não é conhecido e não deve ser inventado.
  const contatosVisiveis = q.data?.pages[pagina - 1]?.data ?? [];
  const paginasCarregadas = q.data?.pages.length ?? 0;
  const temProxima = pagina < paginasCarregadas || Boolean(q.hasNextPage);
  const irParaProxima = async () => {
    if (pagina < paginasCarregadas) {
      setPagina(pagina + 1);
      return;
    }
    const chaveAntes = chaveDoFiltro;
    const resultado = await q.fetchNextPage();
    if (chaveAtual.current === chaveAntes && (resultado.data?.pages.length ?? 0) > pagina) {
      setPagina(pagina + 1);
    }
  };

  const tagsDosContatos = useMemo(() => {
    // The first tag can hide every contact carrying the second tag in an OR filter.
    const set = new Set(opcoesDaSelecao);
    for (const c of allContacts) for (const tag of c.tags) set.add(tag);
    return Array.from(set);
  }, [allContacts, opcoesDaSelecao]);

  const tagOptions = useMemo(() => {
    const set = new Set([...tagsDosContatos, ...tags]);
    // `cliente` na lista mesmo que nenhum contato da página carregada a tenha —
    // COM A REGRA LIGADA. As demais opções saem do que já foi paginado — o que
    // basta para etiqueta que a equipe criou e usa em bloco, e falha justamente
    // para esta, que o sistema escreve sozinho e cujo primeiro uso é "filtrar
    // quem já é cliente" numa base grande, onde a primeira página pode não ter
    // nenhum. Desligada, a opção fixa ofereceria um filtro de uma regra que não
    // roda; quem já tem a etiqueta continua aparecendo pela linha de cima.
    if (clientesLigado) set.add(TAG_DE_CLIENTE);
    return Array.from(set).sort();
  }, [tagsDosContatos, tags, clientesLigado]);

  const handleSort = useCallback(
    (column: ContactOrderBy) => {
      if (column === orderBy) {
        setOrderDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setOrderBy(column);
        setOrderDir(column === "display_name" ? "asc" : "desc");
      }
    },
    [orderBy],
  );

  // O MESMO gate da rota (`requireRole("manager")`): um botão que só devolve
  // 403 é armadilha — quem tem papel de leitura nem vê a porta.
  const podeExportar = roleAtLeast(orgAtiva?.role, "manager");

  /**
   * Exportar é exportar o QUE A TELA ESTÁ MOSTRANDO: os mesmos filtros da lista
   * viajam na query (busca, etiquetas em E/OU, origem, pessoais), sem `cursor`
   * nem `limit` — o arquivo é o conjunto filtrado inteiro, não a página que a
   * pessoa rolou até aqui.
   */
  const exportar = useCallback(
    (formato: FormatoDeExport) => {
      const qs = queryDaExportacao(formato, {
        search,
        tags,
        tagMode,
        source,
        responsavel,
        pessoais: soPessoais,
        order_by: orderBy,
        order_dir: orderDir,
      });
      // `Content-Disposition: attachment` na resposta faz o navegador baixar,
      // não navegar — o mesmo gesto do "Exportar CSV" da tela de auditoria.
      window.location.href = `/api/v1/contacts/export?${qs}`;
    },
    [search, tags, tagMode, source, responsavel, soPessoais, orderBy, orderDir],
  );

  /**
   * Salvar na agenda do celular os contatos MARCADOS (#5011).
   *
   * `POST` com os ids no corpo, e não um link com filtros como o export: a
   * seleção passa de 30 UUIDs e não cabe numa URL. A resposta é o `.vcf`, que
   * vira download pelo mesmo gesto do export — o celular, ao abrir o arquivo,
   * oferece salvar na agenda com o nome que o CRM deu ao contato.
   */
  const salvarNaAgendaDoCelular = useCallback(async () => {
    const ids = Array.from(selecao.selecionados);
    if (ids.length === 0) return;
    const falhou = t("Não foi possível preparar os contatos para a agenda do celular.");
    try {
      const resposta = await fetch("/api/v1/contacts/para-a-agenda-do-celular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!resposta.ok) {
        const corpo = (await resposta.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        toast.error(corpo?.error?.message ?? falhou);
        return;
      }
      const arquivo = await resposta.blob();
      const disposicao = resposta.headers.get("Content-Disposition") ?? "";
      const nome = /filename="([^"]+)"/.exec(disposicao)?.[1] ?? "contatos.vcf";
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement("a");
      link.href = url;
      link.download = nome;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(falhou);
    }
  }, [selecao.selecionados, t]);

  const dialogos = (
    <>
      <NewContactDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ImportContactsDialog open={importOpen} onOpenChange={setImportOpen} />
      <SyncPhoneContactsDialog open={syncOpen} onOpenChange={setSyncOpen} />
      <ImportWhatsAppLabelsDialog open={importEtiquetasOpen} onOpenChange={setImportEtiquetasOpen} />
    </>
  );

  const limparFiltros = () => {
    setSearchInput("");
    setSearch("");
    setTags([]);
    setOpcoesDaSelecao([]);
    setTagMode(undefined);
    setSource(undefined);
    setSoPessoais(false);
  };

  if (celular) {
    const filtroLigado =
      tags.length > 0 || tagMode === "ou" || soPessoais || source !== undefined || limit !== 25;
    const fecharFolha = (aberta: boolean) => {
      if (!aberta) setFolhaDoCelular(null);
    };
    const sairDaSelecao = () => {
      selecao.limpar();
      setModoSelecao(false);
    };
    const idsVisiveis = allContacts.map((c) => c.id);
    const todosMarcados =
      idsVisiveis.length > 0 && idsVisiveis.every((id) => selecao.selecionados.has(id));
    const ROTULO_DO_CAMPO = "text-[14px] font-medium text-text-muted";
    const SELECT_DA_FOLHA =
      "h-12 w-full rounded-[12px] border border-border-control bg-surface px-3.5 text-base text-text";
    return (
      <div className="flex flex-col gap-3.5" data-testid="contatos-no-celular">
        <header className="-mt-1">
          {/* O título vai para o cabeçalho da casca (o primeiro <h1>). */}
          <h1 className="text-2xl font-semibold tracking-tight">{t("Contatos")}</h1>
          <p className="text-[14px] text-text-muted">{t("Busque, filtre e gerencie contatos")}</p>
          <AcoesDoTopo>
            {podeAgirEmLote && (
              <button
                type="button"
                className={CLASSE_DO_BOTAO_DO_TOPO}
                aria-label={t("Selecionar contatos")}
                aria-pressed={modoSelecao}
                data-testid="selecionar-contatos-no-celular"
                onClick={() => (modoSelecao ? sairDaSelecao() : setModoSelecao(true))}
              >
                <IconeDoMenu nome="checks" />
              </button>
            )}
            <button
              type="button"
              className={CLASSE_DO_BOTAO_DO_TOPO}
              aria-label={t("Mais ações de contatos")}
              data-testid="contatos-mais-acoes"
              onClick={() => setFolhaDoCelular("mais")}
            >
              <IconeDoMenu nome="more" />
            </button>
          </AcoesDoTopo>
        </header>

        <SegmentoDosContatos atual="contatos" />

        <div className="flex items-center gap-1.5">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-[12px] bg-surface-elevated px-3.5 text-text-subtle">
            <IconeDoMenu nome="search" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("Buscar por nome, email ou telefone…")}
              aria-label={t("Buscar por nome, email ou telefone…")}
              className="min-w-0 flex-1 bg-transparent text-base text-text outline-hidden placeholder:text-text-subtle"
            />
          </label>
          <button
            type="button"
            className={CLASSE_DO_BOTAO_DO_TOPO}
            aria-label={t("Filtrar contatos")}
            data-testid="filtrar-contatos-no-celular"
            onClick={() => setFolhaDoCelular("filtros")}
          >
            <IconeDoCelular nome="filter" />
            {filtroLigado && <PontoDoBotao />}
          </button>
        </div>

        {q.isLoading ? (
          <div className="flex flex-col gap-2.5" aria-label={t("Carregando contatos")}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-[120px] w-full rounded-[16px]" />
            ))}
          </div>
        ) : q.isError ? (
          <Card className="p-6 text-center">
            <p className="text-sm text-error-fg">{t("Erro ao carregar contatos.")}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => q.refetch()}>
              {t("Tentar novamente")}
            </Button>
          </Card>
        ) : allContacts.length === 0 ? (
          <Card className="p-2">
            <EmptyContacts />
          </Card>
        ) : (
          <>
            <ContactsTable
              celular
              modoSelecao={modoSelecao && podeAgirEmLote}
              contacts={allContacts}
              orderBy={orderBy}
              orderDir={orderDir}
              onSort={handleSort}
              selecionados={podeAgirEmLote ? selecao.selecionados : undefined}
              onAlternarSelecao={podeAgirEmLote ? selecao.alternar : undefined}
            />
            <div className="flex items-center gap-3">
              {q.hasNextPage && (
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => q.fetchNextPage()}
                  disabled={q.isFetchingNextPage}
                >
                  {q.isFetchingNextPage ? t("Carregando…") : t("Carregar mais")}
                </Button>
              )}
              <p className="text-[14px] text-text-muted">
                {allContacts.length} {allContacts.length === 1 ? t("contato") : t("contatos")}
                {q.hasNextPage ? ` ${t("carregados — há mais resultados")}` : ""}
              </p>
            </div>
          </>
        )}

        {/* Espaço para a barra de lote não cobrir o último cartão. */}
        {modoSelecao && <div aria-hidden className="h-28" />}

        {podeAgirEmLote && modoSelecao && (
          <BarraDeContatosEmLote
            celular
            quantidade={selecao.quantidade}
            pendente={lote.isPending}
            todosMarcados={todosMarcados}
            onAlternarTodos={() =>
              todosMarcados ? selecao.limpar() : selecao.selecionarTodos(idsVisiveis)
            }
            onAdicionarEtiqueta={(tag) => rodarLote({ action: "tag", op: "add", tag })}
            onRemoverEtiqueta={(tag) => rodarLote({ action: "tag", op: "remove", tag })}
            onMudarResponsavel={
              podeMudarResponsavel
                ? (donoUserId) =>
                    rodarLote({ action: "carteira", dono_user_id: donoUserId, origem: "manual" })
                : undefined
            }
            onPreencherCampo={(chave, valor) => rodarLote({ action: "custom-field", chave, valor })}
            onSalvarNaAgenda={podeExportar ? () => void salvarNaAgendaDoCelular() : undefined}
            onLimpar={sairDaSelecao}
          />
        )}

        {!modoSelecao && (
          <BotaoFlutuante
            rotulo={t("Novo contato")}
            onClick={() => setCreateOpen(true)}
            data-testid="novo-contato-no-celular"
          />
        )}

        <Folha aberta={folhaDoCelular === "mais"} aoMudar={fecharFolha} titulo={t("Contatos")}>
          <OpcaoDaFolha
            icone={<IconeDoMenu nome="users" />}
            rotulo={
              typeof nDuplicados === "number" && nDuplicados > 0
                ? `${t("Duplicados")} (${nDuplicados})`
                : t("Duplicados")
            }
            detalhe={t("A mesma pessoa cadastrada duas vezes")}
            href="/app/contacts/duplicados"
            testid="duplicados-abrir"
          />
          <OpcaoDaFolha
            icone={<IconeDoMenu nome="upload" />}
            rotulo={t("Importar CSV")}
            aoTocar={() => {
              setFolhaDoCelular(null);
              setImportOpen(true);
            }}
          />
          <OpcaoDaFolha
            icone={<IconeDoMenu nome="mobile" />}
            rotulo={t("Sincronizar agenda")}
            detalhe={t("Agenda do celular")}
            aoTocar={() => {
              setFolhaDoCelular(null);
              setSyncOpen(true);
            }}
          />
          <OpcaoDaFolha
            icone={<IconeDoMenu nome="tag" />}
            rotulo={t("Importar etiquetas do WhatsApp")}
            aoTocar={() => {
              setFolhaDoCelular(null);
              setImportEtiquetasOpen(true);
            }}
          />
          {podeExportar && (
            <>
              <GrupoDaFolha>{t("Exportar")}</GrupoDaFolha>
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="download" />}
                rotulo={t("Exportar CSV")}
                aoTocar={() => {
                  setFolhaDoCelular(null);
                  exportar("csv");
                }}
              />
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="download" />}
                rotulo={t("Exportar vCard")}
                aoTocar={() => {
                  setFolhaDoCelular(null);
                  exportar("vcf");
                }}
              />
            </>
          )}
        </Folha>

        <Folha
          aberta={folhaDoCelular === "filtros"}
          aoMudar={fecharFolha}
          titulo={t("Filtrar contatos")}
          testid="folha-filtrar-contatos"
          rodape={
            <>
              <Button variant="outline" onClick={limparFiltros}>
                {t("Limpar filtros")}
              </Button>
              <Button variant="primary" onClick={() => setFolhaDoCelular(null)}>
                {t("Aplicar filtros")}
              </Button>
            </>
          }
        >
          <div className="grid gap-4 px-3 pb-2">
            <div className="grid gap-1.5">
              <span className={ROTULO_DO_CAMPO}>{t("Etiquetas")}</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={tagOptions.length === 0}
                    className={cn(SELECT_DA_FOLHA, "flex items-center justify-between text-left disabled:opacity-60")}
                  >
                    <span className="truncate">
                      {tags.length === 0
                        ? `${t("Tag")}: ${t("todas")}`
                        : tags.length === 1
                          ? `${t("Tag")}: ${tags[0]}`
                          : `${t("Tag")}: ${tags[0]} +${tags.length - 1}`}
                    </span>
                    <CaretDown size={16} aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
                  <DropdownMenuItem
                    onClick={() => {
                      setTags([]);
                      setOpcoesDaSelecao([]);
                    }}
                  >
                    {t("Todas")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {tagOptions.map((tagOption) => (
                    <DropdownMenuCheckboxItem
                      key={tagOption}
                      className="min-h-11"
                      checked={tags.includes(tagOption)}
                      onCheckedChange={() => {
                        const proximas = tags.includes(tagOption)
                          ? tags.filter((et) => et !== tagOption)
                          : [...tags, tagOption];
                        setTags(proximas);
                        setOpcoesDaSelecao(proximas.length > 0 ? tagsDosContatos : []);
                      }}
                      onSelect={(e) => e.preventDefault()}
                    >
                      <PontoDaEtiqueta tag={tagOption} className="mr-2" />
                      {tagOption}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="grid gap-1.5">
              <span className={ROTULO_DO_CAMPO}>{t("Combinar")}</span>
              <div
                role="radiogroup"
                aria-label={t("Combinar etiquetas")}
                className="grid grid-cols-2 gap-0.5 rounded-[12px] bg-surface-elevated p-[3px]"
              >
                {(["e", "ou"] as const).map((modo) => {
                  const ligado = modo === "ou" ? tagMode === "ou" : tagMode !== "ou";
                  return (
                    <button
                      key={modo}
                      type="button"
                      role="radio"
                      aria-checked={ligado}
                      onClick={() => setTagMode(modo === "ou" ? "ou" : undefined)}
                      className={cn(
                        "min-h-10 rounded-[9px] text-[14.5px] font-semibold",
                        ligado ? "bg-surface text-text shadow-sm" : "text-text-muted",
                      )}
                    >
                      {modo === "ou" ? t("Qualquer uma (OU)") : t("Todas (E)")}
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="flex min-h-12 items-center gap-3 rounded-[12px] border border-border px-3.5 text-base text-text">
              <input
                type="checkbox"
                data-testid="filtro-pessoais"
                checked={soPessoais}
                onChange={(e) => setSoPessoais(e.target.checked)}
                className="h-5 w-5 accent-accent"
              />
              {t("Pessoais")}
            </label>
            <label className="grid gap-1.5">
              <span className={ROTULO_DO_CAMPO}>{t("Itens por página")}</span>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className={SELECT_DA_FOLHA}
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} {t("por página")}
                  </option>
                ))}
              </select>
            </label>
            {/* A Origem mora no "⋯" do computador; no celular o protótipo não a
                mostra, e ela fica aqui com os outros filtros para não sumir. */}
            <label className="grid gap-1.5">
              <span className={ROTULO_DO_CAMPO}>{t("Origem")}</span>
              <select
                value={source ?? ""}
                onChange={(e) => setSource(e.target.value || undefined)}
                className={SELECT_DA_FOLHA}
              >
                {SOURCE_OPTIONS.map((o) => (
                  <option key={o.label} value={o.value ?? ""}>
                    {t(o.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Folha>

        {dialogos}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 lg:flex-nowrap">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{t("Contatos")}</h1>
          {/* O subtítulo da versão final do protótipo (`completo-nucleo.js`). */}
          <p className="mt-1 text-base text-text-muted">
            {t("Busque, filtre e gerencie contatos.")}
          </p>
        </div>
        {/*
          A estrutura é a da main (o "Importar CSV" do PR #313). Os botões
          QUEBRAM linha em vez de passar da tela: o `whitespace-nowrap` do
          Button impede o rótulo de comprimir, e sem `flex-wrap` a fila
          estourava em 390px (medido: "Novo contato" em 446–585). O `shrink-0`
          do PR #267 saiu por outro motivo: com o header em linha (sm+), ele
          esmagava o título até largura 0. O `flex-wrap` do header faz o mesmo
          um nível acima: quando título e botões não cabem lado a lado, os
          botões descem de linha e o título não é espremido. Onde cabem
          (1280px), nada muda.
        */}
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
          {/*
            A porta do recurso de duplicados fica AQUI, na tela que já existe, e
            não num item de menu novo: quem descobre que tem contato repetido
            descobre olhando a lista, e a barra lateral não precisa crescer para
            um trabalho que se faz de vez em quando.
          */}
          {/* Fidelidade: o protótipo abre a PÁGINA `#/contatos/duplicados`. */}
          <Button asChild variant="outline" data-testid="duplicados-abrir">
            <Link href="/app/contacts/duplicados">
            <UsersThree size={16} weight="bold" aria-hidden />
            <span>{t("Duplicados")}</span>
            {/* `chip__count` do protótipo: os grupos que a varredura acha. */}
            {typeof nDuplicados === "number" && nDuplicados > 0 && (
              <span className="rounded-full bg-surface-elevated px-1.5 text-xs font-semibold text-text-muted tabular-nums">
                {nDuplicados}
              </span>
            )}
            </Link>
          </Button>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <UploadSimple size={16} weight="bold" aria-hidden />
            <span>{t("Importar CSV")}</span>
          </Button>
          {/*
            O lado de cá do mesmo gesto (#2736): a base que a equipe já tem
            mora na agenda do celular pareado, e ela não passa por CSV nenhum.
            Colado ao "Importar CSV" de propósito — os dois são "trazer base de
            fora", e separá-los em cantos diferentes da tela faria cada um
            parecer um recurso que o outro não é.
          */}
          <Button variant="outline" onClick={() => setSyncOpen(true)}>
            <ArrowsClockwise size={16} weight="bold" aria-hidden />
            <span>{t("Sincronizar agenda")}</span>
          </Button>
          {/*
            A porta de VOLTA do mesmo dado: importar sem exportar deixava o CRM
            como saída única (SSH + psql), e o celular nem importa CSV — importa
            vCard. Os dois formatos moram num menu porque são dois arquivos
            diferentes para dois destinos diferentes, e um botão por formato
            dobraria a largura do header numa tela de 390px.
          */}
          {/* Fidelidade: o "⋯" do protótipo, logo antes de "Novo contato". Moram
              nele Exportar (CSV/vCard), Importar etiquetas do WhatsApp (#5296)
              e o filtro de Origem, que o protótipo não mostra na barra. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("Mais ações de contatos")}
                title={t("Mais ações de contatos")}
                data-testid="contatos-mais-acoes"
              >
                <DotsThree size={20} weight="bold" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {podeExportar && (
                <>
                  <DropdownMenuItem onClick={() => exportar("csv")}>
                    <DownloadSimple size={16} aria-hidden />
                    {t("Exportar CSV")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportar("vcf")}>
                    <DownloadSimple size={16} aria-hidden />
                    {t("Exportar vCard")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={() => setImportEtiquetasOpen(true)}>
                <Tag size={16} aria-hidden />
                {t("Importar etiquetas do WhatsApp")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t("Origem")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={source ?? ""}
                onValueChange={(v) => setSource((v || undefined) as typeof source)}
              >
                {SOURCE_OPTIONS.map((s) => (
                  <DropdownMenuRadioItem key={s.label} value={s.value ?? ""}>
                    {t(s.label)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus size={16} weight="bold" aria-hidden />
            <span>{t("Novo contato")}</span>
          </Button>
        </div>
      </header>

      {/* A barra de filtros do protótipo (`.toolbar`): sem moldura, a busca
          com fundo da superfície 2 e "Limpar filtros" no fim da linha. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[360px]">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <Input
            type="search"
            placeholder={t("Buscar por nome, email ou telefone…")}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-10 w-full border-transparent bg-surface-elevated pl-9 hover:border-border-strong"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" ativo={tags.length > 0} disabled={tagOptions.length === 0}>
              {tags[0] ? <PontoDaEtiqueta tag={tags[0]} className="mr-2" /> : null}
              {/* Resumo, e não a lista inteira: o gatilho tem a largura do filtro de
                  origem ao lado. Uma etiqueta mostra o nome; duas mostram a
                  primeira e o resto em contagem. */}
              {tags.length === 0
                ? `${t("Tag")}: ${t("todas")}`
                : tags.length === 1
                  ? `${t("Tag")}: ${tags[0]}`
                  : `${t("Tag")}: ${tags[0]} +${tags.length - 1}`}
              <CaretDown size={14} aria-hidden className="ml-1" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{t("Tag")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                setTags([]);
                setOpcoesDaSelecao([]);
                setTagMode(undefined);
              }}
            >
              {t("Todas")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {/* `DropdownMenuCheckboxItem` marca e NAO fecha o menu — e o
                `onSelect` com `preventDefault` trava esse comportamento, porque
                o item de checkbox fecha por padrao. Sem isso, escolher a segunda
                etiqueta exigiria reabrir o menu. */}
            {tagOptions.map((tagOption) => (
              <DropdownMenuCheckboxItem
                key={tagOption}
                checked={tags.includes(tagOption)}
                onCheckedChange={() => {
                  const escolhida = tags.includes(tagOption);
                  const proximas = escolhida
                    ? tags.filter((et) => et !== tagOption)
                    : [...tags, tagOption];
                  setTags(proximas);
                  setOpcoesDaSelecao(proximas.length > 0 ? tagsDosContatos : []);
                  // O modo so faz sentido com DUAS: com uma so ele nao muda o
                  // resultado, e o `&modo=ou` na URL seria ruido.
                  // O "Combinar" fica à vista (protótipo): a escolha dele se mantém.
                }}
                onSelect={(e) => e.preventDefault()}
              >
                <PontoDaEtiqueta tag={tagOption} className="mr-2" />
                {tagOption}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* "Combinar" do protótipo, sempre à vista: E/OU entre as etiquetas. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" aria-label={t("Combinar etiquetas")}>
              {tagMode === "ou" ? t("Qualquer uma (OU)") : t("Todas (E)")}
              <CaretDown size={14} aria-hidden className="ml-1" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup
              value={tagMode === "ou" ? "ou" : "e"}
              onValueChange={(modo) => setTagMode(modo === "ou" ? "ou" : undefined)}
            >
              <DropdownMenuRadioItem value="e">{t("Todas (E)")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="ou">{t("Qualquer uma (OU)")}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {podeAgirEmLote && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" ativo={!!responsavel} data-testid="filtro-responsavel">
              {/* Sem filtro, o rótulo é curto: no celular o longo abria mais uma linha. */}
              {responsavel ? `${t("Responsável")}: ${rotuloDoResponsavel}` : t("Responsável")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup
              value={responsavel ?? "todos"}
              onValueChange={(v) => setResponsavel(v === "todos" ? undefined : v)}
            >
              <DropdownMenuRadioItem value="todos">{t("Todos")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value={usuario.id}>{t("Meus")}</DropdownMenuRadioItem>
              {colegas.map((m) => (
                <DropdownMenuRadioItem key={m.user_id} value={m.user_id}>
                  {rotuloDoMembro(m, t)}
                </DropdownMenuRadioItem>
              ))}
              <DropdownMenuRadioItem value="ninguem">{t("Sem responsável")}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        )}

        {/* Só pessoais: o filtro que acha quem saiu da operação — e a porta do
            desmarcar em lote mental (abre a ficha e desmarca um a um). O
            `data-testid` é contrato do e2e da spec. */}
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 px-1 text-sm text-text">
          <input
            type="checkbox"
            data-testid="filtro-pessoais"
            checked={soPessoais}
            onChange={(e) => setSoPessoais(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          {t("Pessoais")}
        </label>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              {limit} {t("por página")}
              <CaretDown size={14} aria-hidden className="ml-1" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{t("Itens por página")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {PAGE_SIZE_OPTIONS.map((n) => (
              <DropdownMenuItem key={n} onClick={() => setLimit(n)}>
                {n}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Sempre à vista, no fim da linha, como no protótipo. */}
        {(
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => {
              setSearchInput("");
              setSearch("");
              setTags([]);
              setOpcoesDaSelecao([]);
              setTagMode(undefined);
              setSource(undefined);
              setResponsavel(undefined);
              setSoPessoais(false);
            }}
          >
            {t("Limpar filtros")}
          </Button>
        )}
      </div>

      {podeAgirEmLote && (
        <BarraDeContatosEmLote
          quantidade={selecao.quantidade}
          pendente={lote.isPending}
          onAdicionarEtiqueta={(tag) => rodarLote({ action: "tag", op: "add", tag })}
          onRemoverEtiqueta={(tag) => rodarLote({ action: "tag", op: "remove", tag })}
          onMudarResponsavel={
            podeMudarResponsavel
              ? (donoUserId) =>
                  rodarLote({ action: "carteira", dono_user_id: donoUserId, origem: "manual" })
              : undefined
          }
          onPreencherCampo={(chave, valor) => rodarLote({ action: "custom-field", chave, valor })}
          // O lote é export (até 500 por clique): mesmo piso de "Exportar".
          onSalvarNaAgenda={podeExportar ? () => void salvarNaAgendaDoCelular() : undefined}
          onLimpar={selecao.limpar}
        />
      )}

      {q.isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : q.isError ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-error-fg">{t("Erro ao carregar contatos.")}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => q.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </Card>
      ) : allContacts.length === 0 ? (
        <Card className="p-2">
          <EmptyContacts />
        </Card>
      ) : (
        <>
          {/* Abaixo de `md` a tabela vira cartão e o cabeçalho some, levando a
              caixa "selecionar todas": este botão é a porta que a substitui. */}
          {podeAgirEmLote && (
            <Button
              size="sm"
              variant="outline"
              className="md:hidden"
              onClick={() => selecao.selecionarTodos(contatosVisiveis.map((c) => c.id))}
            >
              {t("Selecionar todos os contatos visíveis")}
            </Button>
          )}
          <Card className="overflow-hidden">
            <ContactsTable
              contacts={contatosVisiveis}
              orderBy={orderBy}
              orderDir={orderDir}
              onSort={handleSort}
              // Sem `contact.update` não há barra, então as caixas seriam um
              // controle que marca e não leva a nada: a tabela só as desenha
              // quando recebe `onAlternarSelecao`.
              selecionados={podeAgirEmLote ? selecao.selecionados : undefined}
              onAlternarSelecao={podeAgirEmLote ? selecao.alternar : undefined}
              onSelecionarTodosVisiveis={
                podeAgirEmLote
                  ? () => selecao.selecionarTodos(contatosVisiveis.map((c) => c.id))
                  : undefined
              }
            />
          </Card>
          <PaginacaoPorCursor
            pagina={pagina}
            temProxima={temProxima}
            carregando={q.isFetchingNextPage}
            onPagina={setPagina}
            onProxima={() => void irParaProxima()}
          />
        </>
      )}

      {dialogos}
    </div>
  );
}
