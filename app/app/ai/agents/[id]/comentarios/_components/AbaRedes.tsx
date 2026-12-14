"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { Card } from "@/components/ui/card";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { RegraDaTela } from "@/lib/comentarios/agentes/servidor";
import { CircleNotch } from "@/lib/ui/icons";

import { RegraDialog } from "./RegraDialog";
import { fraseDoErro } from "./salvar";
import type { ConexaoDaTela } from "./tipos";

const ROTULO_DO_MODO: Record<ConexaoDaTela["modo"], string> = {
  off: "Desligado",
  registrar: "Registrando",
  real: "Ativo",
};
const SELO_DO_MODO: Record<ConexaoDaTela["modo"], "neutral" | "info" | "success"> = {
  off: "neutral",
  registrar: "info",
  real: "success",
};
const ROTULO_DA_REDE: Record<ConexaoDaTela["rede"], string> = {
  instagram: "Instagram",
  facebook: "Página do Facebook",
};

/** O resumo de uma regra, numa linha. */
function resumoDaRegra(r: RegraDaTela, t: (s: string) => string): string {
  if (r.padrao) return t("Todos os comentários desta conexão que nenhuma outra regra pegar");
  const partes: string[] = [];
  if (r.filtro_publicacoes.length > 0) partes.push(`${r.filtro_publicacoes.length} ${t("publicações")}`);
  if (r.filtro_anuncios.length > 0) partes.push(`${r.filtro_anuncios.length} ${t("anúncios")}`);
  if (r.filtro_palavras.length > 0) partes.push(`${t("palavras:")} ${r.filtro_palavras.slice(0, 5).join(", ")}`);
  return partes.join(" · ");
}

/**
 * Aba Redes (seção 9.1 com a REGRA DE ROTEAMENTO das decisões do dono): as
 * conexões de comentários da empresa, cada uma com o modo atual e o atalho para
 * Conexões, e as regras deste agente em cada uma — padrão (uma por conexão) ou
 * filtros por publicação, anúncio e palavra, com prioridade. A regra se edita
 * num modal sobre a tela.
 */
export function AbaRedes({
  agentId,
  conexoes,
  regras,
  regrasDeOutros,
  somenteLeitura,
}: {
  agentId: string;
  conexoes: ConexaoDaTela[];
  regras: RegraDaTela[];
  regrasDeOutros: Array<{ agent_id: string; channel_session_id: string; padrao: boolean }>;
  somenteLeitura: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [editando, setEditando] = useState<{ conexao: ConexaoDaTela; regra: RegraDaTela | null } | null>(null);
  const [tirando, setTirando] = useState<RegraDaTela | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function tirar() {
    if (!tirando) return;
    setOcupado(true);
    try {
      await apiClient.delete(`/api/v1/ai/agents/${agentId}/comentarios/regras/${tirando.id}`);
      toast.success(t("O agente não atende mais esta conexão."));
      setTirando(null);
      router.refresh();
    } catch (erro) {
      toast.error(fraseDoErro(erro, t("Não foi possível tirar a regra. Tente de novo.")));
    } finally {
      setOcupado(false);
    }
  }

  if (conexoes.length === 0) {
    return (
      <Card className="flex max-w-3xl flex-col items-start gap-2 p-6">
        <p className="text-sm">{t("A empresa ainda não conectou Instagram nem página do Facebook.")}</p>
        <Button asChild variant="outline">
          <Link href="/app/connections">{t("Abrir Conexões")}</Link>
        </Button>
      </Card>
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {t(
          "Escolha em quais conexões este agente responde. Com mais de um agente na mesma conexão, vale a regra com filtro que casar primeiro (prioridade 1 vem antes); a regra padrão pega o resto.",
        )}
      </p>
      {conexoes.map((c) => {
        const regra = regras.find((r) => r.channel_session_id === c.id) ?? null;
        const outros = regrasDeOutros.filter((r) => r.channel_session_id === c.id);
        const outroTemPadrao = outros.some((r) => r.padrao);
        return (
          <Card key={c.id} className="flex flex-col gap-3 p-4" data-testid={`conexao-${c.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{c.nome}</span>
                <span className="text-xs text-muted-foreground">{t(ROTULO_DA_REDE[c.rede])}</span>
                <Badge variant={SELO_DO_MODO[c.modo]}>{t(ROTULO_DO_MODO[c.modo])}</Badge>
              </div>
              <Link href="/app/connections" className="text-xs text-accent underline-offset-2 hover:underline">
                {t("Mudar o modo em Conexões")}
              </Link>
            </div>
            {c.modo === "off" && (
              <p className="text-xs text-muted-foreground">
                {t("Com os comentários desligados nesta conexão, nada chega ao agente.")}
              </p>
            )}
            {regra ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3" data-testid="regra-do-agente">
                <div className="flex min-w-0 flex-col">
                  <span className="text-sm">
                    {regra.padrao ? t("Regra padrão") : `${t("Prioridade")} ${regra.prioridade}`}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{resumoDaRegra(regra, t)}</span>
                </div>
                {!somenteLeitura && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditando({ conexao: c, regra })}>
                      {t("Editar")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setTirando(regra)}>
                      {t("Parar de atender")}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              !somenteLeitura && (
                <div>
                  <Button
                    size="sm"
                    data-testid={`atender-${c.id}`}
                    onClick={() => setEditando({ conexao: c, regra: null })}
                  >
                    {t("Atender esta conexão")}
                  </Button>
                </div>
              )
            )}
            {outros.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {outros.length === 1
                  ? t("Outro agente de comentários também atende esta conexão.")
                  : `${outros.length} ${t("outros agentes de comentários também atendem esta conexão.")}`}{" "}
                {outroTemPadrao && t("Um deles já tem a regra padrão.")}
              </p>
            )}
          </Card>
        );
      })}

      {editando && (
        <RegraDialog
          agentId={agentId}
          conexao={editando.conexao}
          regra={editando.regra}
          outroTemPadrao={regrasDeOutros.some((r) => r.channel_session_id === editando.conexao.id && r.padrao)}
          onFechar={() => setEditando(null)}
          onSalvou={() => {
            setEditando(null);
            router.refresh();
          }}
        />
      )}

      <AlertDialog open={tirando !== null} onOpenChange={(aberto) => !aberto && setTirando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Parar de atender esta conexão?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Os próximos comentários desta conexão não passam mais por este agente. O que ele já sugeriu continua na tela Comentários.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado}>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={ocupado}
              onClick={(e) => {
                e.preventDefault();
                void tirar();
              }}
            >
              {ocupado && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
              {t("Parar de atender")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
