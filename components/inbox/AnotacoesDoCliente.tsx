"use client";

/**
 * ANOTAÇÕES DO CLIENTE — o bloco de notas da equipe, na lateral do Inbox.
 *
 * O texto livre que a equipe quer ter à mão durante a conversa: dados da
 * empresa do cliente, combinados, preferências de entrega. Sem tela nova e
 * sem tabela nova: é o MESMO campo "Observações da equipe" da aba Diagnóstico
 * da ficha (`diag_observacoes`, `lib/contacts/diagnostico-do-contato.ts`).
 * Escrever aqui aparece lá, e vice-versa — uma fonte só.
 *
 * Esse campo é o recado DA EQUIPE: a ferramenta do agente não o escreve
 * (`CAMPOS_DO_AGENTE`), então a IA nunca apaga a anotação de uma pessoa.
 *
 * Salvar RELÊ a ficha e troca só esta chave (`aplicarDiagnostico`): o PATCH do
 * contato substitui o `custom_fields` inteiro, e o que outra pessoa gravou
 * nesse meio-tempo nos outros campos não pode sumir.
 */
import { useState } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useContact } from "@/hooks/contacts/useContact";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  aplicarDiagnostico,
  autoriaDoUsuario,
  lerDiagnostico,
  TETO_DO_DIAGNOSTICO,
  textosDoDiagnostico,
} from "@/lib/contacts/diagnostico-do-contato";
import type { Contact } from "@/lib/types/contacts";
import { PencilSimple as Pencil, Plus } from "@/lib/ui/icons";

import { SecaoDoPainel } from "./SecaoDoPainel";

interface Props {
  contactId: string;
  usuarioId: string;
  /** Atendente ou acima, fora do suporte só-leitura e com o contato não anonimizado. */
  podeEditar: boolean;
  /**
   * No painel da conversa o bloco é uma seção recolhível (`SecaoDoPainel`),
   * com o título e o lápis na faixa da seção, como no protótipo. O dossiê do
   * funil continua com o cabeçalho próprio (padrão).
   */
  noPainel?: boolean;
}

export function AnotacoesDoCliente({ contactId, usuarioId, podeEditar, noPainel = false }: Props) {
  const t = useT();
  const { data, isLoading, refetch } = useContact(contactId);
  const atualizar = useUpdateContact(contactId);
  // null closes the editor. An empty string is a draft that clears the note.
  const [texto, setTexto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const anotacao = lerDiagnostico(data?.data?.custom_fields).observacoes ?? "";

  /*
   * O contato ANONIMIZADO não aceita escrita — o `PATCH` devolve 403 e o
   * `custom_fields` dele já foi zerado pelo gatilho da LGPD. Oferecer lápis aí
   * seria um botão que só sabe falhar; a leitura continua, dizendo o que há
   * (nada). Quem chama só responde por papel e suporte: a anonimização é dado
   * da FICHA, e é este componente quem a lê.
   */
  const podeEscrever = podeEditar && data?.data?.is_anonymized !== true;

  function abrir() {
    setTexto(anotacao);
  }

  // O PAINEL DA CONVERSA (protótipo `sideSec("anotacoes")`): a anotação à
  // vista com o lápis ao lado e, embaixo, o campo com "Adicionar anotação",
  // que acrescenta uma linha nova ao fim do MESMO texto (uma fonte só).
  const [nova, setNova] = useState("");
  const juntada = anotacao.trim() ? `${anotacao.trimEnd()}
${nova.trim()}` : nova.trim();
  const cabeNoTeto = juntada.length <= TETO_DO_DIAGNOSTICO.observacoes;

  // `textoFinal` vem do editor (o padrão) ou do "Adicionar anotação" do painel.
  async function salvar(textoFinal: string | null = texto) {
    if (textoFinal === null) return;
    setSalvando(true);
    try {
      let relido: Contact;
      try {
        relido = (await apiClient.get<{ data: Contact }>(`/api/v1/contacts/${contactId}`)).data;
      } catch (err) {
        showApiError(err);
        return;
      }
      const atuais = textosDoDiagnostico(lerDiagnostico(relido.custom_fields));
      await atualizar.mutateAsync({
        custom_fields: aplicarDiagnostico(
          relido.custom_fields,
          atuais,
          { ...atuais, observacoes: textoFinal },
          autoriaDoUsuario(usuarioId),
        ),
      });
      toast.success(t("Anotação salva."));
      // Fecha o editor só se a pessoa não mexeu no texto durante o salvamento.
      setTexto((current) => current === texto ? null : current);
      setNova((current) => current === nova ? "" : current);
    } catch {
      // `useUpdateContact` já mostrou o erro da API.
    } finally {
      setSalvando(false);
    }
  }

  const lapis =
    podeEscrever && texto === null && anotacao ? (
      <button
        type="button"
        onClick={abrir}
        title={t("Editar anotação")}
        aria-label={t("Editar anotação")}
        data-testid="editar-anotacao"
        className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-md p-1 text-text-muted hover:bg-surface-elevated hover:text-text"
      >
        <Pencil className="size-3.5" />
      </button>
    ) : null;

  const corpo = isLoading ? (
        <Skeleton className="mt-2 h-14 w-full" />
      ) : !data?.data ? (
        <div className="mt-2 space-y-2">
          <p role="alert" className="text-xs text-error-fg">{t("Erro ao carregar contato.")}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : texto !== null ? (
        <div className="mt-2 space-y-2">
          <Textarea
            autoFocus
            rows={5}
            value={texto}
            maxLength={TETO_DO_DIAGNOSTICO.observacoes}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={t("Ex.: empresa de enxoval em Recife, compra no atacado todo mês, entregar à tarde.")}
            aria-label={t("Anotações do cliente")}
            data-testid="texto-da-anotacao"
            className="text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-text-muted">
              {texto.length}/{TETO_DO_DIAGNOSTICO.observacoes}
            </span>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => setTexto(null)} disabled={salvando}>
                {t("Cancelar")}
              </Button>
              <Button size="sm" onClick={() => void salvar()} disabled={salvando} data-testid="salvar-anotacao">
                {t("Salvar")}
              </Button>
            </div>
          </div>
        </div>
      ) : anotacao ? (
        <p
          className="mt-2 rounded-md border border-warning/40 bg-warning-bg p-2 text-xs whitespace-pre-wrap wrap-anywhere text-warning-fg"
          data-testid="anotacao-do-cliente"
        >
          {anotacao}
        </p>
      ) : podeEscrever ? (
        <Button
          size="sm"
          variant="outline"
          className="mt-2 w-full text-xs"
          onClick={abrir}
          data-testid="adicionar-anotacao"
        >
          <Plus className="mr-1 size-3.5" />
          {t("Adicionar anotação")}
        </Button>
      ) : (
        <p className="mt-2 text-xs text-text-muted">{t("Nenhuma anotação sobre este cliente.")}</p>
      );

  if (noPainel) {
    const corpoDoPainel =
      isLoading || texto !== null ? (
        corpo
      ) : (
        <div className="grid gap-2.5">
          {anotacao ? (
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-[13px] whitespace-pre-wrap wrap-anywhere text-text" data-testid="anotacao-do-cliente">
                {anotacao}
              </p>
              {lapis}
            </div>
          ) : !podeEscrever ? (
            <p className="text-xs text-text-muted">{t("Nenhuma anotação sobre este cliente.")}</p>
          ) : null}
          {podeEscrever ? (
            <>
              <Textarea
                rows={3}
                value={nova}
                onChange={(e) => setNova(e.target.value)}
                placeholder={t("Ex.: empresa de enxoval em Recife, compra no atacado todo mês, entregar à tarde.")}
                aria-label={t("Nova anotação")}
                data-testid="nova-anotacao"
              />
              {!cabeNoTeto && (
                <p className="text-xs text-error-fg">
                  {t("A anotação passa do limite de {n} caracteres.").replace(
                    "{n}",
                    String(TETO_DO_DIAGNOSTICO.observacoes),
                  )}
                </p>
              )}
              <Button
                size="sm"
                variant="outline"
                className="justify-self-start"
                // Como no protótipo, o botão fica aceso: vazio, ele leva ao campo.
                disabled={salvando || !cabeNoTeto}
                onClick={() => {
                  if (!nova.trim()) {
                    document.querySelector<HTMLTextAreaElement>("[data-testid=nova-anotacao]")?.focus();
                    return;
                  }
                  void salvar(juntada);
                }}
                data-testid="adicionar-anotacao"
              >
                {t("Adicionar anotação")}
              </Button>
            </>
          ) : null}
        </div>
      );
    return (
      <SecaoDoPainel id="anotacoes" testId="inbox-anotacoes" titulo={t("Anotações do cliente")}>
        <div className="min-w-0 [&>*:first-child]:mt-0">{corpoDoPainel}</div>
      </SecaoDoPainel>
    );
  }

  return (
    <section data-testid="inbox-anotacoes" className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-text">{t("Anotações do cliente")}</h3>
        {lapis}
      </div>
      {corpo}
    </section>
  );
}
