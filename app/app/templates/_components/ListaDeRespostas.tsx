"use client";

import { useT } from "@/hooks/i18n/useT";
import * as React from "react";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MenuDaLinhaNoCelular, useCelularDaCasca } from "@/components/area/MenuDaLinhaNoCelular";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CaretDown, CaretUp, DotsThree, PencilSimple, Trash, DragHandle } from "@/lib/ui/icons";
import type { MessageTemplate, GrupoDeRespostas } from "@/hooks/inbox/useMessageTemplates";
import { lerRespostaRapidaGravada } from "@/lib/inbox/resposta-rapida";
import { secoesDeRespostas } from "@/lib/templates/grupos";

/**
 * A LISTA DE RESPOSTAS RÁPIDAS, em duas formas (#3244 + #3245).
 *
 * ─── O "opcional" é um caminho de render, não uma condição espalhada ────────
 *
 * `ListaDeRespostas` pergunta a `secoesDeRespostas` (lib/templates/grupos.ts) se
 * há grupo. Sem grupo nenhum ela devolve `null`, e aí esta função devolve
 * `ListaPlana` — o MESMO componente que a tela renderizava antes dos grupos,
 * com o mesmo `DragDropContext`, o mesmo `Droppable` ("respostas-rapidas") e o
 * mesmo `ItemDeResposta`. Não há um segundo caminho "plano" escrito de novo:
 * quem nunca criar grupo vê hoje, byte a byte.
 *
 * ─── Uma lista por seção, e o arrasto é DENTRO dela ────────────────────────
 *
 * Cada seção é um `Droppable` próprio (`grupo:<id>`, ou `sem-grupo`), então
 * `destination.index` do dnd é a posição DENTRO da seção — que é a conta que o
 * servidor espera (`depois_de`, o vizinho da esquerda). Arrastar para outra
 * seção é o gesto de MUDAR DE GRUPO: quem trata é o pai
 * (`TemplatesClient`), que manda o `grupo_id` no PATCH e a posição na rota de
 * ordem.
 */
export interface PropsDeLista {
  templates: MessageTemplate[];
  podeMover: (template: MessageTemplate) => boolean;
  onEditar: (template: MessageTemplate) => void;
  onExcluir: (template: MessageTemplate) => void;
  aoSoltar: (resultado: DropResult) => void;
}

/**
 * O item — o `<li>` de sempre, extraído para as duas listas usarem o MESMO
 * markup. Duplicá-lo seria o jeito mais fácil de a lista agrupada divergir da
 * plana em um selo, um espaçamento ou um `aria-label`.
 */
function ItemDeResposta({
  template,
  podeMover,
  onEditar,
  onExcluir,
  dragHandleProps,
  arrastando,
  innerRef,
  draggableProps,
}: {
  template: MessageTemplate;
  podeMover: boolean;
  onEditar: (template: MessageTemplate) => void;
  onExcluir: (template: MessageTemplate) => void;
  dragHandleProps: Record<string, unknown> | null | undefined;
  arrastando: boolean;
  innerRef: (element: HTMLElement | null) => void;
  draggableProps: Record<string, unknown>;
}) {
  const t = useT();
  const celular = useCelularDaCasca();
  /**
   * A MESMA régua da barra e do envio (#3009). Aqui ela vira ETIQUETA: quantas
   * mídias de cada tipo a resposta leva — e o texto do lugar do corpo quando a
   * resposta é só mídia.
   */
  const leitura = lerRespostaRapidaGravada(template);
  const descricao = !leitura.ok
    ? t("Resposta rápida sem conteúdo")
    : leitura.texto.trim() !== ""
      ? leitura.texto
      : leitura.audios > 0
        ? t("Resposta rápida de áudio")
        : leitura.videos > 0
          ? t("Resposta rápida de vídeo")
          : t("Resposta rápida de imagem");
  // 2ª passada do visual: a linha é a `.list__item` do protótipo `#/respostas`
  // — alça, "/atalho · Título", o texto embaixo, as etiquetas à direita e as
  // ações no menu "⋯" (Editar / Excluir), como no protótipo.
  const [confirmarExclusao, setConfirmarExclusao] = React.useState(false);
  return (
    <li
      ref={innerRef}
      {...draggableProps}
      className={`flex min-h-14 items-center gap-3 border-b border-border bg-surface px-4 py-3 last:border-b-0 hover:bg-surface-elevated ${
        arrastando ? "shadow-md ring-1 ring-accent/40" : ""
      }`}
    >
      {podeMover && (
        <span
          {...dragHandleProps}
          aria-label={t("Arrastar para reordenar")}
          title={t("Arrastar para reordenar")}
          className="shrink-0 cursor-grab text-text-subtle"
        >
          <DragHandle />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {/* `.list__title` do protótipo: 14px/600, o atalho em mono na cor ouro. */}
        <div className="truncate text-sm font-semibold">
          {template.shortcut ? (
            <>
              <span className="font-mono font-semibold text-ouro-texto">/{template.shortcut.replace(/^\/+/, "")}</span>
              {" · "}
            </>
          ) : null}
          <span>{template.title}</span>
        </div>
        <p className="truncate text-[13px] text-text-subtle">{descricao}</p>
      </div>
      <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
        <Badge variant={template.owner_user_id ? "neutral" : "info"}>
          {t(template.owner_user_id ? "Pessoal" : "Compartilhado")}
        </Badge>
        {/* A resposta rápida que leva imagem do próprio operador (#2526) se
            anuncia na lista: sem isto, quem usa o menu "/" do composer não
            tem como saber qual script não é só texto até escolher. Com a
            régua da #3009, a resposta que leva os DOIS anuncia os dois. */}
        {leitura.ok && leitura.imagens > 0 && (
          <Badge variant="neutral">
            {leitura.imagens} {t("Imagens")}
          </Badge>
        )}
        {leitura.ok && leitura.audios > 0 && <Badge variant="neutral">{t("Áudio")}</Badge>}
        {/* #5277 — o vídeo tem etiqueta própria, para a lista não anunciar como
            foto um arquivo que o cliente vê em movimento. */}
        {leitura.ok && leitura.videos > 0 && <Badge variant="neutral">{t("Vídeo")}</Badge>}
      </div>
      {podeMover && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={celular ? "hidden" : "w-10 shrink-0 px-0 lg:w-8"}
                aria-label={t("Ações de {nome}").replace("{nome}", template.title)}
                title={t("Ações de {nome}").replace("{nome}", template.title)}
              >
                <DotsThree weight="bold" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEditar(template)}>
                <PencilSimple /> {t("Editar resposta rápida")}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-error-fg"
                onSelect={() => setConfirmarExclusao(true)}
              >
                <Trash /> {t("Excluir resposta rápida")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Celular (regra 621): as mesmas duas ações numa folha de baixo. */}
          <MenuDaLinhaNoCelular
            titulo={t("Ações de {nome}").replace("{nome}", template.title)}
            opcoes={[
              { chave: "editar", rotulo: t("Editar resposta rápida"), icone: <PencilSimple size={20} />, aoEscolher: () => onEditar(template) },
              { chave: "excluir", rotulo: t("Excluir resposta rápida"), icone: <Trash size={20} />, perigo: true, aoEscolher: () => setConfirmarExclusao(true) },
            ]}
          />
          <AlertDialog open={confirmarExclusao} onOpenChange={setConfirmarExclusao}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("Excluir esta resposta rápida?")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t("Essa ação não pode ser desfeita.")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
                <AlertDialogAction onClick={() => onExcluir(template)}>
                  {t("Excluir")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </li>
  );
}

/**
 * A LISTA PLANA — o que a tela renderiza quando não há grupo nenhum. É o
 * componente de antes dos grupos, inteiro: mesmo `DragDropContext`, mesmo
 * `Droppable` e mesma ordem de itens.
 */
export function ListaPlana({ templates, podeMover, onEditar, onExcluir, aoSoltar }: PropsDeLista) {
  return (
    <DragDropContext onDragEnd={aoSoltar}>
      <Droppable droppableId="respostas-rapidas">
        {(provided) => (
          <ul
            ref={provided.innerRef}
            {...provided.droppableProps}
            className="overflow-hidden rounded-md border border-border bg-surface"
          >
            {templates.map((template, indice) => {
              // Só o que a RLS deixa escrever pode ser arrastado: mover uma
              // resposta COMPARTILHADA exige manager+, e o `agent` que arrastasse
              // uma veria o soltar ser recusado pela policy.
              const movel = podeMover(template);
              return (
                <Draggable
                  key={template.id}
                  draggableId={template.id}
                  index={indice}
                  isDragDisabled={!movel}
                >
                  {(provido, instantaneo) => (
                    <ItemDeResposta
                      template={template}
                      podeMover={movel}
                      onEditar={onEditar}
                      onExcluir={onExcluir}
                      innerRef={provido.innerRef}
                      draggableProps={provido.draggableProps as unknown as Record<string, unknown>}
                      dragHandleProps={provido.dragHandleProps as Record<string, unknown> | null}
                      arrastando={instantaneo.isDragging}
                    />
                  )}
                </Draggable>
              );
            })}
            {provided.placeholder}
          </ul>
        )}
      </Droppable>
    </DragDropContext>
  );
}

/** O `droppableId` de uma seção — o mesmo vocabulário que o pai lê no `DropResult`. */
export function chaveDaSecao(grupo: GrupoDeRespostas | null): string {
  return grupo ? `grupo:${grupo.id}` : "sem-grupo";
}

interface PropsAgrupada extends PropsDeLista {
  grupos: GrupoDeRespostas[];
  /** Só `manager+` vê renomear/excluir/reordenar — a mesma régua da policy. */
  podeGerirGrupos: boolean;
  onRenomearGrupo: (grupo: GrupoDeRespostas) => void;
  onExcluirGrupo: (grupo: GrupoDeRespostas) => void;
  onMoverGrupo: (grupo: GrupoDeRespostas, direcao: -1 | 1) => void;
}

/**
 * A LISTA EM SEÇÕES (#3245). Os cabeçalhos são os grupos, na ordem deles, com a
 * seção "Sem grupo" no fim — e ela só aparece quando existe resposta sem grupo,
 * porque um cabeçalho vazio não diz nada a ninguém.
 *
 * O grupo VAZIO aparece de propósito: é o grupo que a pessoa acabou de criar, e
 * é nele que ela vai soltar a primeira resposta. Escondê-lo faria o "criei o
 * grupo" parecer que não funcionou.
 */
export function ListaAgrupada({
  templates,
  grupos,
  podeMover,
  podeGerirGrupos,
  onEditar,
  onExcluir,
  aoSoltar,
  onRenomearGrupo,
  onExcluirGrupo,
  onMoverGrupo,
}: PropsAgrupada) {
  const t = useT();
  const celular = useCelularDaCasca();
  const secoes = secoesDeRespostas(templates, grupos);
  // "Excluir grupo" pede confirmação, como o modal do protótipo `#/respostas`.
  const [grupoParaExcluir, setGrupoParaExcluir] = React.useState<GrupoDeRespostas | null>(null);
  // Defesa: quem chama já conferiu que há grupo. Sem grupo, a lista de hoje.
  if (!secoes) return <ListaPlana {...{ templates, podeMover, onEditar, onExcluir, aoSoltar }} />;

  return (
    <DragDropContext onDragEnd={aoSoltar}>
      <div className="space-y-6">
        {secoes.map((secao, posicaoDaSecao) => {
          const chave = chaveDaSecao(secao.grupo);
          const primeiro = posicaoDaSecao === 0;
          const ultimo = posicaoDaSecao === secoes.length - 1 || secao.grupo === null;
          return (
            <section
              key={chave}
              data-testid="secao-de-respostas"
              data-secao={chave}
              className="overflow-hidden rounded-md border border-border bg-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <h2 className="font-display text-base font-[650] leading-[1.2]">
                  {secao.grupo ? secao.grupo.name : t("Sem grupo")}{" "}
                  <span className="font-sans text-[13px] font-normal text-text-subtle">
                    ({secao.respostas.length})
                  </span>
                </h2>
                {secao.grupo && podeGerirGrupos && (
                  /* Celular: as quatro ações do grupo numa folha "Ações" só. */
                  <MenuDaLinhaNoCelular
                    titulo={secao.grupo.name}
                    opcoes={[
                      { chave: "cima", rotulo: t("Mover grupo para cima"), icone: <CaretUp size={20} />, desabilitada: primeiro, aoEscolher: () => onMoverGrupo(secao.grupo!, -1) },
                      { chave: "baixo", rotulo: t("Mover grupo para baixo"), icone: <CaretDown size={20} />, desabilitada: ultimo, aoEscolher: () => onMoverGrupo(secao.grupo!, 1) },
                      { chave: "renomear", rotulo: t("Renomear grupo"), icone: <PencilSimple size={20} />, aoEscolher: () => onRenomearGrupo(secao.grupo!) },
                      { chave: "excluir", rotulo: t("Excluir grupo"), icone: <Trash size={20} />, perigo: true, aoEscolher: () => setGrupoParaExcluir(secao.grupo) },
                    ]}
                  />
                )}
                {secao.grupo && podeGerirGrupos && (
                  <div className={celular ? "hidden" : "flex shrink-0 items-center gap-2"}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-10 px-0 lg:w-8"
                      aria-label={t("Mover grupo para cima")}
                      title={t("Mover grupo para cima")}
                      disabled={primeiro}
                      onClick={() => onMoverGrupo(secao.grupo!, -1)}
                    >
                      <CaretUp />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="w-10 px-0 lg:w-8"
                      aria-label={t("Mover grupo para baixo")}
                      title={t("Mover grupo para baixo")}
                      disabled={ultimo}
                      onClick={() => onMoverGrupo(secao.grupo!, 1)}
                    >
                      <CaretDown />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                      className="w-10 px-0 lg:w-8"
                          aria-label={t("Ações do grupo {nome}").replace("{nome}", secao.grupo.name)}
                        >
                          <DotsThree weight="bold" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => onRenomearGrupo(secao.grupo!)}>
                          <PencilSimple /> {t("Renomear grupo")}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-error-fg"
                          onSelect={() => setGrupoParaExcluir(secao.grupo)}
                        >
                          <Trash /> {t("Excluir grupo")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )}
              </div>
              <Droppable droppableId={chave}>
                {(provided) => (
                  <ul ref={provided.innerRef} {...provided.droppableProps}>
                    {secao.respostas.map((template, indice) => {
                      const movel = podeMover(template);
                      return (
                        <Draggable
                          key={template.id}
                          draggableId={template.id}
                          index={indice}
                          isDragDisabled={!movel}
                        >
                          {(provido, instantaneo) => (
                            <ItemDeResposta
                              template={template}
                              podeMover={movel}
                              onEditar={onEditar}
                              onExcluir={onExcluir}
                              innerRef={provido.innerRef}
                              draggableProps={provido.draggableProps as unknown as Record<string, unknown>}
                              dragHandleProps={
                                provido.dragHandleProps as Record<string, unknown> | null
                              }
                              arrastando={instantaneo.isDragging}
                            />
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                  </ul>
                )}
              </Droppable>
              {secao.respostas.length === 0 && (
                <p className="px-4 py-3 text-sm text-text-subtle">{t("Nenhuma resposta neste grupo.")}</p>
              )}
            </section>
          );
        })}
      </div>
      <AlertDialog
        open={grupoParaExcluir !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setGrupoParaExcluir(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Excluir grupo")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("As respostas dele continuam na lista.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (grupoParaExcluir) onExcluirGrupo(grupoParaExcluir);
                setGrupoParaExcluir(null);
              }}
            >
              {t("Excluir")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DragDropContext>
  );
}

/**
 * A PORTA DA TELA: com grupo, seções; sem grupo, a lista plana de hoje.
 *
 * A decisão é de `secoesDeRespostas` (uma função pura, com teste próprio) e não
 * daqui — quem escreve a próxima tela herda a régua, em vez de reinventar a
 * condição `grupos.length > 0`.
 */
export function ListaDeRespostas({
  grupos,
  ...props
}: PropsDeLista & {
  grupos?: GrupoDeRespostas[] | null;
  podeGerirGrupos?: boolean;
  onRenomearGrupo?: (grupo: GrupoDeRespostas) => void;
  onExcluirGrupo?: (grupo: GrupoDeRespostas) => void;
  onMoverGrupo?: (grupo: GrupoDeRespostas, direcao: -1 | 1) => void;
}) {
  const secoes = secoesDeRespostas(props.templates, grupos);
  if (!secoes) return <ListaPlana {...props} />;
  return (
    <ListaAgrupada
      {...props}
      grupos={grupos ?? []}
      podeGerirGrupos={props.podeGerirGrupos ?? false}
      onRenomearGrupo={props.onRenomearGrupo ?? (() => {})}
      onExcluirGrupo={props.onExcluirGrupo ?? (() => {})}
      onMoverGrupo={props.onMoverGrupo ?? (() => {})}
    />
  );
}
