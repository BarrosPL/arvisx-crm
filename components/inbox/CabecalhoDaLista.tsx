"use client";
/**
 * AS DUAS PEÇAS DO CABEÇALHO DA LISTA que não existiam como componente.
 *
 * O protótipo aprovado (`.inbox__listhead`) põe à direita do título
 * "Conversas" um menu de configurar a área (o ícone de ajustes), o atalho dos
 * comentários, "Selecionar várias" e o botão principal "+ Nova". As duas
 * primeiras moram aqui; o atalho é `AtalhoDosComentarios` e a seleção é
 * estado do `InboxLayout`.
 *
 * Nada aqui é função nova:
 *   - O menu de configurar a área saiu daqui na rodada de fidelidade: é o
 *     `BotaoConfigurarDaArea` da casca (`area="inbox"`, os mesmos itens:
 *     Respostas rápidas e Tags, filtrados pelo catálogo).
 *   - `NovaConversaNoCabecalho` abre o MESMO diálogo de "Iniciar conversa"
 *     (`IniciarConversaDialog`), com a mesma permissão (`inbox.claim`). No
 *     celular quem abre o diálogo continua sendo o botão flutuante de
 *     `BotaoIniciarConversa` (#5465).
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { Plus } from "@/lib/ui/icons";

import { IniciarConversaDialog } from "./PainelIniciarConversa";

export function NovaConversaNoCabecalho() {
  const t = useT();
  const podeIniciar = usePermission("inbox.claim");
  const [aberto, setAberto] = useState(false);
  if (!podeIniciar) return null;
  return (
    <>
      {/* O `.btn--primary.btn--sm` do protótipo: "+" e "Nova". O nome
          acessível diz o que o botão faz e contém o texto visível. */}
      <Button
        type="button"
        size="sm"
        aria-label={t("Nova conversa")}
        data-testid="nova-conversa"
        className="gap-1.5 px-3 text-[13px] max-md:hidden"
        onClick={() => setAberto(true)}
      >
        <Plus size={16} weight="bold" aria-hidden />
        {t("Nova")}
      </Button>
      {/* Montado só quando aberto: o diálogo lê canais e equipe ao montar, e
          a lista não precisa pagar essa leitura antes do clique. */}
      {aberto && <IniciarConversaDialog open onOpenChange={setAberto} />}
    </>
  );
}
