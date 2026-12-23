"use client";

import { useState } from "react";
import { toast } from "sonner";

import { MenuDaLinhaNoCelular } from "@/components/area/MenuDaLinhaNoCelular";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useT } from "@/hooks/i18n/useT";
import type { IdDaLista, PontoDeInsercao } from "@/lib/cadencias/arvore";
import type { ConfiguracaoDaCadencia, Passo, TipoDePasso } from "@/lib/cadencias/tipos";
import { CaretDown, Clock, Copy, DotsThree, PencilSimple, Plus, Trash } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { ORDEM_DOS_TIPOS, VISUAL_DO_PASSO, plural } from "../../_components/visuais";

interface Props {
  configuracao: ConfiguracaoDaCadencia;
  numeros: Map<string, number>;
  erros: Map<string, string[]>;
  selecionado: string | null;
  somenteLeitura: boolean;
  onSelecionar: (id: string) => void;
  onInserir: (ponto: PontoDeInsercao, tipo: TipoDePasso) => void;
  onDuplicar: (id: string) => void;
  onExcluir: (id: string) => void;
  onAbrirConfiguracoes: () => void;
}

const ZOOMS = [0.5, 0.75, 0.9, 1, 1.1, 1.25];

/** Traçado do logotipo do WhatsApp (o `brand("whatsapp")` do protótipo). */
const CAMINHO_WHATSAPP =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z";

/**
 * O fluxo da cadência como o protótipo `#/cadencias/c1`: uma coluna de cartões
 * (gatilho, passos, fim), "Adicionar passo aqui" entre eles, o ramo abrindo
 * Sim/Não lado a lado e "Adicionar passo" no fim. O zoom do construtor antigo
 * ficou na fileira de cima ("Aproximar", "Afastar", "Tamanho original").
 */
export function CanvasDoFluxo({ passos, ...props }: Props & { passos: Passo[] }) {
  const t = useT();
  const [zoomIdx, setZoomIdx] = useState(3);
  const zoom = ZOOMS[zoomIdx] ?? 1;

  return (
    <div className="flex flex-col gap-4" data-testid="canvas-cadencia">
      <div className="flex items-center justify-end gap-1">
        <Button
          size="sm" className="w-10 px-0 lg:w-8"
          variant="ghost"
          aria-label={t("Aproximar")}
          title={t("Aproximar")}
          onClick={() => setZoomIdx((i) => Math.min(i + 1, ZOOMS.length - 1))}
          disabled={zoomIdx === ZOOMS.length - 1}
        >
          <Plus aria-hidden />
        </Button>
        <Button
          size="sm" className="w-10 px-0 lg:w-8"
          variant="ghost"
          aria-label={t("Afastar")}
          title={t("Afastar")}
          onClick={() => setZoomIdx((i) => Math.max(i - 1, 0))}
          disabled={zoomIdx === 0}
        >
          <CaretDown aria-hidden />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setZoomIdx(3)}
          title={`${Math.round(zoom * 100)}%`}
          data-testid="zoom-cadencia"
        >
          {t("Tamanho original")}
        </Button>
      </div>

      <div className="overflow-x-auto">
        <div className="mx-auto grid w-full max-w-[760px] gap-2" style={{ zoom }}>
          <CartaoDoGatilho configuracao={props.configuracao} onClick={props.onAbrirConfiguracoes} />
          <ListaDePassos lista="raiz" passos={passos} raiz {...props} />
          <CartaoDoFim configuracao={props.configuracao} onClick={props.onAbrirConfiguracoes} />
          <div className="flex justify-center">
            <MenuDeInserir ponto={{ lista: "raiz", indice: passos.length }} {...props}>
              <Button size="sm" variant="outline" data-testid="inserir-fim">
                <Plus aria-hidden />
                {t("Adicionar passo")}
              </Button>
            </MenuDeInserir>
          </div>
        </div>
      </div>
    </div>
  );
}

function ListaDePassos({
  lista,
  passos,
  raiz = false,
  ...props
}: Props & { lista: IdDaLista; passos: Passo[]; raiz?: boolean }) {
  // Protótipo: na coluna principal, "Adicionar passo aqui" vem depois do gatilho
  // e entre os passos; num lado do ramo, só entre os passos. Inserir antes do
  // primeiro passo de um lado (ou depois do último) ficou no ⋯ do cartão; lado
  // vazio mostra o "Adicionar passo aqui" para não ficar sem porta.
  if (!raiz && passos.length === 0) {
    return <BotaoAqui ponto={{ lista, indice: 0 }} {...props} />;
  }
  return (
    <>
      {passos.map((passo, i) => (
        <div key={passo.id} className="grid gap-2">
          {(raiz || i > 0) && <BotaoAqui ponto={{ lista, indice: i }} {...props} />}
          <CartaoDoPasso passo={passo} lista={lista} indice={i} {...props} />
          {passo.tipo === "ramo" && <RamoAberto ramo={passo} {...props} />}
        </div>
      ))}
    </>
  );
}

function RamoAberto({ ramo, ...props }: Props & { ramo: Extract<Passo, { tipo: "ramo" }> }) {
  const t = useT();
  const lados = [
    { lado: "sim" as const, rotulo: t("Sim"), passos: ramo.sim, tom: "success" as const },
    { lado: "nao" as const, rotulo: t("Não"), passos: ramo.nao, tom: "error" as const },
  ];
  return (
    <div className="grid grid-cols-2 items-start gap-3" data-testid={`ramo-${ramo.id}`}>
      {lados.map(({ lado, rotulo, passos, tom }) => (
        <div key={lado} className="grid gap-3">
          <Badge variant={tom} className="justify-self-start" data-testid={`ramo-${ramo.id}-${lado}`}>
            {rotulo}
          </Badge>
          <ListaDePassos lista={`${ramo.id}:${lado}`} passos={passos} {...props} />
          <p className="text-[13px] text-text-muted">{t("Fim deste caminho")}</p>
        </div>
      ))}
    </div>
  );
}

/** O menu dos tipos de passo, aberto por qualquer botão de inserir. */
function MenuDeInserir({
  ponto,
  somenteLeitura,
  onInserir,
  children,
}: Pick<Props, "somenteLeitura" | "onInserir"> & { ponto: PontoDeInsercao; children: React.ReactElement }) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  return (
    <Popover
      open={aberto}
      onOpenChange={(v) => {
        if (v && somenteLeitura) {
          toast(t("A cadência está no ar. Para editar os passos ou as configurações, pause primeiro."));
          return;
        }
        setAberto(v);
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-80 p-1" align="center">
        <p className="px-2 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-text-muted">
          {t("Adicionar passo")}
        </p>
        {ORDEM_DOS_TIPOS.map((tipo) => {
          const v = VISUAL_DO_PASSO[tipo];
          return (
            <button
              key={tipo}
              type="button"
              data-testid={`opcao-${tipo}`}
              className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-accent-soft"
              onClick={() => {
                onInserir(ponto, tipo);
                setAberto(false);
              }}
            >
              <IconeDoPasso tipo={tipo} pequeno />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-text">{t(v.rotulo)}</span>
                <span className="block text-xs text-text-muted">{t(v.descricao)}</span>
              </span>
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

function BotaoAqui({ ponto, ...props }: Props & { ponto: PontoDeInsercao }) {
  const t = useT();
  return (
    <div className="flex justify-center">
      <MenuDeInserir ponto={ponto} {...props}>
        <Button size="sm" variant="ghost" data-testid={`inserir-${ponto.lista}-${ponto.indice}`}>
          <Plus aria-hidden />
          {t("Adicionar passo aqui")}
        </Button>
      </MenuDeInserir>
    </div>
  );
}

/** O quadrado de 40px do protótipo (`.kb__icon`) com o ícone do tipo. */
function IconeDoPasso({ tipo, pequeno = false }: { tipo: TipoDePasso; pequeno?: boolean }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted",
        pequeno ? "size-8" : "size-10",
      )}
      aria-hidden
    >
      {tipo === "email" ? (
        <IconeDoMenu nome="mail" pequeno />
      ) : tipo === "espera" ? (
        <Clock className="size-4" />
      ) : tipo === "ramo" ? (
        <IconeDoMenu nome="route" pequeno />
      ) : tipo === "tarefa" ? (
        <IconeDoMenu nome="checks" pequeno />
      ) : (
        <svg viewBox="0 0 24 24" className="size-5">
          <path fill="var(--color-canal-whatsapp)" d={CAMINHO_WHATSAPP} />
        </svg>
      )}
    </span>
  );
}

/** A linha de baixo do cartão, no texto do protótipo. */
function resumoDoCartao(p: Passo, t: (s: string) => string): string {
  const dias = (n: number) => `${n} ${t(plural(n, "dia útil", "dias úteis"))}`;
  switch (p.tipo) {
    case "email":
      if (p.mesmaConversa) return t("Re: assunto do e-mail anterior");
      return `${t("Assunto:")} ${p.assunto.trim() || t("Sem assunto")}`;
    case "espera":
      return dias(p.diasUteis);
    case "ramo": {
      const ate = `${t("até")} ${p.condicao.dentroDeDias} ${t(plural(p.condicao.dentroDeDias, "dia", "dias"))}`;
      if (p.condicao.tipo === "abriu") {
        return `${t("Abriu o e-mail anterior")} · ${t("pelo menos")} ${p.condicao.vezes} ${t(plural(p.condicao.vezes, "vez", "vezes"))} · ${ate}`;
      }
      if (p.condicao.tipo === "clicou") return `${t("Clicou em um link do e-mail anterior")} · ${ate}`;
      return `${t("Respondeu o e-mail")} · ${ate}`;
    }
    case "whatsapp":
      return p.mensagem.trim() || t("Mensagem ainda não escrita");
    case "tarefa":
      return `${p.titulo.trim() || t("Tarefa sem título")} · ${dias(p.prazoDias)}`;
  }
}

function CartaoDoPasso({
  passo,
  lista,
  indice,
  numeros,
  erros,
  selecionado,
  somenteLeitura,
  onSelecionar,
  onDuplicar,
  onExcluir,
  onInserir,
}: Props & { passo: Passo; lista: IdDaLista; indice: number }) {
  const t = useT();
  const v = VISUAL_DO_PASSO[passo.tipo];
  const problemas = erros.get(passo.id) ?? [];
  const n = numeros.get(passo.id) ?? 0;
  const [inserirEm, setInserirEm] = useState<PontoDeInsercao | null>(null);
  const pausePrimeiro = () =>
    toast(t("A cadência está no ar. Para editar os passos ou as configurações, pause primeiro."));

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-surface",
        selecionado === passo.id && "ring-2 ring-accent-500 ring-offset-2 ring-offset-bg",
        problemas.length > 0 && "border-error",
      )}
      data-testid={`passo-${passo.id}`}
    >
      <div className="flex items-center justify-between gap-2 p-5">
        <button
          type="button"
          onClick={() => onSelecionar(passo.id)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-hidden"
        >
          <IconeDoPasso tipo={passo.tipo} />
          <span className="min-w-0">
            <b className="block text-sm font-semibold">
              {n}. {t(v.rotulo)}
            </b>
            <span className="block truncate text-[13px] text-text-muted">{resumoDoCartao(passo, t)}</span>
          </span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="w-10 px-0 lg:w-8 max-lg:hidden" variant="ghost" aria-label={t("Ações")} data-testid={`acoes-${passo.id}`}>
              <DotsThree weight="bold" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onSelecionar(passo.id)}>
              <PencilSimple size={14} aria-hidden className="mr-2" /> {t("Editar")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => (somenteLeitura ? pausePrimeiro() : onDuplicar(passo.id))}>
              <Copy size={14} aria-hidden className="mr-2" /> {t("Duplicar")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => (somenteLeitura ? pausePrimeiro() : setInserirEm({ lista, indice }))}
            >
              <Plus size={14} aria-hidden className="mr-2" /> {t("Adicionar passo antes")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => (somenteLeitura ? pausePrimeiro() : setInserirEm({ lista, indice: indice + 1 }))}
            >
              <Plus size={14} aria-hidden className="mr-2" /> {t("Adicionar passo depois")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-error-fg focus:text-error-fg"
              onSelect={() => (somenteLeitura ? pausePrimeiro() : onExcluir(passo.id))}
            >
              <Trash size={14} aria-hidden className="mr-2" /> {t("Excluir")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {/* Celular (protótipo `#/cadencias/<id>`, regra 621): as MESMAS ações do
            passo numa folha de baixo. */}
        <MenuDaLinhaNoCelular
          testId={`acoes-no-celular-${passo.id}`}
          titulo={t("Ações")}
          opcoes={[
            { chave: "editar", rotulo: t("Editar"), icone: <PencilSimple size={20} aria-hidden />, aoEscolher: () => onSelecionar(passo.id) },
            { chave: "duplicar", rotulo: t("Duplicar"), icone: <Copy size={20} aria-hidden />, aoEscolher: () => (somenteLeitura ? pausePrimeiro() : onDuplicar(passo.id)) },
            { chave: "antes", rotulo: t("Adicionar passo antes"), icone: <Plus size={20} aria-hidden />, aoEscolher: () => (somenteLeitura ? pausePrimeiro() : setInserirEm({ lista, indice })) },
            { chave: "depois", rotulo: t("Adicionar passo depois"), icone: <Plus size={20} aria-hidden />, aoEscolher: () => (somenteLeitura ? pausePrimeiro() : setInserirEm({ lista, indice: indice + 1 })) },
            { chave: "excluir", rotulo: t("Excluir"), icone: <Trash size={20} aria-hidden />, perigo: true, aoEscolher: () => (somenteLeitura ? pausePrimeiro() : onExcluir(passo.id)) },
          ]}
        />
      </div>
      {inserirEm && (
        <div className="border-t border-border px-5 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-muted">{t("Adicionar passo")}</p>
          <div className="flex flex-wrap gap-2">
            {ORDEM_DOS_TIPOS.map((tipo) => (
              <Button
                key={tipo}
                size="sm"
                variant="outline"
                onClick={() => {
                  onInserir(inserirEm, tipo);
                  setInserirEm(null);
                }}
              >
                {t(VISUAL_DO_PASSO[tipo].rotulo)}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setInserirEm(null)}>
              {t("Cancelar")}
            </Button>
          </div>
        </div>
      )}
      {problemas.length > 0 && (
        <p className="border-t border-error/30 bg-error-bg px-5 py-2 text-xs text-error-fg">{t(problemas[0] ?? "")}</p>
      )}
    </div>
  );
}

function CartaoDoGatilho({
  configuracao,
  onClick,
}: {
  configuracao: ConfiguracaoDaCadencia;
  onClick: () => void;
}) {
  const t = useT();
  const tag = configuracao.tagDoSegmento.trim();
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-dashed border-border bg-surface p-5 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500"
      data-testid="gatilho-cadencia"
    >
      <b className="block text-sm font-semibold">{t("Gatilho de inscrição")}</b>
      <span className="block text-[13px] text-text-muted">
        {t("Inscrição manual na aba Inscrições e atividade")}
        {tag && ` · ${tag}`}
      </span>
      <span className="block text-[13px] text-text-muted">
        {t("Somente leads desta empresa com e-mail disponível.")}
      </span>
    </button>
  );
}

function CartaoDoFim({
  configuracao,
  onClick,
}: {
  configuracao: ConfiguracaoDaCadencia;
  onClick: () => void;
}) {
  const t = useT();
  const p = configuracao.paradas;
  const motivos = [
    p.respondeu && t("responder"),
    p.bounce && t("o e-mail voltar"),
    p.descadastro && t("se descadastrar"),
    p.ganhoOuPerdido && t("o card for para ganho ou perdido"),
  ].filter(Boolean) as string[];
  const lista =
    motivos.length > 1 ? `${motivos.slice(0, -1).join(", ")} ${t("ou")} ${motivos.at(-1)}` : (motivos[0] ?? "");
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-dashed border-border bg-surface p-5 text-left"
      data-testid="fim-cadencia"
    >
      <b className="block text-sm font-semibold">{t("Fim da cadência")}</b>
      {lista && (
        <span className="block text-[13px] text-text-muted">
          {t("Para antes se o lead")} {lista}
        </span>
      )}
    </button>
  );
}
