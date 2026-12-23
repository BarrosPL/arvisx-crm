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

import { CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useContagemDeSugestoes } from "@/hooks/comentarios/useContagemDeSugestoes";
import { useT } from "@/hooks/i18n/useT";
import { roleAtLeast } from "@/lib/auth/types";
import { CHANNEL_PROVIDER_SOCIAL_DIRETO } from "@/lib/channels/capabilities";
import { ChatCircle } from "@/lib/ui/icons";
import { marcaDoCanal } from "@/lib/channels/marca-do-canal";

/**
 * `noTopo`: a cópia do cabeçalho do celular (protótipo `mobile-novo`,
 * `.top__row`): o `.iconbtn` de 40px, o ícone de 22px e o próprio `data-testid`
 * — a original segue na linha da lista, escondida abaixo de `lg`.
 */
export function AtalhoDosComentarios({ noTopo = false }: { noTopo?: boolean } = {}) {
  const t = useT();
  const { activeOrg } = useAuth();
  const { data: sessoes } = useChannelSessions();
  const aguardando = useContagemDeSugestoes();
  const podeVer = roleAtLeast(activeOrg?.role, "manager");
  const temConexaoDireta = (sessoes ?? []).some((s) => s.provider === CHANNEL_PROVIDER_SOCIAL_DIRETO);
  if (!podeVer || !temConexaoDireta) return null;

  // Design do protótipo aprovado (`.inbox__listhead`): o atalho é um ÍCONE no
  // cabeçalho da lista, ao lado de "Selecionar várias" e "Nova" — não mais
  // uma linha inteira acima da busca. O ícone é a marca real do Instagram
  // (`marcaDoCanal`), e o nome acessível continua sendo a frase inteira,
  // porque o atalho leva aos comentários do Instagram E do Facebook.
  const nome = t("Comentários do Instagram e do Facebook");
  const instagram = marcaDoCanal("instagram");
  const Icone = instagram.Icone ?? ChatCircle;
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className={noTopo ? CLASSE_DO_BOTAO_DO_TOPO : "relative shrink-0 lg:h-8 lg:w-8"}
      data-testid={noTopo ? "atalho-dos-comentarios-no-topo" : "atalho-dos-comentarios"}
    >
      {/* Com sugestões do agente esperando, o atalho leva direto à fila e mostra o número (P3). */}
      <Link
        href={aguardando > 0 ? "/app/inbox/comentarios/aprovar" : "/app/inbox/comentarios"}
        // O número fica no nome quando aparece na tela: quem ouve a página
        // recebe o mesmo "4 esperando" que quem vê o selo.
        aria-label={aguardando > 0 ? `${nome} · ${aguardando}` : nome}
        title={nome}
      >
        <Icone
          size={noTopo ? 22 : 18}
          weight="regular"
          style={{ color: instagram.cor }}
          aria-hidden
        />
        {aguardando > 0 && (
          <span
            data-testid="atalho-dos-comentarios-contador"
            className="absolute -top-1 -right-1 h-[18px] min-w-[18px] rounded-full bg-error px-[5px] text-center text-[11px] leading-[18px] font-bold text-on-status tabular-nums"
          >
            {aguardando}
          </span>
        )}
      </Link>
    </Button>
  );
}
