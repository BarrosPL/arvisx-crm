"use client";

import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

interface Negocio {
  conversa_nova_cria_negocio: boolean;
}

/**
 * A leitura do interruptor num lugar só (#5142).
 *
 * O seletor do funil de entrada precisa do MESMO valor que o interruptor
 * mostra — e precisa reagir quando ele muda. Duas `useQuery` com a mesma
 * `queryKey` e a mesma `queryFn` compartilham o cache e o GET em voo, mas isso
 * só vale enquanto forem idênticas; por isso elas moram aqui, e não repetidas
 * em cada componente que lê o interruptor.
 */
export function useNegocioDaConversa(channelId: string) {
  const query = useQuery({
    queryKey: ["channel-negocio", channelId],
    queryFn: () => apiClient.get<{ data: Negocio }>(`/api/v1/channel-sessions/${channelId}/negocio-da-conversa`),
    refetchOnWindowFocus: false,
  });
  // Padrão do banco (`not null default true`): enquanto a rota não respondeu, a
  // tela mostra o que a instalação antiga faz.
  return { ...query, ligado: query.data?.data.conversa_nova_cria_negocio ?? true };
}

/**
 * O interruptor da #4670 no cartão da conexão: as conversas novas DESTE número
 * criam negócio no funil?
 *
 * Ligado é o estado de sempre, e o padrão vem do banco (`not null default
 * true`) — enquanto a rota não respondeu a tela mostra `true`, que é o que a
 * instalação antiga faz. A frase abaixo diz o que muda quando desliga, porque é
 * ali que a pessoa decide: sem ela, "não criar negócio" soa como "não atender".
 *
 * Mesma porta e mesmo desenho do `ChannelAcervo` ao lado: a opção é POR CONEXÃO,
 * a gravação é auditada no servidor e a leitura é de admin.
 */
export function NegocioDaConversa({ channelId }: { channelId: string }) {
  const t = useT();
  const id = useId();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState(false);
  const { ligado, ...query } = useNegocioDaConversa(channelId);

  async function trocar(valor: boolean) {
    setBusy(true);
    setErro(false);
    try {
      await apiClient.patch<{ data: Negocio }>(`/api/v1/channel-sessions/${channelId}/negocio-da-conversa`, {
        conversa_nova_cria_negocio: valor,
      });
      qc.setQueryData(["channel-negocio", channelId], { data: { conversa_nova_cria_negocio: valor } });
      toast.success(t("Opção de negócio salva."));
    } catch {
      setErro(true);
      void query.refetch();
    } finally {
      setBusy(false);
    }
  }

  return (
    // Protótipo `#/conexoes`: seção do cartão com o título em negrito e o
    // texto embaixo, o interruptor à direita.
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-t border-border pt-3 text-[13px]">
      <Label htmlFor={id} className="col-start-1 row-start-1 cursor-pointer text-[13px] font-semibold">
        {t("Conversas novas criam lead no funil")}
      </Label>
      <Switch
        id={id}
        className="col-start-2 row-span-2 row-start-1 mt-1"
        checked={ligado}
        disabled={busy || query.isFetching || query.isError}
        onCheckedChange={(v) => void trocar(v)}
      />
      <div className="col-start-1 grid gap-1">
      {/* Leitura que falhou não é "ligado": mostrar o padrão aqui afirmaria um estado que ninguém leu. */}
      {query.isError ? (
        <p role="alert" className="text-[13px] text-destructive">
          {t("Não foi possível ler esta opção.")}
        </p>
      ) : (
        <p className="text-[13px] text-text-subtle">
          {ligado
            ? t("Ligado: cada conversa nova neste número abre um card no funil.")
            : t("Desligado: a conversa chega, o contato nasce, a IA atende — só o card não nasce. Criar o lead à mão continua igual.")}
        </p>
      )}
      {erro && (
        <p role="alert" className="text-[13px] text-destructive">
          {t("Não foi possível guardar esta opção.")}
        </p>
      )}
      </div>
    </div>
  );
}
