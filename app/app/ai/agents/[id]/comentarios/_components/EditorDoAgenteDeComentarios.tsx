"use client";
/**
 * O editor do agente de comentários (spec `agente-de-comentarios.md`, seção
 * 9.1): o cabeçalho com Publicar / Pausar, as abas como sub-telas com endereço
 * próprio e o conteúdo da aba aberta. Mesmos componentes das telas de agentes
 * que já existem (Card, Badge, Button, AlertDialog); o redesenho do protótipo
 * vem depois, numa entrega só de visual.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { OperacaoDoAgente, RegraDaTela } from "@/lib/comentarios/agentes/servidor";
import {
  ABAS_DO_AGENTE_DE_COMENTARIOS,
  enderecoDaAba,
  type AbaDoAgenteDeComentarios,
  type TaxaDeAprovacao,
} from "@/lib/comentarios/agentes/tela";
import { CaretLeft, CircleNotch } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { pauseAgentAction, unpauseAgentAction } from "../../../_actions";
import { AbaAcoes } from "./AbaAcoes";
import { AbaAutonomia } from "./AbaAutonomia";
import { AbaConhecimento } from "./AbaConhecimento";
import { AbaInstrucoes } from "./AbaInstrucoes";
import { AbaLimites } from "./AbaLimites";
import { AbaRedes } from "./AbaRedes";
import { AbaTestar } from "./AbaTestar";
import { fraseDoErro } from "./salvar";
import type {
  AgenteDaTela,
  ConexaoDaTela,
  CredencialDaTela,
  FonteDaTela,
  FunilDaTela,
  VersaoDaTela,
} from "./tipos";

export interface PropsDoEditor {
  aba: AbaDoAgenteDeComentarios;
  podeMudar: boolean;
  agente: AgenteDaTela;
  publicada: VersaoDaTela | null;
  rascunho: VersaoDaTela | null;
  operacao: OperacaoDoAgente;
  regras: RegraDaTela[];
  regrasDeOutros: Array<{ agent_id: string; channel_session_id: string; padrao: boolean }>;
  conexoes: ConexaoDaTela[];
  funis: FunilDaTela[];
  fontes: FonteDaTela[];
  credenciais: CredencialDaTela[];
  taxa: TaxaDeAprovacao;
}

type Estado = "publicado" | "pausado" | "rascunho";

function estadoDoAgente(a: AgenteDaTela): Estado {
  if (a.published_version_id === null) return "rascunho";
  return a.paused_at === null ? "publicado" : "pausado";
}

const ROTULO_DO_ESTADO: Record<Estado, string> = {
  publicado: "No ar",
  pausado: "Pausado",
  rascunho: "Rascunho",
};
const SELO_DO_ESTADO: Record<Estado, "success" | "warning" | "neutral"> = {
  publicado: "success",
  pausado: "warning",
  rascunho: "neutral",
};

export function EditorDoAgenteDeComentarios(props: PropsDoEditor) {
  const t = useT();
  const router = useRouter();
  const { agente, rascunho, publicada, podeMudar } = props;
  const estado = estadoDoAgente(agente);
  const [confirmandoPublicar, setConfirmandoPublicar] = useState(false);
  const [ocupado, setOcupado] = useState<"publicar" | "pausar" | null>(null);
  const [, startTransition] = useTransition();

  async function publicar() {
    if (!rascunho) return;
    setOcupado("publicar");
    try {
      await apiClient.post(`/api/v1/ai/agents/${agente.id}/publish`, { version_id: rascunho.id });
      toast.success(t("Agente publicado."));
      setConfirmandoPublicar(false);
      startTransition(() => router.refresh());
    } catch (erro) {
      toast.error(fraseDoErro(erro, t("Não foi possível publicar. Confira as instruções e o modelo e tente de novo.")));
    } finally {
      setOcupado(null);
    }
  }

  async function pausarOuRetomar() {
    setOcupado("pausar");
    try {
      const r = estado === "pausado" ? await unpauseAgentAction(agente.id) : await pauseAgentAction(agente.id);
      if (!r.ok) throw new Error(r.message ?? r.error);
      toast.success(estado === "pausado" ? t("Agente de volta ao ar.") : t("Agente pausado."));
      startTransition(() => router.refresh());
    } catch {
      toast.error(t("Não foi possível mudar o estado do agente. Tente de novo."));
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="flex flex-col gap-6" data-testid="editor-do-agente-de-comentarios">
      <div className="flex flex-col gap-3">
        <Link href="/app/ai/agents" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <CaretLeft size={14} aria-hidden /> {t("Agentes")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold" title={agente.nome}>
                {agente.nome}
              </h1>
              <Badge variant="info">{t("Comentários")}</Badge>
              <Badge variant={SELO_DO_ESTADO[estado]} data-testid="estado-do-agente">
                {t(ROTULO_DO_ESTADO[estado])}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {t("Responde aos comentários do Instagram e da página do Facebook. Ele não atende conversas.")}
            </p>
            {rascunho && publicada && (
              <p className="mt-1 text-xs text-muted-foreground" data-testid="aviso-de-rascunho">
                {t("Há mudanças nas instruções ou no conhecimento que ainda não foram publicadas.")}
              </p>
            )}
          </div>
          {podeMudar && (
            <div className="flex shrink-0 flex-wrap gap-2">
              {estado !== "rascunho" && (
                <Button variant="outline" disabled={ocupado !== null} onClick={() => void pausarOuRetomar()}>
                  {ocupado === "pausar" && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
                  {estado === "pausado" ? t("Retomar") : t("Pausar")}
                </Button>
              )}
              <Button
                data-testid="publicar-agente"
                disabled={!rascunho || ocupado !== null}
                onClick={() => setConfirmandoPublicar(true)}
                title={rascunho ? undefined : t("Nada novo para publicar.")}
              >
                {t("Publicar")}
              </Button>
            </div>
          )}
        </div>
      </div>

      <nav aria-label={t("Partes do agente")} className="flex flex-wrap gap-1 border-b">
        {ABAS_DO_AGENTE_DE_COMENTARIOS.map((a) => (
          <Link
            key={a.id}
            href={enderecoDaAba(agente.id, a.id)}
            aria-current={a.id === props.aba ? "page" : undefined}
            data-testid={`aba-${a.id}`}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              a.id === props.aba
                ? "border-accent font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t(a.rotulo)}
          </Link>
        ))}
      </nav>

      <ConteudoDaAba {...props} />

      <AlertDialog open={confirmandoPublicar} onOpenChange={(aberto) => !aberto && setConfirmandoPublicar(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Publicar o agente de comentários?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Os comentários que chegarem a partir de agora, nas conexões marcadas em Redes, passam por estas instruções. Os comentários antigos não são processados.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado === "publicar"}>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirmar-publicacao"
              disabled={ocupado === "publicar"}
              onClick={(e) => {
                e.preventDefault();
                void publicar();
              }}
            >
              {ocupado === "publicar" && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
              {t("Publicar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ConteudoDaAba(props: PropsDoEditor) {
  const somenteLeitura = !props.podeMudar;
  const base = props.rascunho ?? props.publicada;
  switch (props.aba) {
    case "instrucoes":
      return (
        <AbaInstrucoes
          agente={props.agente}
          base={base}
          rascunho={props.rascunho}
          credenciais={props.credenciais}
          somenteLeitura={somenteLeitura}
        />
      );
    case "conhecimento":
      return (
        <AbaConhecimento
          agentId={props.agente.id}
          base={base}
          rascunho={props.rascunho}
          fontes={props.fontes}
          somenteLeitura={somenteLeitura}
        />
      );
    case "redes":
      return (
        <AbaRedes
          agentId={props.agente.id}
          conexoes={props.conexoes}
          regras={props.regras}
          regrasDeOutros={props.regrasDeOutros}
          somenteLeitura={somenteLeitura}
        />
      );
    case "acoes":
      return (
        <AbaAcoes agentId={props.agente.id} operacao={props.operacao} funis={props.funis} somenteLeitura={somenteLeitura} />
      );
    case "autonomia":
      return (
        <AbaAutonomia agentId={props.agente.id} operacao={props.operacao} taxa={props.taxa} somenteLeitura={somenteLeitura} />
      );
    case "limites":
      return <AbaLimites agentId={props.agente.id} operacao={props.operacao} somenteLeitura={somenteLeitura} />;
    case "testar":
      return (
        <AbaTestar
          agentId={props.agente.id}
          versao={base}
          conexoes={props.conexoes}
          somenteLeitura={somenteLeitura}
        />
      );
  }
}
