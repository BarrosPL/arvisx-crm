"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CobrarDialog } from "@/components/pagamentos/CobrarDialog";
import { useT } from "@/hooks/i18n/useT";
import { chaveDosRascunhos, useRascunhoAssistido } from "@/hooks/inbox/useRascunhoAssistido";
import { motivoDoVeto } from "@/lib/agent-engine/agent/sugestao-de-resposta";
import { Sparkle } from "@/lib/ui/icons";

/**
 * O QUE ESTAVA ERRADO — os chips do modal "Rejeitar sugestão" do protótipo
 * (`M['rejeitar-sugestao']`). Viram o começo do feedback que a rota grava; o
 * comentário livre vem depois.
 */
const MOTIVOS_DA_REJEICAO = ["Tom", "Informação errada", "Cedo demais", "Faltou contexto"] as const;

export function ReplyReviewPanel({
  conversationId,
  disabled,
  onUsar,
}: {
  conversationId: string;
  disabled?: boolean;
  /**
   * "Usar" — leva o texto sugerido para o campo do compositor, onde a pessoa
   * edita e envia como qualquer mensagem (o "Usar" do `.composer__suggest`).
   * Editar a sugestão acontece ali: o bloco mostra o texto como o protótipo,
   * sem campo próprio.
   */
  onUsar?: (texto: string) => void;
}) {
  const t = useT(),
    qc = useQueryClient(),
    key = chaveDosRascunhos(conversationId);
  // A MESMA consulta que o `Composer` usa para decidir se este bloco existe
  // (issue #3027): uma chave, um cache, dois leitores.
  const { sugestao: draft } = useRascunhoAssistido(conversationId);
  const [busy, setBusy] = useState(false),
    // O modal "Rejeitar sugestão" (protótipo): os chips do que estava errado e
    // o comentário viram o feedback que a rota grava.
    [rejeitando, setRejeitando] = useState(false),
    [motivos, setMotivos] = useState<string[]>([]),
    [comentario, setComentario] = useState(""),
    [cobrando, setCobrando] = useState(false),
    // Só o ERRO mora aqui: a confirmação virou toast (ver `decide`), porque o
    // bloco inteiro sai da tela quando a sugestão é decidida.
    [notice, setNotice] = useState<{ draftId: string; message: string } | null>(null),
    // Revisar antes de aprovar: o texto editado aqui é o que "Aprovar e enviar"
    // entrega (o POST já aceita `body`). Por rascunho, para não vazar de um para outro.
    [edits, setEdits] = useState<Record<string, string>>({}),
    [editando, setEditando] = useState<string | null>(null),
    // O comentário OPCIONAL de quem aprova (decisão do Lucas, 23/12: nenhuma
    // função some). Mora na revisão aberta por "Editar", embaixo do texto, e
    // vai como `feedback` no mesmo POST do "Aprovar e enviar".
    [comentarioAoAprovar, setComentarioAoAprovar] = useState<Record<string, string>>({});
  const body = draft ? (edits[draft.id] ?? draft.edited_body ?? draft.original_body ?? "") : "";
  // A causa do veto, em linguagem de quem opera (issue #2975).
  const motivo = draft ? motivoDoVeto(draft.error_code) : null;
  // Pendente COM texto e COM código de veto de envio (doc de decisão 234).
  const barrada = draft?.status === "pending" && draft.original_body?.trim() ? motivo : null;
  async function decide(action: "approve" | "reject", feedback = "") {
    if (!draft) return;
    setBusy(true);
    setNotice(null);
    try {
      await apiClient.post(`/api/v1/ai/replies/${draft.id}`, {
        action,
        revision: draft.revision,
        body,
        feedback,
      });
      // A CONFIRMAÇÃO VAI PARA O TOAST (issue #3027): o bloco inteiro sai
      // quando a sugestão é enviada ou descartada.
      toast.success(
        action === "approve"
          ? t("Resposta aprovada. Acompanhe o envio aqui.")
          : t("Sugestão rejeitada. O feedback será usado na próxima sugestão."),
      );
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      showApiError(e);
      setNotice({
        draftId: draft.id,
        message: t("Confira se a conversa mudou antes de aprovar novamente."),
      });
      await qc.invalidateQueries({ queryKey: key });
    } finally {
      setBusy(false);
    }
  }
  const statuses: Record<string, string> = {
    generating: "Preparando sugestão…",
    pending: "Resposta sugerida",
    approved: "Resposta aprovada: aguardando envio",
    sending: "Enviando resposta aprovada…",
    sent: "Resposta aprovada enviada",
    dismissed: "Sugestão rejeitada",
    stale: "Sugestão obsoleta: a conversa mudou",
    failed: "Não foi possível concluir a sugestão ou o envio",
  };
  // O `.composer__suggest` do protótipo (o `#review` do "Sugerir resposta"):
  // caixa ouro com o ✧, "Assistência do agente · Resposta sugerida", o texto
  // com "Sugestão da IA:" em negrito, a frase do que aprovar faz e, à direita,
  // Usar · Aprovar e enviar · Rejeitar.
  const pendente = draft?.status === "pending";
  // Um literal por chip: a cerca do espanhol cobra chave por chave.
  const rotuloDoMotivo: Record<(typeof MOTIVOS_DA_REJEICAO)[number], string> = {
    Tom: t("Tom"),
    "Informação errada": t("Informação errada"),
    "Cedo demais": t("Cedo demais"),
    "Faltou contexto": t("Faltou contexto"),
  };
  const feedbackDaRejeicao = [
    motivos.map((m) => rotuloDoMotivo[m as (typeof MOTIVOS_DA_REJEICAO)[number]] ?? m).join(", "),
    comentario.trim(),
  ]
    .filter(Boolean)
    .join(" — ");
  return (
    <section
      className="mb-2 flex flex-wrap items-start gap-x-2.5 gap-y-2 rounded-[10px] border border-ouro-linha bg-ouro-fundo px-3 py-2.5 text-[13px]"
      aria-label={t("Assistência do agente")}
    >
      <Sparkle size={16} className="mt-0.5 shrink-0 text-ouro-texto" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs text-text-muted">
          <span>{t("Assistência do agente")}</span>
          {draft && (
            <>
              {" · "}
              <span>{t(statuses[draft.status] ?? "Assistência do agente")}</span>
            </>
          )}
        </p>
        {draft && (
          <>
            {pendente && editando === draft.id ? (
              <>
                <Textarea
                  aria-label={t("Resposta sugerida")}
                  value={body}
                  onChange={(e) => setEdits({ ...edits, [draft.id]: e.target.value })}
                  disabled={disabled || busy}
                  rows={3}
                  className="bg-surface"
                />
                <Input
                  aria-label={t("Feedback para a próxima sugestão")}
                  placeholder={`${t("Feedback para a próxima sugestão")} (${t("Opcional")})`}
                  value={comentarioAoAprovar[draft.id] ?? ""}
                  onChange={(e) =>
                    setComentarioAoAprovar({ ...comentarioAoAprovar, [draft.id]: e.target.value })
                  }
                  disabled={disabled || busy}
                  maxLength={1000}
                  className="bg-surface"
                />
              </>
            ) : (
              body && (
                <p data-testid="texto-sugerido" className="wrap-anywhere whitespace-pre-wrap text-text">
                  <b className="font-semibold text-ouro-texto">{t("Sugestão da IA:")}</b> {body}
                </p>
              )
            )}
            {pendente && (
              <p className="text-xs text-text-muted">
                {t(
                  "Aprovar envia somente este texto. Não altera dados, agenda ou a autonomia do agente.",
                )}
              </p>
            )}
            {pendente && (
              // As decisões do `#review` do protótipo, debaixo do texto: ao
              // lado dele espremiam a sugestão numa coluna estreita.
              <div className="flex flex-wrap gap-2 pt-0.5">
                {/* O `btn--gold` do protótipo: ouro sobre ouro, com a linha marcando o botão. */}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-ouro-linha bg-ouro-fundo font-semibold text-ouro-texto hover:bg-surface hover:text-ouro-texto"
                  disabled={disabled || busy || !body.trim()}
                  onClick={() => decide("approve", (comentarioAoAprovar[draft.id] ?? "").trim())}
                >
                  {t("Aprovar e enviar")}
                </Button>
                {editando !== draft.id && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled || busy}
                    onClick={() => setEditando(draft.id)}
                  >
                    {t("Editar")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled || busy}
                  onClick={() => {
                    setMotivos([]);
                    setComentario("");
                    setRejeitando(true);
                  }}
                >
                  {t("Rejeitar")}
                </Button>
              </div>
            )}
            {barrada?.causa && (
              <p className="text-xs text-text-muted">
                {t(
                  "Uma versão anterior desta sugestão foi barrada: {causa}. Confira antes de enviar.",
                ).replace("{causa}", t(barrada.causa))}
              </p>
            )}
            {draft.proposals.length > 0 && (
              <details className="text-xs">
                <summary>{t("Ações propostas: precisam de autorização separada")}</summary>
                <p>{t("Abra a ação correspondente no CRM ou na agenda para confirmar.")}</p>
                <ul>
                  {draft.proposals.map((p, i) => (
                    <li key={i}>
                      {p.tool === "crm_solicitar_pagamento" ? (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {t("Cobrar o cliente nesta conversa")}
                          <Button type="button" size="sm" variant="outline" disabled={disabled || busy} onClick={() => setCobrando(true)}>
                            {t("Cobrar")}
                          </Button>
                        </span>
                      ) : (
                        p.tool
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {cobrando && <CobrarDialog conversationId={conversationId} onClose={() => setCobrando(false)} />}
            {draft.status === "failed" && (
              <div className="space-y-0.5">
                {/* O TIPO antes da frase (issue #2975). */}
                {motivo?.tipo && (
                  <p className="text-xs tracking-wide text-text-muted uppercase">
                    {t(motivo.tipo)}
                  </p>
                )}
                <p className="text-xs">
                  {motivo
                    ? t(motivo.texto)
                    : t("Confira a configuração do agente e tente gerar novamente.")}
                </p>
              </div>
            )}
          </>
        )}
        {draft && notice && notice.draftId === draft.id && (
          <p role="status" className="text-xs">
            {notice.message}
          </p>
        )}
      </div>
      {/* O "Usar" do `.composer__suggest`, à direita do texto. */}
      {pendente && onUsar && body.trim() ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="shrink-0 border-ouro-linha bg-ouro-fundo font-semibold text-ouro-texto hover:bg-surface hover:text-ouro-texto"
          disabled={disabled || busy}
          title={t("Leva o texto para o campo de mensagem, para você editar e enviar.")}
          onClick={() => onUsar(body)}
        >
          {t("Usar")}
        </Button>
      ) : null}
      <Dialog open={rejeitando} onOpenChange={setRejeitando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Rejeitar sugestão")}</DialogTitle>
            <DialogDescription>{t("O feedback será usado na próxima sugestão.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5" role="group" aria-label={t("O que estava errado")}>
              <span className="text-sm font-medium">{t("O que estava errado")}</span>
              <div className="flex flex-wrap gap-1.5">
                {MOTIVOS_DA_REJEICAO.map((m) => (
                  <Chip
                    key={m}
                    ligado={motivos.includes(m)}
                    onClick={() =>
                      setMotivos((atual) => (atual.includes(m) ? atual.filter((x) => x !== m) : [...atual, m]))
                    }
                  >
                    {rotuloDoMotivo[m]}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`feedback-${conversationId}`}>{t("Feedback para a próxima sugestão")}</Label>
              <Textarea
                id={`feedback-${conversationId}`}
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                maxLength={900}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejeitando(false)}>
              {t("Cancelar")}
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={async () => {
                setRejeitando(false);
                await decide("reject", feedbackDaRejeicao.slice(0, 1000));
              }}
            >
              {t("Rejeitar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
