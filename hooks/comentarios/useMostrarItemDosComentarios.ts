"use client";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { roleAtLeast } from "@/lib/auth/types";
import { CHANNEL_PROVIDER_SOCIAL_DIRETO } from "@/lib/channels/capabilities";

/**
 * Se o menu lateral mostra "Comentários": gerente ou administrador DA EMPRESA
 * (a régua da tela e das rotas) e a empresa com conexão direta com a Meta, a
 * única que recebe comentários. É a mesma decisão do atalho do Inbox
 * (`AtalhoDosComentarios`) e a mesma consulta (`useChannelSessions`, mesma chave
 * de cache). Quem não pode ver nem dispara a consulta.
 */
export function useMostrarItemDosComentarios(): boolean {
  const { activeOrg } = useAuth();
  const podeVer = roleAtLeast(activeOrg?.role, "manager");
  const { data: sessoes } = useChannelSessions({ enabled: podeVer });
  return podeVer && (sessoes ?? []).some((s) => s.provider === CHANNEL_PROVIDER_SOCIAL_DIRETO);
}
