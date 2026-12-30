"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";

import { useT } from "@/hooks/i18n/useT";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { CaretDown, CaretUp, Check, DotsThree, PencilSimple, Trash } from "@/lib/ui/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useCamposDeContatoDaOrg } from "@/hooks/contacts/useCamposDeContatoDaOrg";
import { useDeleteContact, mensagemDeBloqueioPorVinculo, destinoDoBloqueio } from "@/hooks/contacts/useDeleteContact";
import type { ContactOrderBy } from "@/lib/schemas/contacts";
import type { Contact } from "@/lib/types/contacts";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { cn } from "@/lib/utils";
import { telefoneLegivel } from "@/lib/channels/phone-variants";
import { useConversaNovaComEscolhaDeCanal } from "@/components/channels/SeletorDeCanalParaConversa";
import { EditContactDialog } from "@/components/contacts/EditContactDialog";
import { Folha, OpcaoDaFolha } from "@/components/crm-celular/Folha";

/** Quantas etiquetas cabem na linha da tabela; o resto vai no "+N". */
const ETIQUETAS_VISIVEIS = 2;

interface Props {
  contacts: Contact[];
  orderBy: ContactOrderBy;
  orderDir: "asc" | "desc";
  onSort: (column: ContactOrderBy) => void;
  /**
   * Seleção múltipla (#2484, fatia F3). Quando `onAlternarSelecao` vem, cada
   * linha ganha a caixa de marcação e a tabela oferece o "selecionar todas" —
   * sem ela, a tabela é exatamente a que era. A barra de ações em lote mora
   * FORA (no cliente da página): esta componente só mede a seleção.
   */
  selecionados?: Set<string>;
  onAlternarSelecao?: (id: string) => void;
  onSelecionarTodosVisiveis?: () => void;
  /**
   * O desenho do celular (protótipo `mobile-novo`, `#/contatos`): um cartão por
   * contato, com a caixa de marcação só no modo de seleção (`modoSelecao`) e o
   * "⋯" abrindo uma folha de baixo com Editar e Excluir. As janelas (editar,
   * excluir, escolher canal) são as MESMAS da tabela. Quem decide é a página
   * (`useTelaDeCelular`): no computador e nos testes de unidade, a tabela.
   */
  celular?: boolean;
  modoSelecao?: boolean;
}

function displayName(c: Contact, t: (texto: string) => string = (texto) => texto): string {
  return rotuloParaAEquipe(c, t);
}

/** Hoje/ontem: relativo ("há 2 horas", "ontem"). Mais antigo: data, não dia da semana. */
// `locale` ANTES de `now`, e não depois: `now` tem default, e um parâmetro
// obrigatório atrás de um opcional obriga todo chamador a passar os dois. O
// codemod acrescentou no fim, que é o certo em 22 dos 23 casos e o errado aqui.
/** As iniciais do avatar da linha: primeira e última palavra do nome. */
function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "";
  return (primeira + ultima).toUpperCase();
}

/** Fidelidade: a data curta do protótipo ("04/12/2026"); a hora fica no `title`. */
function formatUltimaAtividade(iso: string, locale: Locale): string {
  return format(new Date(iso), "dd/MM/yyyy", { locale: locale });
}

function SortableHead({
  label,
  column,
  orderBy,
  orderDir,
  onSort,
  className,
}: {
  label: string;
  column: ContactOrderBy;
  orderBy: ContactOrderBy;
  orderDir: "asc" | "desc";
  onSort: (column: ContactOrderBy) => void;
  className?: string;
}) {
  const active = orderBy === column;
  const muted = "text-muted-foreground";
  const emphasis = "text-foreground";

  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className="group/ordem inline-flex items-center gap-1 font-[inherit] hover:text-foreground"
        aria-sort={active ? (orderDir === "asc" ? "ascending" : "descending") : "none"}
      >
        {label}
        {/* O protótipo não desenha setas no cabeçalho: elas só aparecem na
            coluna que está ordenando (e no hover, para dizer que ordena). */}
        <span
          className={cn(
            "inline-flex flex-col -space-y-1",
            active ? "opacity-100" : "opacity-0 group-hover/ordem:opacity-100",
          )}
          aria-hidden
        >
          <CaretUp
            size={12}
            weight="bold"
            className={active && orderDir === "asc" ? emphasis : muted}
          />
          <CaretDown
            size={12}
            weight="bold"
            className={active && orderDir === "desc" ? emphasis : muted}
          />
        </span>
      </button>
    </TableHead>
  );
}

export function ContactsTable({
  contacts,
  orderBy,
  orderDir,
  onSort,
  selecionados,
  onAlternarSelecao,
  onSelecionarTodosVisiveis,
  celular = false,
  modoSelecao = false,
}: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const orgAtiva = useActiveOrg();
  const clientesLigado = orgAtiva?.cliente_pela_agenda === true;
  // O autocompletar de etiquetas do diálogo de edição (issue #2732): o mesmo
  // vocabulário da ficha. O caminho rápido NÃO traz as `canonical_tags` do funil
  // — ele já abre sem os campos do funil (ver o comentário de `contatoEmEdicao`),
  // e o diálogo segue contando com o vocabulário da organização para sugerir o
  // que já existe.
  const vocabularioDeEtiquetas = useContactTagVocabulary(orgAtiva?.orgId ?? null);
  const del = useDeleteContact();
  const [alvo, setAlvo] = useState<Contact | null>(null);
  /** O contato cujo "⋯" abriu a folha de ações (só no celular). */
  const [acoesDe, setAcoesDe] = useState<Contact | null>(null);
  // Issue #2715 — editar pela linha, sem abrir a ficha.
  // Issue #4929 — e com os MESMOS campos personalizados da ficha: a lista não
  // tem funil único, então o conjunto é a união dos campos de CONTATO de todos
  // os funis, que é exatamente o que o PATCH valida. Uma chamada só, pelo mesmo
  // leitor do servidor (`defsDeContatoDaOrg`).
  const [contatoEmEdicao, setContatoEmEdicao] = useState<Contact | null>(null);
  const camposDeContato = useCamposDeContatoDaOrg(Boolean(orgAtiva?.orgId));
  const router = useRouter();
  const qc = useQueryClient();
  // Issue #2382 — seletor de canal ao INICIAR a conversa. O diálogo é o retorno
  // do hook (nulo quando não há o que escolher), e o que acontece depois de
  // abrir é daqui: invalidar a lista e navegar para o inbox.
  const {
    iniciarConversa: abrirConversa,
    abrindo,
    seletor: seletorDeCanal,
  } = useConversaNovaComEscolhaDeCanal({
    aoAbrir: async (conversationId) => {
      await qc.invalidateQueries({ queryKey: ["contacts"] });
      router.push(`/app/inbox?id=${conversationId}`);
    },
  });

  // Pré-checagem da exclusão (issue #1925): o diálogo "Excluir contato?" avisa
  // que a Agenda vai barrar ANTES do clique, com a MESMA contagem que o 409
  // usa (rota `contacts/[id]/vinculos`). Consulta só quando há alvo — uma
  // contagem por linha da lista seria N requisições para ver a tabela.
  // Se a prévia falhar, nada trava: sem ela o 409 continua barando e a frase
  // do erro já nomeia o vínculo.
  const alvoId = alvo?.id ?? null;
  const vinculos = useQuery({
    queryKey: ["contato-vinculos-para-excluir", alvoId],
    enabled: alvoId !== null,
    retry: false,
    queryFn: async () => {
      if (!alvoId) return { vinculos: [], por_tabela: {}, pessoa_sai_junto: false };
      const corpo = await apiClient.get<{
        data?: { vinculos: string[]; por_tabela: Record<string, number>; pessoa_sai_junto?: boolean };
      }>(`/api/v1/contacts/${alvoId}/vinculos`);
      // O MESMO formato do `error.details` do 409: a frase da tela é uma só,
      // servida pela mesma função dos dois caminhos.
      return corpo.data ?? { vinculos: [], por_tabela: {}, pessoa_sai_junto: false };
    },
  });
  const avisoDeVinculo = alvo ? mensagemDeBloqueioPorVinculo(vinculos.data, t) : null;

  async function iniciarConversa(c: Contact) {
    if (!c.phone_number || abrindo) return;
    // O hook decide se há escolha (issue #2382) e faz o POST; quem decide o
    // destino depois é `aoAbrir`, declarado acima.
    await abrirConversa({ contact_id: c.id, phone_number: c.phone_number });
  }

  async function confirmarExclusao() {
    if (!alvo) return;
    try {
      await del.mutateAsync(alvo.id);
      toast.success(t("Contato excluído."));
      setAlvo(null);
    } catch {
      // hook handles toast
    }
  }

  // Abaixo de `md` cada linha vira um cartão (só CSS, como o Inbox: o DOM é o
  // mesmo nas duas larguras). O telefone e a última atividade alinham sob o
  // nome, que começa depois da caixa de seleção quando ela existe.
  const recuoSobONome = onAlternarSelecao ? "max-md:pl-7.5" : "max-md:pl-0";

  const botaoDaConversa = (c: Contact, classe: string) =>
    c.conversa ? (
      <Link
        href={`/app/inbox?id=${c.conversa.id}`}
        title={t("Abrir conversa no Inbox")}
        aria-label={`${t("Abrir conversa com")} ${displayName(c, t)} ${t("no Inbox")}`}
        className={classe}
      >
        <IconeDoMenu nome="inbox" />
        {c.conversa.unread > 0 && (
          <span className="sr-only">{c.conversa.unread} {t("sem ler")}</span>
        )}
      </Link>
    ) : c.phone_number ? (
      <button
        type="button"
        title={t("Iniciar conversa no Inbox")}
        aria-label={`${t("Iniciar conversa com")} ${displayName(c, t)} ${t("no Inbox")}`}
        disabled={abrindo}
        onClick={() => void iniciarConversa(c)}
        className={classe}
      >
        <IconeDoMenu nome="inbox" />
      </button>
    ) : null;

  const selosDoStatus = (c: Contact) => (
    <>
      {c.is_anonymized && <Badge variant="destructive">{t("Anonimizado")}</Badge>}
      {c.is_blocked && <Badge variant="error">{t("Bloqueado")}</Badge>}
      {c.is_personal && <Badge variant="secondary">{t("Pessoal")}</Badge>}
      {clientesLigado && c.first_service_at && <Badge variant="success">{t("Cliente")}</Badge>}
      {!c.is_anonymized && !c.is_blocked && !c.is_personal && (
        <Badge variant="info">{t("Ativo")}</Badge>
      )}
    </>
  );

  const ICONE_DO_CARTAO =
    "relative inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted no-underline active:bg-surface-elevated disabled:opacity-50";

  const cartoes = (
    <ul className="flex flex-col gap-2.5" data-testid="contatos-em-cartao">
      {contacts.map((c) => {
        const nome = displayName(c, t);
        const marcado = selecionados?.has(c.id) ?? false;
        return (
          <li
            key={c.id}
            data-testid={`cartao-do-contato-${c.id}`}
            className={cn(
              "relative flex items-start gap-3 rounded-[16px] border bg-surface py-3 pr-1.5 pl-3.5",
              marcado ? "border-accent" : "border-border",
            )}
          >
            {modoSelecao && onAlternarSelecao && (
              <button
                type="button"
                role="checkbox"
                aria-checked={marcado}
                aria-label={`${t("Selecionar contato")} ${nome}`}
                data-testid={`selecionar-contato-${c.id}`}
                onClick={() => onAlternarSelecao(c.id)}
                className="relative mt-2 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] border-border-control bg-surface before:absolute before:-inset-3 aria-checked:border-accent aria-checked:bg-accent aria-checked:text-accent-foreground"
              >
                {marcado && <Check size={14} weight="bold" aria-hidden />}
              </button>
            )}
            <Avatar className="mt-0.5 h-9 w-9 shrink-0" aria-hidden>
              {c.avatar_updated_at ? (
                <AvatarImage
                  src={`/api/v1/contacts/${c.id}/avatar?v=${encodeURIComponent(c.avatar_updated_at)}`}
                  alt=""
                />
              ) : null}
              <AvatarFallback
                className="bg-surface-elevated text-[12px] font-semibold text-text"
                style={estiloDoAvatar(c.id)}
              >
                {iniciais(nome)}
              </AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 flex-1 gap-0.5">
              {modoSelecao && onAlternarSelecao ? (
                <button
                  type="button"
                  onClick={() => onAlternarSelecao(c.id)}
                  className="min-w-0 text-left text-[16px] leading-snug font-semibold wrap-anywhere text-text"
                >
                  {nome}
                </button>
              ) : (
                // O cartão inteiro leva à ficha (o `after` do nome cobre o cartão);
                // a conversa e o "⋯" ficam por cima dele.
                <Link
                  href={`/app/contacts/${c.id}`}
                  className="min-w-0 text-[16px] leading-snug font-semibold wrap-anywhere text-text no-underline after:absolute after:inset-0 after:rounded-[16px] after:content-['']"
                >
                  {nome}
                </Link>
              )}
              <span className="text-[14px] text-text-muted tabular-nums">
                {c.phone_number ? telefoneLegivel(c.phone_number) : "—"}
              </span>
              {c.email && (
                <span className="truncate text-[14px] text-text-muted" title={c.email}>
                  {c.email}
                </span>
              )}
              <div className="mt-1 flex flex-wrap gap-1">
                {c.tags.map((tag) => (
                  <ChipDeEtiqueta key={tag} tag={tag} className="whitespace-nowrap" />
                ))}
                {selosDoStatus(c)}
              </div>
              <span className="mt-0.5 text-[14px] text-text-muted">
                {t("Última atividade")}{" "}
                {c.last_activity_at ? formatUltimaAtividade(c.last_activity_at, localeDaData) : "—"}
              </span>
            </div>
            {!modoSelecao && (
              <div className="relative z-[1] flex shrink-0 flex-col items-center">
                {botaoDaConversa(c, ICONE_DO_CARTAO)}
                <button
                  type="button"
                  aria-label={`${t("Ações de")} ${nome}`}
                  title={t("Ações")}
                  data-testid={`acoes-do-contato-${c.id}`}
                  onClick={() => setAcoesDe(c)}
                  className={ICONE_DO_CARTAO}
                >
                  <IconeDoMenu nome="more" />
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
    {celular ? (
      <>
        {cartoes}
        <Folha
          aberta={acoesDe !== null}
          aoMudar={(aberta) => {
            if (!aberta) setAcoesDe(null);
          }}
          titulo={acoesDe ? displayName(acoesDe, t) : t("Ações")}
        >
          {acoesDe && !acoesDe.is_anonymized && (
            <OpcaoDaFolha
              icone={<IconeDoMenu nome="edit" />}
              rotulo={t("Editar contato")}
              ariaLabel={`${t("Editar contato")} ${displayName(acoesDe, t)}`}
              aoTocar={() => {
                setContatoEmEdicao(acoesDe);
                setAcoesDe(null);
              }}
            />
          )}
          {acoesDe && (
            <OpcaoDaFolha
              perigo
              icone={<IconeDoMenu nome="trash" />}
              rotulo={t("Excluir contato")}
              ariaLabel={`${t("Excluir contato")} ${displayName(acoesDe, t)}`}
              aoTocar={() => {
                setAlvo(acoesDe);
                setAcoesDe(null);
              }}
            />
          )}
        </Folha>
      </>
    ) : (
    <Table className="max-md:block">
      <TableHeader className="max-md:hidden">
        <TableRow>
          {/*
            Cabeça da seleção em lote (#2484, F3): marca de uma vez tudo o que
            está na tela. Só existe quando a tabela recebe as props de seleção
            — quem não liga o lote continua com a tabela de sempre.
          */}
          {onAlternarSelecao && (
            <TableHead className="w-[40px]">
              <button
                type="button"
                role="checkbox"
                aria-checked={
                  selecionados ? contacts.every((c) => selecionados.has(c.id)) : false
                }
                aria-label={t("Selecionar todos os contatos visíveis")}
                title={t("Selecionar todas")}
                data-testid="selecionar-todos-contatos"
                onClick={onSelecionarTodosVisiveis}
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-muted-foreground bg-background transition-colors hover:bg-surface-elevated focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent"
              >
                {selecionados && contacts.every((c) => selecionados.has(c.id)) && (
                  <Check size={12} weight="bold" aria-hidden />
                )}
              </button>
            </TableHead>
          )}
          <SortableHead
            label={t("Nome")}
            column="display_name"
            orderBy={orderBy}
            orderDir={orderDir}
            onSort={onSort}
          />
          <SortableHead
            label={t("E-mail")}
            column="email"
            orderBy={orderBy}
            orderDir={orderDir}
            onSort={onSort}
          />
          <SortableHead
            label={t("Telefone")}
            column="phone_number"
            orderBy={orderBy}
            orderDir={orderDir}
            onSort={onSort}
          />
          <TableHead>{t("Etiquetas")}</TableHead>
          <SortableHead
            label={t("Última atividade")}
            column="last_activity_at"
            orderBy={orderBy}
            orderDir={orderDir}
            onSort={onSort}
          />
          <TableHead>{t("Status")}</TableHead>
          <TableHead className="w-[88px]">
            <span className="sr-only">{t("Ações")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="max-md:block">
        {contacts.map((c) => (
          <TableRow
            key={c.id}
            className="cursor-pointer max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3.5 max-md:px-4 max-md:py-2"
          >
            {onAlternarSelecao && (
              <TableCell className="max-md:p-0">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={selecionados?.has(c.id) ?? false}
                  aria-label={`${t("Selecionar contato")} ${displayName(c, t)}`}
                  data-testid={`selecionar-contato-${c.id}`}
                  onClick={() => onAlternarSelecao(c.id)}
                  className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-muted-foreground bg-background transition-colors hover:bg-surface-elevated focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent pointer-coarse:before:absolute pointer-coarse:before:-inset-3.5"
                >
                  {selecionados?.has(c.id) && <Check size={12} weight="bold" aria-hidden />}
                </button>
              </TableCell>
            )}
            <TableCell className="font-semibold max-md:min-w-0 max-md:flex-1 max-md:p-0 max-md:wrap-anywhere">
              {/* 2ª passada do visual: o avatar do protótipo ao lado do nome —
                  a foto do contato quando existe, as iniciais quando não. */}
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar className="h-7 w-7 shrink-0 max-md:hidden" aria-hidden>
                  {c.avatar_updated_at ? (
                    <AvatarImage
                      src={`/api/v1/contacts/${c.id}/avatar?v=${encodeURIComponent(c.avatar_updated_at)}`}
                      alt=""
                    />
                  ) : null}
                  <AvatarFallback
                    className="bg-surface-elevated text-[11px] font-semibold text-text"
                    // A cor do contato (a mesma régua da Inbox), como o `.avatar` do protótipo.
                    style={estiloDoAvatar(c.id)}
                  >
                    {iniciais(displayName(c))}
                  </AvatarFallback>
                </Avatar>
                <Link
                  href={`/app/contacts/${c.id}`}
                  className="min-w-0 hover:underline max-md:flex max-md:min-h-11 max-md:items-center md:whitespace-nowrap"
                >
                  {displayName(c)}
                </Link>
              </div>
            </TableCell>
            {/* Decisão do dono (22/12): o e-mail longo corta com reticências para a
                linha caber; o endereço inteiro fica na dica (`title`) e no texto
                do DOM, que o leitor de tela lê completo. Nada some. */}
            <TableCell className="text-muted-foreground max-md:hidden">
              {c.email ? (
                <span className="block truncate md:max-w-48" title={c.email}>
                  {c.email}
                </span>
              ) : (
                "—"
              )}
            </TableCell>
            <TableCell
              className={`text-muted-foreground max-md:basis-full max-md:py-0 max-md:pr-0 max-md:text-xs md:min-w-32 ${recuoSobONome}`}
            >
              {c.phone_number ? telefoneLegivel(c.phone_number) : "—"}
            </TableCell>
            {/* Protótipo: as etiquetas lado a lado, numa linha só. Decisão do dono
                (22/12): mostram as que cabem (duas) e um "+N" cuja dica lista
                as outras; o leitor de tela lê a lista inteira. Nada some. */}
            <TableCell className="max-md:hidden">
              <div className="flex flex-wrap gap-1">
                {c.tags.length === 0 ? (
                  <span className="text-muted-foreground text-xs">—</span>
                ) : (
                  <>
                    {c.tags.slice(0, ETIQUETAS_VISIVEIS).map((tag) => (
                      <ChipDeEtiqueta key={tag} tag={tag} className="whitespace-nowrap" />
                    ))}
                    {c.tags.length > ETIQUETAS_VISIVEIS && (
                      <span
                        className="inline-flex items-center rounded-md border border-border px-1.5 text-xs font-medium text-text-muted"
                        title={c.tags.slice(ETIQUETAS_VISIVEIS).join(", ")}
                        data-testid="etiquetas-a-mais"
                      >
                        <span aria-hidden>+{c.tags.length - ETIQUETAS_VISIVEIS}</span>
                        <span className="sr-only">{c.tags.slice(ETIQUETAS_VISIVEIS).join(", ")}</span>
                      </span>
                    )}
                  </>
                )}
              </div>
            </TableCell>
            <TableCell
              className={`text-muted-foreground text-sm whitespace-nowrap max-md:py-0 max-md:pr-0 max-md:text-xs ${recuoSobONome}`}
            >
              {c.last_activity_at
                ? formatUltimaAtividade(c.last_activity_at, localeDaData)
                : "—"}
            </TableCell>
            <TableCell className="max-md:min-w-0 max-md:flex-1 max-md:p-0">
              <div className="flex flex-wrap gap-1">
                {c.is_anonymized && <Badge variant="destructive">{t("Anonimizado")}</Badge>}
                {c.is_blocked && <Badge variant="error">{t("Bloqueado")}</Badge>}
                {/*
                  Selo "Pessoal" lido da COLUNA, nunca da etiqueta (critério 5):
                  mesma regra do aviso acima — etiqueta se edita, coluna não.
                  "Ativo" some junto: pessoal está fora da operação, então
                  chamar de ativo mentiria na mesma linha em que o selo conta.
                */}
                {c.is_personal && <Badge variant="secondary">{t("Pessoal")}</Badge>}
                {/*
                  Lê a COLUNA, nunca a tag, e só com a regra ligada: a tag
                  `cliente` é removível à mão e pelo PATCH (que substitui `tags`
                  por inteiro), e um selo que some porque alguém editou
                  etiquetas mentiria sobre um fato. Desligada, a coluna está
                  congelada e o selo mentiria do outro lado.
                */}
                {clientesLigado && c.first_service_at && (
                  <Badge variant="success">{t("Cliente")}</Badge>
                )}
                {!c.is_anonymized && !c.is_blocked && !c.is_personal && (
                  // Design "Órbita": no protótipo, "Ativo" é a etiqueta de
                  // informação, "Cliente" a de sucesso e "Bloqueado" a de erro.
                  <Badge variant="info">{t("Ativo")}</Badge>
                )}
              </div>
            </TableCell>
            <TableCell className="max-md:p-0 md:pr-4">
              <div className="flex items-center justify-end gap-1">
                {c.conversa ? (
                  // A conversa é o botão com contorno do protótipo; editar e
                  // excluir seguem fantasmas ao lado.
                  <Button variant="outline" size="icon" className="md:h-8 md:w-8" asChild>
                    <Link
                      href={`/app/inbox?id=${c.conversa.id}`}
                      title={t("Abrir conversa no Inbox")}
                      aria-label={`${t("Abrir conversa com")} ${displayName(c, t)} ${t("no Inbox")}`}
                    >
                      <IconeDoMenu nome="inbox" pequeno />
                      {c.conversa.unread > 0 && (
                        <span className="sr-only">{c.conversa.unread} {t("sem ler")}</span>
                      )}
                    </Link>
                  </Button>
                ) : c.phone_number ? (
                  <Button
                    variant="outline"
                    size="icon"
                    className="md:h-8 md:w-8"
                    title={t("Iniciar conversa no Inbox")}
                    aria-label={`${t("Iniciar conversa com")} ${displayName(c, t)} ${t("no Inbox")}`}
                    disabled={abrindo}
                    onClick={() => void iniciarConversa(c)}
                  >
                    <IconeDoMenu nome="inbox" pequeno />
                  </Button>
                ) : null}
                {/* Issue #2715 — atalho de edição na linha: o MESMO diálogo da ficha (EditContactDialog), sem formulário novo. A lista já é invalidada pelo useUpdateContact (["contacts"]).
                    Anonimizado não ganha lápis, como na ficha: o servidor recusa com lgpd_anonymization_irreversible. */}
                {/* Fidelidade: Editar e Excluir moram no "⋯" da linha, como no
                    protótipo. Anonimizado não ganha "Editar" (o servidor recusa). */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="md:h-8 md:w-8"
                      title={t("Ações")}
                      aria-label={`${t("Ações de")} ${displayName(c, t)}`}
                      data-testid={`acoes-do-contato-${c.id}`}
                    >
                      <DotsThree size={18} weight="bold" aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {!c.is_anonymized && (
                      <DropdownMenuItem
                        aria-label={`${t("Editar contato")} ${displayName(c, t)}`}
                        onClick={() => setContatoEmEdicao(c)}
                      >
                        <PencilSimple size={16} aria-hidden />
                        {t("Editar contato")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      aria-label={`${t("Excluir contato")} ${displayName(c, t)}`}
                      className="text-error-fg focus:text-error-fg"
                      onClick={() => setAlvo(c)}
                    >
                      <Trash size={16} aria-hidden />
                      {t("Excluir contato")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
    )}

    <AlertDialog open={alvo !== null} onOpenChange={(open) => { if (!open) setAlvo(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Excluir contato?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {alvo
              ? `${t("Isso remove")} ${displayName(alvo, t)} ${t("e a conversa associada, se houver. Esta ação não pode ser desfeita.")}`
              : null}
            {/*
              O aviso ANTES do clique (issue #1925): a recusa já nomeava o
              vínculo, mas só depois que a pessoa tentava. Mesma frase do 409
              (plural e chave vindos do servidor), e o link vai direto para a
              Agenda — é lá que o compromisso é cancelado.
            */}
            {/*
              A33: este é o ÚLTIMO contato da pessoa, e ela sai junto (com os
              vínculos dela com empresas). Só informação: não barra nada.
            */}
            {vinculos.data?.pessoa_sai_junto ? (
              <span className="mt-2 block text-sm" data-testid="aviso-pessoa-sai-junto">
                {t("Este é o último contato da pessoa vinculada a ele: a pessoa e os vínculos dela com empresas também serão excluídos.")}
              </span>
            ) : null}
            {avisoDeVinculo ? (
              <span className="mt-2 block text-sm font-medium text-warning-fg">
                {avisoDeVinculo}{" "}
                <Link href={destinoDoBloqueio(vinculos.data).href} className="underline">
                  {t(destinoDoBloqueio(vinculos.data).rotulo)}
                </Link>
              </span>
            ) : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={del.isPending}>{t("Cancelar")}</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => void confirmarExclusao()}
            disabled={del.isPending}
          >
            {del.isPending ? t("Excluindo…") : t("Excluir")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {/* Issue #2715 — edição pela linha. Montado só com alvo escolhido, no
        mesmo molde do AlertDialog de exclusão: fechar zera o state.
        Issue #4929 — com os campos personalizados do contato, que a ficha já
        mostrava. `camposDeTodosOsFunis` só muda a frase da seção: o diálogo
        diz de onde vêm os campos em vez de repetir a da ficha, que fala do
        funil padrão. */}
    {contatoEmEdicao && (
      <EditContactDialog
        contact={contatoEmEdicao}
        open
        onOpenChange={(v) => { if (!v) setContatoEmEdicao(null); }}
        customFieldDefs={camposDeContato.data ?? []}
        camposDeTodosOsFunis
        vocabulario={vocabularioDeEtiquetas.data}
      />
    )}
    {/* Issue #2382 — o seletor de canal, quando há mais de um elegível. */}
    {seletorDeCanal}
    </>
  );
}
