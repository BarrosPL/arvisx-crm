"use client";
/**
 * A FOLHA DE OPÇÕES do celular (protótipo mobile-novo: `#sheet` com linhas
 * `.opt`, o `dmenu` de `m-desk.js`). É a folha que abre do "…" do topo
 * ("Mais ações", regra 616), do botão "Mais ações (n)" no corpo (regra 637) e
 * do "…" das abas que não cabem ("Mais abas", regra 619).
 *
 * É um `Dialog` comum: abaixo de `lg` a casca o desenha como folha de baixo
 * (`.ds-modal` em `app/globals.css`). Estas peças só aparecem abaixo de `lg`
 * (o gatilho é `lg:hidden`, e `MaisAcoesDoTopo` só desenha no celular), então
 * o desktop não muda.
 *
 * Cada opção chama a MESMA função do botão do desktop (`aoEscolher`) ou leva ao
 * MESMO endereço (`href`): nada de caminho novo, só lugar novo.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { Check, DotsThree } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export interface OpcaoDaFolha {
  /** Chave estável (o texto serve quando é único). */
  chave?: string;
  /** Texto já traduzido. */
  rotulo: ReactNode;
  /** Linha de explicação embaixo do rótulo (`.opt__text small`). */
  detalhe?: ReactNode;
  icone?: ReactNode;
  href?: string;
  aoEscolher?: () => void;
  /** `.opt--danger`: apagar, desconectar… */
  perigo?: boolean;
  desabilitada?: boolean;
  /** A opção atual (aba aberta): marca com o visto (`aria-current`). */
  atual?: boolean;
  /** Mostra o espaço do visto à esquerda (lista de abas). */
  comVisto?: boolean;
}

const CLASSE_DA_OPCAO =
  "flex min-h-14 w-full cursor-pointer items-center gap-3.5 rounded-md border-0 bg-transparent px-3 text-left text-base text-text no-underline active:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-default disabled:opacity-45 [&_svg]:shrink-0 [&_svg]:text-text-muted";

export function FolhaDeOpcoes({
  aberta,
  aoMudar,
  titulo,
  descricao,
  opcoes,
  testId,
}: {
  aberta: boolean;
  aoMudar: (aberta: boolean) => void;
  titulo: ReactNode;
  descricao?: ReactNode;
  opcoes: OpcaoDaFolha[];
  testId?: string;
}) {
  return (
    <Dialog open={aberta} onOpenChange={aoMudar}>
      <DialogContent data-testid={testId} className="gap-2">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descricao ? <DialogDescription>{descricao}</DialogDescription> : null}
        </DialogHeader>
        <div className="-mx-1 grid gap-0.5" role="list">
          {opcoes.map((o, i) => {
            const conteudo = (
              <>
                {o.comVisto ? (
                  o.atual ? (
                    <Check size={18} aria-hidden className="text-ouro" />
                  ) : (
                    <span aria-hidden className="inline-block size-[18px]" />
                  )
                ) : (
                  o.icone
                )}
                <span className="grid min-w-0 flex-1">
                  <span className={cn("wrap-anywhere", o.perigo && "text-destructive")}>{o.rotulo}</span>
                  {o.detalhe ? <small className="text-[13px] leading-[1.3] text-text-subtle">{o.detalhe}</small> : null}
                </span>
              </>
            );
            const chave = o.chave ?? (typeof o.rotulo === "string" ? o.rotulo : String(i));
            const classe = cn(CLASSE_DA_OPCAO, o.perigo && "[&_svg]:text-destructive");
            return (
              <div role="listitem" key={chave}>
                {o.href && !o.desabilitada ? (
                  <Link
                    href={o.href}
                    className={classe}
                    aria-current={o.atual ? "page" : undefined}
                    onClick={() => aoMudar(false)}
                  >
                    {conteudo}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={classe}
                    disabled={o.desabilitada}
                    aria-current={o.atual ? "true" : undefined}
                    onClick={() => {
                      aoMudar(false);
                      o.aoEscolher?.();
                    }}
                  >
                    {conteudo}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Regra 637: num grupo de 4 ou mais botões, 2 ficam (o principal primeiro) e o
 * resto vai para "Mais ações (n)" → folha. Este é o botão (`btn--sm btn--ghost`),
 * só abaixo de `lg`. Sem opção, nada é desenhado.
 */
export function BotaoMaisAcoes({
  opcoes,
  titulo,
  className,
  testId,
}: {
  opcoes: OpcaoDaFolha[];
  titulo?: ReactNode;
  className?: string;
  testId?: string;
}) {
  const t = useT();
  const [aberta, setAberta] = useState(false);
  if (opcoes.length === 0) return null;
  return (
    <>
      <button
        type="button"
        data-testid={testId}
        onClick={() => setAberta(true)}
        className={cn(
          "inline-flex h-11 shrink-0 cursor-pointer items-center justify-center self-start rounded-sm border-0 bg-transparent px-3 text-[13px] font-semibold whitespace-nowrap text-text active:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden lg:hidden",
          className,
        )}
      >
        {t("Mais ações")} ({opcoes.length})
      </button>
      <FolhaDeOpcoes
        aberta={aberta}
        aoMudar={setAberta}
        titulo={titulo ?? t("Mais ações")}
        opcoes={opcoes}
        testId={testId ? `${testId}-folha` : undefined}
      />
    </>
  );
}

/**
 * Regra 616: as ações da página que não são a principal vão para o "…" do topo
 * do celular → folha "Mais ações". Desenhado no cabeçalho da casca
 * (`AcoesDoTopo`), só abaixo de `lg`.
 */
export function MaisAcoesDoTopo({
  opcoes,
  titulo,
  testId,
}: {
  opcoes: OpcaoDaFolha[];
  titulo?: ReactNode;
  testId?: string;
}) {
  const t = useT();
  const [aberta, setAberta] = useState(false);
  if (opcoes.length === 0) return null;
  return (
    <AcoesDoTopo>
      <button
        type="button"
        data-testid={testId}
        aria-label={t("Mais ações")}
        onClick={() => setAberta(true)}
        className={CLASSE_DO_BOTAO_DO_TOPO}
      >
        <DotsThree size={22} aria-hidden />
      </button>
      <FolhaDeOpcoes
        aberta={aberta}
        aoMudar={setAberta}
        titulo={titulo ?? t("Mais ações")}
        opcoes={opcoes}
        testId={testId ? `${testId}-folha` : undefined}
      />
    </AcoesDoTopo>
  );
}

/**
 * Regra 619: as abas viram um segmentado (`.qseg`) no celular; as que não cabem
 * saem da fileira e ficam no "…" ("Mais abas") → folha com todas as abas, a
 * atual marcada. As classes vão SÓ na `TabsList` (alcançam as abas por
 * `[role=tab]`), para cada `TabsTrigger` seguir com o texto de sempre. As
 * primeiras `visiveis` abas ficam na fileira; das outras, só a atual.
 */
const SEGMENTADO_BASE = [
  "max-lg:grid max-lg:w-full max-lg:grid-flow-col max-lg:auto-cols-[minmax(0,auto)] max-lg:justify-stretch max-lg:gap-0.5 max-lg:overflow-visible max-lg:rounded-[11px] max-lg:border-0 max-lg:bg-surface-elevated max-lg:p-[3px]",
  "max-lg:[&>[role=tab]]:h-9 max-lg:[&>[role=tab]]:min-h-9 max-lg:[&>[role=tab]]:min-w-0 max-lg:[&>[role=tab]]:rounded-[9px] max-lg:[&>[role=tab]]:px-1.5 max-lg:[&>[role=tab]]:text-[13.5px]",
  "max-lg:[&>[role=tab][data-state=active]]:bg-surface max-lg:[&>[role=tab][data-state=active]]:shadow-sm max-lg:[&>[role=tab][data-state=active]]:after:hidden",
].join(" ");
const FORA_DA_FILEIRA: Record<2 | 3 | 4, string> = {
  2: "max-lg:[&>[role=tab]:nth-child(n+3):not([data-state=active])]:hidden",
  3: "max-lg:[&>[role=tab]:nth-child(n+4):not([data-state=active])]:hidden",
  4: "max-lg:[&>[role=tab]:nth-child(n+5):not([data-state=active])]:hidden",
};
export function listaDeAbasSegmentadaNoCelular(visiveis: 2 | 3 | 4 = 3): string {
  return `${SEGMENTADO_BASE} ${FORA_DA_FILEIRA[visiveis]}`;
}

export function BotaoMaisAbas({
  abas,
  aoEscolher,
  titulo,
  testId,
}: {
  abas: { valor: string; rotulo: ReactNode; atual: boolean; desabilitada?: boolean }[];
  aoEscolher: (valor: string) => void;
  titulo?: ReactNode;
  testId?: string;
}) {
  const t = useT();
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid={testId}
        aria-label={t("Mais abas")}
        onClick={() => setAberta(true)}
        className="grid h-9 w-9 cursor-pointer place-items-center rounded-[9px] border-0 bg-transparent text-text-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden lg:hidden"
      >
        <DotsThree size={18} aria-hidden />
      </button>
      <FolhaDeOpcoes
        aberta={aberta}
        aoMudar={setAberta}
        titulo={titulo ?? t("Mais abas")}
        testId={testId ? `${testId}-folha` : undefined}
        opcoes={abas.map((a) => ({
          chave: a.valor,
          rotulo: a.rotulo,
          atual: a.atual,
          comVisto: true,
          desabilitada: a.desabilitada,
          aoEscolher: () => aoEscolher(a.valor),
        }))}
      />
    </>
  );
}
