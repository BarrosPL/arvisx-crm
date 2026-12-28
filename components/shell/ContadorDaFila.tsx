"use client";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useConversationCounts } from "@/hooks/inbox/useConversationCounts";
import { useT } from "@/hooks/i18n/useT";
import { useDepoisDeMontar } from "@/hooks/ui/useDepoisDeMontar";
import { cn } from "@/lib/utils";
import { SELO_DO_MENU, SELO_DO_MENU_COMPACTO } from "@/components/shell/selo-do-menu";

/**
 * Quantas conversas esperam uma PESSOA — o número ao lado de "Inbox" no menu.
 *
 * É a aba Fila: conversa sem dono em que o automático saiu de campo — a IA
 * passou a conversa para a equipe (cliente irritado, pedido de atendente,
 * reclamação) ou alguém a devolveu à fila. Medido numa loja (26/09/2026): a IA
 * passou duas conversas numa manhã e o dono só soube abrindo o Inbox e
 * procurando; pediu para "ver as transferências no menu".
 *
 * ─── Um número, uma leitura (#4326, item 2) ─────────────────────────────────
 *
 * Ele lê a MESMA régua da aba Fila (`useConversationCounts`, sem filtros), mas
 * pede só ela: `{ somenteFila: true }` → `?somente=fila`. Sem isso o crachá
 * pagava, a cada 30 s e em toda tela, as outras cinco contagens, as duas pastas
 * de histórico e o mapa por setor — 12 consultas ao PostgREST para desenhar um
 * número (medido em `tests/unit/getuser-do-proxy-nao-faz-carga-fixa.test.ts`).
 */
export function ContadorDaFila({ compacto }: { compacto: boolean }) {
  const t = useT();
  const { activeOrg } = useAuth();
  // #5996 — o `<span>` do número NÃO entra no HTML do servidor nem no primeiro
  // render da hidratação: a contagem vem de react-query e só existe no cliente.
  // Quando a resposta chegava enquanto a página ainda era a do servidor, o React
  // comparava um HTML sem o nó com um render com ele (`Minified React error
  // #418`, `isText=false`) — a mesma família do #3736, que fechou as abas do
  // Inbox e deixou os contadores do menu abertos. `depoisDeMontar` é `false` no
  // servidor E no snapshot de servidor do cliente, então o primeiro render é
  // idêntico ao HTML por construção; o número entra na re-renderização seguinte.
  const depoisDeMontar = useDepoisDeMontar();
  const { data } = useConversationCounts(activeOrg?.orgId ?? null, {}, { somenteFila: true });
  const esperando = data?.fila ?? data?.unassigned ?? 0;
  if (!depoisDeMontar || !esperando) return null;
  const rotulo =
    esperando === 1 ? t("1 conversa esperando uma pessoa") : `${esperando} ${t("conversas esperando uma pessoa")}`;
  return (
    <span
      data-testid="contador-da-fila"
      aria-label={rotulo}
      title={rotulo}
      className={cn(
        compacto ? SELO_DO_MENU_COMPACTO : SELO_DO_MENU,
      )}
    >
      {compacto ? null : esperando}
    </span>
  );
}
