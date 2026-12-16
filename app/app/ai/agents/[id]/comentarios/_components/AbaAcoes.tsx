"use client";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/hooks/i18n/useT";
import type { OperacaoDoAgente } from "@/lib/comentarios/agentes/servidor";
import { INTERRUPTORES_DA_TELA, type CampoDoInterruptor } from "@/lib/comentarios/agentes/tela";
import { CircleNotch } from "@/lib/ui/icons";

import type { FunilDaTela } from "./tipos";
import { useOperacao } from "./useOperacao";

type Formulario = Pick<
  OperacaoDoAgente,
  | CampoDoInterruptor
  | "pipeline_id"
  | "stage_id"
  | "responder_respostas"
  | "preco_em_publico"
  | "tambem_em_anuncios"
>;

function formularioDe(o: OperacaoDoAgente): Formulario {
  return {
    responder_publico: o.responder_publico,
    chamar_no_privado: o.chamar_no_privado,
    criar_lead: o.criar_lead,
    ocultar_ofensivo: o.ocultar_ofensivo,
    passar_para_equipe: o.passar_para_equipe,
    pipeline_id: o.pipeline_id,
    stage_id: o.stage_id,
    responder_respostas: o.responder_respostas,
    preco_em_publico: o.preco_em_publico,
    tambem_em_anuncios: o.tambem_em_anuncios,
  };
}

const OUTRAS_ESCOLHAS = [
  {
    campo: "tambem_em_anuncios",
    rotulo: "Também em anúncios",
    frase: "Responde comentários feitos nos anúncios pagos da empresa, além das publicações.",
  },
  {
    campo: "responder_respostas",
    rotulo: "Responder respostas",
    frase: "Responde também quando alguém comenta dentro da conversa de outro comentário.",
  },
  {
    campo: "preco_em_publico",
    rotulo: "Preço em público",
    frase: "Pode dizer o preço na resposta pública, só se ele estiver no catálogo ou no conhecimento da empresa.",
  },
] as const;

/**
 * Aba Ações (seção 9.1): os cinco interruptores, cada um com a frase do que faz,
 * o funil e a etapa de "Criar contato e negócio" (obrigatório ao ligar) e as
 * três escolhas de onde e como responder. Tudo é operação: vale na hora.
 */
export function AbaAcoes({
  agentId,
  operacao: inicial,
  funis,
  somenteLeitura,
}: {
  agentId: string;
  operacao: OperacaoDoAgente;
  funis: FunilDaTela[];
  somenteLeitura: boolean;
}) {
  const t = useT();
  const { operacao, salvando, salvar } = useOperacao(agentId, inicial);
  const [form, setForm] = useState<Formulario>(() => formularioDe(operacao));
  const funil = funis.find((f) => f.id === form.pipeline_id) ?? null;
  const faltaFunil = form.criar_lead && form.pipeline_id === null;
  const mudou = JSON.stringify(form) !== JSON.stringify(formularioDe(operacao));
  const travado = somenteLeitura || salvando;

  function mudar(campo: keyof Formulario, valor: boolean | string | null) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card className="flex flex-col gap-4 p-4">
        <div>
          <h2 className="text-sm font-medium">{t("O que o agente pode fazer")}</h2>
          <p className="text-xs text-muted-foreground">
            {t("Desligado, o agente nunca sugere essa ação, mesmo que o comentário peça.")}
          </p>
        </div>
        {INTERRUPTORES_DA_TELA.map((i) => (
          <div key={i.campo} className="flex flex-col gap-2">
            <div className="flex items-start gap-3">
              <Switch
                id={`acao-${i.campo}`}
                data-testid={`interruptor-${i.campo}`}
                checked={form[i.campo]}
                disabled={travado}
                onCheckedChange={(v) => mudar(i.campo, v)}
              />
              <div className="flex flex-col">
                <Label htmlFor={`acao-${i.campo}`}>{t(i.rotulo)}</Label>
                <p className="text-xs text-muted-foreground">{t(i.frase)}</p>
              </div>
            </div>
            {i.campo === "criar_lead" && form.criar_lead && (
              <div className="ml-12 flex flex-wrap gap-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="funil-do-lead">{t("Funil")}</Label>
                  <select
                    id="funil-do-lead"
                    data-testid="funil-do-lead"
                    className="rounded-md border bg-background p-2 text-sm"
                    disabled={travado}
                    value={form.pipeline_id ?? ""}
                    onChange={(e) => {
                      mudar("pipeline_id", e.target.value === "" ? null : e.target.value);
                      mudar("stage_id", null);
                    }}
                  >
                    <option value="">{t("Escolha o funil")}</option>
                    {funis.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="etapa-do-lead">{t("Etapa")}</Label>
                  <select
                    id="etapa-do-lead"
                    className="rounded-md border bg-background p-2 text-sm"
                    disabled={travado || funil === null}
                    value={form.stage_id ?? ""}
                    onChange={(e) => mudar("stage_id", e.target.value === "" ? null : e.target.value)}
                  >
                    <option value="">{t("Primeira etapa do funil")}</option>
                    {(funil?.etapas ?? []).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nome}
                      </option>
                    ))}
                  </select>
                </div>
                {faltaFunil && (
                  <p className="w-full text-xs text-destructive" role="alert">
                    {t("Para criar contato e negócio, escolha o funil.")}
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <h2 className="text-sm font-medium">{t("Onde e como responder")}</h2>
        {OUTRAS_ESCOLHAS.map((o) => (
          <div key={o.campo} className="flex items-start gap-3">
            <Switch
              id={`escolha-${o.campo}`}
              checked={form[o.campo]}
              disabled={travado}
              onCheckedChange={(v) => mudar(o.campo, v)}
            />
            <div className="flex flex-col">
              <Label htmlFor={`escolha-${o.campo}`}>{t(o.rotulo)}</Label>
              <p className="text-xs text-muted-foreground">{t(o.frase)}</p>
            </div>
          </div>
        ))}
      </Card>

      {!somenteLeitura && (
        <div className="flex gap-2">
          <Button
            data-testid="salvar-acoes"
            disabled={!mudou || faltaFunil || salvando}
            onClick={() => void salvar(form)}
          >
            {salvando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {t("Salvar")}
          </Button>
          <Button variant="outline" disabled={!mudou || salvando} onClick={() => setForm(formularioDe(operacao))}>
            {t("Desfazer")}
          </Button>
        </div>
      )}
    </div>
  );
}
