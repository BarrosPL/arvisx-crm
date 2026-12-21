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
 *   - `ConfigurarConversas` só leva às telas que já existem e que configuram o
 *     atendimento (Respostas rápidas, Tags). "Respostas prontas", que o
 *     protótipo também lista, não é uma tela própria no produto e fica de fora.
 *   - `NovaConversaNoCabecalho` abre o MESMO diálogo de "Iniciar conversa"
 *     (`IniciarConversaDialog`), com a mesma permissão (`inbox.claim`). No
 *     celular quem abre o diálogo continua sendo o botão flutuante de
 *     `BotaoIniciarConversa` (#5465).
 */
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth, usePermission } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { roleAtLeast } from "@/lib/auth/types";
import { FileText, Plus, SlidersHorizontal, Tag } from "@/lib/ui/icons";

import { IniciarConversaDialog } from "./PainelIniciarConversa";

export function ConfigurarConversas() {
  const t = useT();
  const { activeOrg } = useAuth();
  // Tags é tela de gerente (`minRole: "manager"` no catálogo): para quem não
  // pode abri-la, o item não aparece.
  const podeVerTags = roleAtLeast(activeOrg?.role, "manager");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("Configurar")}
          title={t("Configurar")}
          data-testid="configurar-conversas"
          className="lg:h-8 lg:w-8"
        >
          {/* O ícone de ajustes do protótipo (`.inbox__listhead`). */}
          <SlidersHorizontal size={18} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <Link href="/app/templates">
            <FileText size={16} aria-hidden />
            {t("Respostas rápidas")}
          </Link>
        </DropdownMenuItem>
        {podeVerTags && (
          <DropdownMenuItem asChild>
            <Link href="/app/settings/tags">
              <Tag size={16} aria-hidden />
              {t("Tags")}
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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
