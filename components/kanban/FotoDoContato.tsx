"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";

/**
 * A FOTO DO CONTATO no card do funil.
 *
 * A foto já existia no produto: o cron `contact-avatars` baixa a foto de perfil
 * do WhatsApp para o bucket privado e a lista do Inbox a mostra
 * (`ConversationListItem`). O card do funil era a única vitrine do contato sem
 * rosto — e é nele que o vendedor decide em quem mexer.
 *
 * ─── Por que `<img>` nativa, e não o `Avatar` do Radix (revisão do #5007) ──
 *
 * O `AvatarImage` do Radix pré-carrega com `new Image()` para TODO card
 * montado, e isso anula o `loading="lazy"`. O quadro monta até 50 cards por
 * coluna; cada foto passa por `/api/v1/contacts/[id]/avatar`, que devolve URL
 * assinada nova a cada chamada — o navegador não reaproveita os bytes. Num quadro
 * grande, cada abertura viraria muitos MB de tráfego do Supabase, que é a cota
 * que mais aperta no plano grátis. A `<img loading="lazy">` nativa só pede a
 * foto quando o card entra na tela.
 *
 * ─── Sem foto, sem disco ───────────────────────────────────────────────────
 *
 * O rodapé do card já tem o disco de iniciais do RESPONSÁVEL (`OwnerBadge`). Um
 * segundo disco de iniciais, do contato, não diria quem é quem. Então:
 *  - o componente só é montado quando o quadro disse que HÁ foto
 *    (`contact_has_avatar`, que já vem falso para o contato anonimizado);
 *  - se a imagem falhar (arquivo removido, rota fora), ela some — nunca um
 *    ícone de imagem quebrada no card.
 *
 * Tamanho FIXO nos dois modos: o card tem orçamento de altura, e a foto cabe na
 * linha do título (h-10 normal, h-5 compacto) sem empurrar nada.
 */
interface Props {
  contactId: string | null;
  /** `contact_has_avatar` do lead: só então a foto é pedida. */
  temFoto?: boolean;
  /** O nome de onde saem as iniciais quando não há foto (o avatar do protótipo). */
  nome?: string;
  denso?: boolean;
  /** Negócio conduzido por agente de IA: o anel `.avatar--orbit` do protótipo. */
  ia?: boolean;
  /** `grande` = o `.avatar--lg` (48px) da gaveta do lead; `medio` = o
   *  `.avatar--sm` (40px) do cartão do funil no celular; `pagina` = o
   *  `.avatar--xl` (72px) do topo da página do lead no celular. */
  tamanho?: "normal" | "medio" | "grande" | "pagina";
}

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "";
  return (primeira + ultima).toUpperCase();
}

/**
 * O AVATAR DO CARTÃO (fidelidade ao protótipo): a foto do contato quando ela
 * existe; sem foto (ou se ela falhar), o disco de iniciais na cor do contato
 * (`estiloDoAvatar`, a mesma régua da Inbox).
 */
export function FotoDoContato({
  contactId,
  temFoto = true,
  nome,
  denso = false,
  ia = false,
  tamanho: medida = "normal",
}: Props) {
  const [falhou, setFalhou] = useState(false);
  const tamanho =
    medida === "pagina"
      ? "h-[72px] w-[72px] text-2xl font-display"
      : medida === "grande"
      ? "h-12 w-12 text-lg font-display"
      : medida === "medio"
        ? "h-10 w-10 text-sm font-semibold"
        : denso
        ? "h-5 w-5 text-[9px]"
        : "mt-0.5 h-7 w-7 text-[10px]";
  const anel = ia ? "ring-2 ring-accent ring-offset-1 ring-offset-surface" : "";
  if (contactId && temFoto && !falhou) {
    return (
      <img
        data-testid="foto-do-contato"
        src={`/api/v1/contacts/${contactId}/avatar`}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFalhou(true)}
        className={cn("shrink-0 rounded-full bg-surface-elevated object-cover", tamanho, anel)}
      />
    );
  }
  if (!nome) return null;
  return (
    <span
      aria-hidden
      data-testid="iniciais-do-contato"
      style={estiloDoAvatar(contactId ?? nome)}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full bg-surface-elevated font-semibold",
        tamanho,
        anel,
      )}
    >
      {iniciaisDe(nome)}
    </span>
  );
}
