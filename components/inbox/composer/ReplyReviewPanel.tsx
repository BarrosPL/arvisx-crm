"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api/client";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { chaveDosRascunhos, useRascunhoAssistido } from "@/hooks/inbox/useRascunhoAssistido";
import { motivoDoVeto } from "@/lib/agent-engine/agent/sugestao-de-resposta";
import { Sparkle } from "@/lib/ui/icons";
export function ReplyReviewPanel({
  conversationId,
  disabled,
}: {
  conversationId: string;
  disabled?: boolean;
}) {
  const t = useT(),
    qc = useQueryClient(),
    key = chaveDosRascunhos(conversationId);
  // A MESMA consulta que o `Composer` usa para decidir se este bloco existe
  // (issue #3027): uma chave, um cache, dois leitores. Antes dele montar o bloco
  // só quando há sugestão, `drafts[0]` era escolhido aqui — o critério não mudou,
  // mudou só quem pergunta.
  const { sugestao: draft } = useRascunhoAssistido(conversationId);
  const [edits, setEdits] = useState<Record<string, string>>({}),
    [feedback, setFeedback] = useState(""),
    [busy, setBusy] = useState(false),
    // Só o ERRO mora aqui: a confirmação virou toast (ver `decide`), porque o
    // bloco inteiro sai da tela quando a sugestão é decidida.
    [notice, setNotice] = useState<{ draftId: string; message: string } | null>(null);
  const body = draft ? (edits[draft.id] ?? draft.edited_body ?? draft.original_body ?? "") : "";
  // A causa do veto, em linguagem de quem opera (issue #2975): sem código
  // conhecido, a frase genérica de sempre continua sendo a verdade.
  const motivo = draft ? motivoDoVeto(draft.error_code) : null;
  // Pendente COM texto e COM código de veto de envio (doc de decisão 234): a
  // prévia barrou uma versão anterior e a sugestão oferecida veio depois. Só os
  // vetos de envio têm `causa`; paradas e `unknown_preview_tool` não barram
  // versão nenhuma. O aviso não diz que ESTE texto é a reescrita: o rascunho
  // grava só `impediments[0]`, e a barrada pode ter sido outra mensagem.
  const barrada = draft?.status === "pending" && draft.original_body?.trim() ? motivo : null;
  // O "Sugerir resposta" (gerar de novo) não mora mais aqui: no design
  // "Órbita" ele é o botão de texto da linha Responder | Nota interna
  // (`DraftReplyButton`), visível com ou sem este bloco — um botão só.
  async function decide(action: "approve" | "reject") {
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
      // A CONFIRMAÇÃO VAI PARA O TOAST (issue #3027).
      //
      // Ela nasceu inline, dentro deste bloco, porque quem rejeita costuma pedir
      // outra sugestão em seguida e a tela esvaziava em silêncio. Só que agora o
      // bloco INTEIRO sai quando a sugestão é enviada ou descartada — o aviso
      // inline morreria junto com ele, e o silêncio voltaria. Toast sobrevive à
      // saída do bloco, e é onde as outras confirmações da tela já moram.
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
        message: t(
          "Sua edição foi preservada. Confira se a conversa mudou antes de aprovar novamente.",
        ),
      });
      await qc.invalidateQueries({ queryKey: key });
    } finally {
      setBusy(false);
    }
  }
  const statuses: Record<string, string> = {
    generating: "Preparando sugestão…",
    pending: "Sugestão para revisar",
    approved: "Resposta aprovada: aguardando envio",
    sending: "Enviando resposta aprovada…",
    sent: "Resposta aprovada enviada",
    dismissed: "Sugestão rejeitada",
    stale: "Sugestão obsoleta: a conversa mudou",
    failed: "Não foi possível concluir a sugestão ou o envio",
  };
  // Design "Órbita": o `.composer__suggest` do protótipo — caixa ouro com o ✧,
  // o texto da sugestão no meio e as decisões à direita.
  const pendente = draft?.status === "pending";
  return (
    <section
      className="mb-2 flex flex-wrap items-start gap-x-2.5 gap-y-2 rounded-[10px] border border-ouro-linha bg-ouro-fundo px-3 py-2.5 text-[13px]"
      aria-label={t("Assistência do agente")}
    >
      <Sparkle size={16} className="mt-0.5 shrink-0 text-ouro-texto" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1.5">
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
            {body && (
              <Textarea
                aria-label={t("Resposta sugerida")}
                value={body}
                onChange={(e) => setEdits({ ...edits, [draft.id]: e.target.value })}
                disabled={disabled || busy || !pendente}
                rows={3}
                className="border-ouro-linha bg-surface"
              />
            )}
            <p className="text-xs text-text-muted">
              {t(
                "Aprovar envia somente este texto. Não altera dados, agenda ou a autonomia do agente.",
              )}
            </p>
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
                    <li key={i}>{p.tool}</li>
                  ))}
                </ul>
              </details>
            )}
            {pendente && (
              <Input
                aria-label={t("Feedback para a próxima sugestão")}
                placeholder={t("Feedback para a próxima sugestão")}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                maxLength={1000}
                className="border-ouro-linha bg-surface"
              />
            )}
            {draft.status === "failed" && (
              <div className="space-y-0.5">
                {/* O TIPO antes da frase (issue #2975): uma frase solta obriga a
                    procurar o assunto no meio do texto, e é o tipo que responde
                    "isto é sobre o contato, o texto, o número ou o anexo?". */}
                {motivo?.tipo && (
                  <p className="text-[10px] tracking-wide text-text-muted uppercase">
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
        {/*
          O aviso de ERRO continua inline, amarrado ao rascunho que ele explica:
          "sua edição foi preservada" só faz sentido ao lado do texto preservado —
          como toast, ele chegaria depois, sem o bloco à vista para conferir.

          A confirmação de sucesso NÃO passa por aqui: ela é toast (ver `decide`),
          porque quando a sugestão sai da tela (enviada ou descartada) este bloco
          sai junto, e o aviso inline sairia com ele.
        */}
        {draft && notice && notice.draftId === draft.id && (
          <p role="status" className="text-xs">
            {notice.message}
          </p>
        )}
      </div>
      {pendente && (
        <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:justify-end">
          {/* O `btn--gold` do protótipo: ouro sobre ouro, com a linha marcando o botão. */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-ouro-linha bg-ouro-fundo font-semibold text-ouro-texto hover:bg-surface hover:text-ouro-texto"
            disabled={disabled || busy || !body.trim()}
            onClick={() => decide("approve")}
          >
            {t("Aprovar e enviar")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || busy}
            onClick={() => decide("reject")}
          >
            {t("Rejeitar")}
          </Button>
        </div>
      )}
    </section>
  );
}
