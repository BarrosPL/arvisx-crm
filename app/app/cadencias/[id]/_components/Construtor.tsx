"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Aviso } from "@/components/ui/aviso";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CabecalhoDaTela, VoltarPara } from "@/components/operacao/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useCadencia } from "@/hooks/cadencias/useCadencias";
import { useT } from "@/hooks/i18n/useT";
import {
  atualizarPasso,
  duplicarPasso,
  encontrarPasso,
  haEmailAntes,
  inserirPasso,
  passoVazio,
  removerPasso,
  validarPassos,
} from "@/lib/cadencias/arvore";
import { problemasParaAtivar } from "@/lib/cadencias/ativacao";
import { Atividade } from "./Atividade";
import type { Cadencia, Passo } from "@/lib/cadencias/tipos";
import { Check, Pause } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";
import { listaDeAbasSegmentadaNoCelular } from "@/components/area/FolhaDeOpcoes";
import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";
import { AbaConfiguracoes } from "./AbaConfiguracoes";
import { CanvasDoFluxo } from "./CanvasDoFluxo";
import { PainelDoPasso } from "./PainelDoPasso";

type Aba = "fluxo" | "configuracoes" | "atividade";

/**
 * Número de cada passo como o protótipo conta: o caminho que a pessoa lê. Cada
 * lado do ramo continua a partir do ramo (Sim: 4; Não: 4, 5), em vez de uma
 * contagem única que daria 5 e 6 ao lado "Não".
 */
function numerarComoOPrototipo(passos: Passo[]): Map<string, number> {
  const mapa = new Map<string, number>();
  const visitar = (lista: Passo[], inicio: number) => {
    lista.forEach((p, i) => {
      const n = inicio + i;
      mapa.set(p.id, n);
      if (p.tipo === "ramo") {
        visitar(p.sim, n + 1);
        visitar(p.nao, n + 1);
      }
    });
  };
  visitar(passos, 1);
  return mapa;
}

export function Construtor({ id }: { id: string }) {
  const t = useT();
  const { cadencia, salvar, carregando, mudandoStatus } = useCadencia(id);
  const [aba, setAba] = useState<Aba>("fluxo");
  const [selecionado, setSelecionado] = useState<string | null>(null);

  const numeros = useMemo(() => numerarComoOPrototipo(cadencia?.passos ?? []), [cadencia?.passos]);
  const erros = useMemo(
    () => validarPassos(cadencia?.passos ?? []) as Map<string, string[]>,
    [cadencia?.passos],
  );

  if (carregando) {
    return <Skeleton className="m-6 h-[600px]" />;
  }
  if (!cadencia) {
    return (
      <Card className="m-6 p-8 text-center">
        <p className="text-sm text-text-muted">{t("Cadência não encontrada.")}</p>
        <Button asChild variant="outline" className="mt-3">
          <Link href="/app/cadencias">{t("Voltar às cadências")}</Link>
        </Button>
      </Card>
    );
  }

  const ativa = cadencia.status === "ativa";
  // Cadência no ar não se edita pelo canvas: mudar um passo com lead no meio
  // do caminho é decisão que o backend vai tratar (versão nova). Pausa primeiro.
  const somenteLeitura = ativa || mudandoStatus;
  const passoAberto = selecionado ? encontrarPasso(cadencia.passos, selecionado) : null;
  const mudar = (patch: Partial<Cadencia>) => salvar({ ...cadencia, ...patch });

  const ativar = async () => {
    const gerais = problemasParaAtivar(cadencia, t);
    if (gerais.length > 0 || erros.size > 0) {
      const primeiro = gerais[0] ?? t("Há passos com problema — eles estão marcados em vermelho.");
      toast.error(primeiro);
      if (gerais.length === 0) setAba("fluxo");
      return;
    }
    const salvo = await mudar({ status: "ativa" });
    if (!salvo) return;
    setSelecionado(null);
    toast.success(t("Cadência ativada."));
  };

  const abas: { id: Aba; rotulo: string }[] = [
    { id: "fluxo", rotulo: t("Fluxo") },
    { id: "configuracoes", rotulo: t("Configurações") },
    { id: "atividade", rotulo: t("Inscrições e atividade") },
  ];

  const titulos = {
    ativa: t("ATIVA"),
    pausada: t("PAUSADA"),
  } as Record<string, string>;

  return (
    // Protótipo `#/cadencias/c1` (K.page): voltar, título com as ações à direita,
    // nome e estado em duas colunas, o aviso de "no ar", as abas sublinhadas e o
    // fluxo numa coluna central. A página rola inteira, como as outras.
    <div className="flex flex-col gap-6" data-testid="construtor-cadencia">
      {/* Celular (protótipo `#/cadencias/<id>`): barra da sub-tela com voltar e o
          nome; Pausar e Revisar e ativar no rodapé fixo (os MESMOS botões). */}
      <BarraDaSubtela voltar={{ href: "/app/cadencias", rotulo: t("Cadências") }} titulo={cadencia.nome || t("Cadência")} />
      <div className="max-lg:hidden">
        <VoltarPara href="/app/cadencias" rotulo={t("Cadências")} />
      </div>
      <CabecalhoDaTela
        titulo={<span className="max-lg:sr-only">{cadencia.nome || t("Cadência")}</span>}
        acoes={
          <AcaoPrincipalNoCelular par testId="rodape-da-cadencia">
            <Button
              variant="outline"
              disabled={!ativa || mudandoStatus}
              onClick={async () => {
                if (!(await mudar({ status: "pausada" }))) return;
                toast(t("Cadência pausada. Nenhum e-mail novo sai até você ativar de novo."));
              }}
              data-testid="pausar-cadencia"
            >
              <Pause aria-hidden /> {t("Pausar")}
            </Button>
            <Button
              disabled={mudandoStatus}
              onClick={ativa ? () => toast(t("A cadência já está ativa.")) : ativar}
              data-testid="ativar-cadencia"
            >
              <Check aria-hidden /> {t("Revisar e ativar")}
            </Button>
          </AcaoPrincipalNoCelular>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">{t("Nome da cadência")}</span>
          <Input
            value={cadencia.nome}
            readOnly={somenteLeitura}
            onChange={(e) => mudar({ nome: e.target.value })}
            data-testid="nome-cadencia"
          />
        </label>
        <div className="grid content-start gap-1.5">
          <span className="text-sm font-semibold">{t("A cadência está")}</span>
          <div>
            <Badge variant={ativa ? "success" : "neutral"} data-testid="estado-cadencia">
              {titulos[cadencia.status] ?? t("DESATIVADA")}
            </Badge>
          </div>
        </div>
      </div>

      {ativa && (
        <Aviso tipo="info">
          {t("A cadência está no ar. Para editar os passos ou as configurações, pause primeiro.")}
        </Aviso>
      )}

      {/* Celular (regra 619): as abas viram o segmentado. */}
      <nav className={cn("flex max-w-full gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]", listaDeAbasSegmentadaNoCelular(3))} role="tablist" aria-label={t("Seções da cadência")}>
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            data-state={aba === a.id ? "active" : "inactive"}
            onClick={() => setAba(a.id)}
            className={cn(
              "relative inline-flex min-h-11 items-center px-3 text-sm font-semibold whitespace-nowrap transition-colors",
              aba === a.id
                ? "text-text after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-[2px] after:bg-ouro"
                : "text-text-subtle hover:text-text",
            )}
          >
            {a.rotulo}
          </button>
        ))}
      </nav>

      <div className="flex min-w-0 items-start gap-4">
        {aba === "fluxo" && (
          <>
            <div className="min-w-0 flex-1">
            <CanvasDoFluxo
              passos={cadencia.passos}
              configuracao={cadencia.configuracao}
              numeros={numeros}
              erros={erros}
              selecionado={selecionado}
              somenteLeitura={somenteLeitura}
              onSelecionar={setSelecionado}
              onAbrirConfiguracoes={() => setAba("configuracoes")}
              onInserir={(ponto, tipo) => {
                const novo = passoVazio(tipo);
                mudar({ passos: inserirPasso(cadencia.passos, ponto, novo) });
                setSelecionado(novo.id);
              }}
              onDuplicar={(pid) => mudar({ passos: duplicarPasso(cadencia.passos, pid) })}
              onExcluir={(pid) => {
                mudar({ passos: removerPasso(cadencia.passos, pid) });
                if (selecionado === pid) setSelecionado(null);
              }}
            />
            </div>
            {passoAberto && (
              <PainelDoPasso
                key={passoAberto.id}
                passo={passoAberto}
                numero={numeros.get(passoAberto.id) ?? 0}
                erros={erros.get(passoAberto.id) ?? []}
                podeResponderNaMesmaConversa={haEmailAntes(cadencia.passos, passoAberto.id)}
                somenteLeitura={somenteLeitura}
                onMudar={(p) => mudar({ passos: atualizarPasso(cadencia.passos, p.id, p) })}
                onExcluir={() => {
                  mudar({ passos: removerPasso(cadencia.passos, passoAberto.id) });
                  setSelecionado(null);
                }}
                onFechar={() => setSelecionado(null)}
              />
            )}
          </>
        )}
        {aba === "configuracoes" && (
          <div className="min-w-0 flex-1">
            <AbaConfiguracoes
              configuracao={cadencia.configuracao}
              somenteLeitura={somenteLeitura}
              onMudar={(configuracao) => mudar({ configuracao })}
            />
          </div>
        )}
        {aba === "atividade" && (
          <div className="min-w-0 flex-1">
            <Atividade id={id} ativa={ativa} />
          </div>
        )}
      </div>
    </div>
  );
}
