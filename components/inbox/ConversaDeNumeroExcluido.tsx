"use client";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useT } from "@/hooks/i18n/useT";
import { useContinuarPorOutroNumero } from "@/hooks/inbox/useContinuarPorOutroNumero";
import { useNumeroDeEnvio, type OpcaoDeNumeroDeEnvio } from "@/hooks/inbox/useNumeroDeEnvio";
import { nomeDoCanal } from "@/lib/channels/estado";
import { numeroDaConversaForaDaLista } from "@/lib/inbox/outros-numeros";

interface Props {
  conversationId: string;
  channelSessionId: string;
  contactId: string;
  onAbrirConversa: (id: string) => void;
}

/** "Comercial (+55 11 …)" — o nome e o telefone, quando os dois existem. */
function rotuloDoNumero(n: OpcaoDeNumeroDeEnvio, t: (texto: string) => string): string {
  const nome = nomeDoCanal(n, t);
  const telefone = n.phone_number?.trim();
  return telefone && telefone !== nome ? `${nome} (${telefone})` : nome;
}

/**
 * A conversa é de um número EXCLUÍDO — e o compositor diz, antes do envio, por
 * onde a mensagem vai sair.
 *
 * Antes, quem respondia o histórico de um número antigo só descobria depois de
 * escrever: a mensagem falhava com "Esse número foi excluído da Central de
 * Conexões". Agora o envio é levado à conversa do mesmo contato no número
 * certo (`POST /api/v1/messages`), e esta faixa conta qual é esse número, com a
 * MESMA regra do servidor (`useNumeroDeEnvio`).
 *
 * Quando nenhuma regra decide entre dois números, a faixa vira o seletor: a
 * escolha abre (ou reabre) a conversa naquele número, e o atendimento segue lá.
 */
export function ConversaDeNumeroExcluido({ conversationId, channelSessionId, contactId, onAbrirConversa }: Props) {
  const t = useT();
  const { data: sessoes, isError } = useChannelSessions();
  const foraDaLista = !isError && numeroDaConversaForaDaLista(sessoes, channelSessionId);
  const { data } = useNumeroDeEnvio(conversationId, foraDaLista);
  const continuar = useContinuarPorOutroNumero();
  const [escolhido, setEscolhido] = useState("");

  if (!foraDaLista || !data?.arquivada) return null;

  const historico = t("Esta conversa é do histórico de {nome}, um número excluído.").replace(
    "{nome}",
    nomeDoCanal(data.numero_excluido, t),
  );

  return (
    <div
      role="status"
      data-testid="conversa-de-numero-excluido"
      className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/40 px-4 py-2 text-sm"
    >
      {data.destino ? (
        <>
          <span>
            {historico}{" "}
            {t("Sua mensagem vai pelo número {numero}.").replace("{numero}", rotuloDoNumero(data.destino, t))}
          </span>
          {data.destino.conversation_id && (
            <Button
              size="sm"
              variant="outline"
              data-testid="abrir-conversa-do-numero-vivo"
              onClick={() => onAbrirConversa(data.destino!.conversation_id!)}
            >
              {t("Abrir a conversa nesse número")}
            </Button>
          )}
        </>
      ) : data.escolher ? (
        <>
          <span>
            {historico} {t("Escolha por qual número continuar:")}
          </span>
          <div className="flex items-center gap-2">
            <Select value={escolhido} onValueChange={setEscolhido}>
              <SelectTrigger className="h-8 w-56" data-testid="select-numero-de-envio" aria-label={t("Número de envio")}>
                <SelectValue placeholder={t("Escolha o número")} />
              </SelectTrigger>
              <SelectContent>
                {data.opcoes.map((n) => (
                  <SelectItem key={n.id} value={n.id}>
                    {rotuloDoNumero(n, t)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              disabled={!escolhido || continuar.isPending}
              data-testid="continuar-pelo-numero-escolhido"
              onClick={() =>
                continuar.mutate(
                  { contact_id: contactId, channel_session_id: escolhido },
                  { onSuccess: (id) => onAbrirConversa(id) },
                )
              }
            >
              {continuar.isPending ? t("Abrindo…") : t("Continuar por este número")}
            </Button>
          </div>
        </>
      ) : (
        <span className="text-destructive">
          {historico} {t("Não há outro número conectado para responder.")}
        </span>
      )}
    </div>
  );
}
