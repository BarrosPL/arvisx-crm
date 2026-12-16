"use client";

/**
 * O atalho do Inbox para a tela de Comentários do Instagram e da página do Facebook.
 *
 * Só aparece para quem pode usar a tela (gerente e administrador DA EMPRESA) e
 * só quando a empresa tem a conexão direta com a Meta — a única que recebe
 * comentários. Quem administra a plataforma sem papel de gerente na empresa
 * não vê o atalho: as rotas recusariam tudo (mesma régua da página).
 * Para todo o resto ele não desenha NADA: a coluna da lista fica exatamente
 * como era, sem linha a mais.
 *
 * A lista de conexões é a mesma consulta que o filtro de canal do Inbox já faz
 * (`useChannelSessions`, mesma chave de cache): o atalho não acrescenta chamada.
 */
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useContagemDeSugestoes } from "@/hooks/comentarios/useContagemDeSugestoes";
import { useT } from "@/hooks/i18n/useT";
import { roleAtLeast } from "@/lib/auth/types";
import { CHANNEL_PROVIDER_SOCIAL_DIRETO } from "@/lib/channels/capabilities";
import { ChatCircle } from "@/lib/ui/icons";

export function AtalhoDosComentarios() {
  const t = useT();
  const { activeOrg } = useAuth();
  const { data: sessoes } = useChannelSessions();
  const aguardando = useContagemDeSugestoes();
  const podeVer = roleAtLeast(activeOrg?.role, "manager");
  const temConexaoDireta = (sessoes ?? []).some((s) => s.provider === CHANNEL_PROVIDER_SOCIAL_DIRETO);
  if (!podeVer || !temConexaoDireta) return null;

  return (
    <div className="px-3 pt-2" data-testid="atalho-dos-comentarios">
      <Button asChild variant="ghost" size="sm" className="w-full justify-center gap-2">
        {/* Com sugestões do agente esperando, o atalho leva direto à fila e mostra o número (P3). */}
        <Link href={aguardando > 0 ? "/app/inbox/comentarios/aprovar" : "/app/inbox/comentarios"}>
          <ChatCircle size={16} weight="regular" aria-hidden />
          {t("Comentários do Instagram e do Facebook")}
          {aguardando > 0 && (
            <span
              data-testid="atalho-dos-comentarios-contador"
              className="ml-1 h-[18px] min-w-[18px] rounded-full bg-error-bg px-[5px] text-center text-[11px] leading-[18px] font-semibold text-error-fg tabular-nums"
            >
              {aguardando}
            </span>
          )}
        </Link>
      </Button>
    </div>
  );
}
