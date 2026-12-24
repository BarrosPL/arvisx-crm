import Link from "next/link";
import { CaretLeft } from "@/lib/ui/icons";
import { CabecalhoDaTela } from "@/components/operacao/kit";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AbasDosComentarios } from "@/components/comentarios/AbasDosComentarios";
import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";
import { AtualizarComentarios } from "@/components/comentarios/AtualizarComentarios";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";

/**
 * Comentários do Instagram e da página do Facebook — a casca das três
 * sub-telas: "Para aprovar" (`./aprovar`), "Todos" (`./page.tsx`) e "Com a
 * equipe" (`./equipe`), seção 9.2 da spec dos agentes de comentários.
 *
 * Mora DENTRO do Atendimento (`/app/inbox/comentarios`). Desde o PR 5 tem item
 * próprio no menu (P3, decisão do dono), com o número de sugestões do agente
 * esperando aprovação, além dos dois atalhos de antes: o do Inbox
 * (`AtalhoDosComentarios`) e o do cartão do Instagram ou do Facebook em
 * Conexões. Como filha do Inbox, herda o plano dele.
 *
 * Gerente para cima — o mesmo papel que as rotas `/api/v1/social-comments`
 * exigem (`app/api/v1/social-comments/_borda.ts`). Quem recusa de verdade é a
 * rota; o redirecionamento daqui só evita uma tela que só devolveria 403.
 *
 * Quem administra a PLATAFORMA sem ter papel de gerente nesta empresa NÃO vê a
 * tela (decisão da revisão de 20/11/2026, item 2.25): as rotas exigem o papel
 * na empresa e recusariam tudo com 403. O comentário é texto de gente de fora,
 * dado da empresa; a porta é a mesma para todos, o papel na empresa. Se o
 * papel mudar com a tela aberta, ela mostra "sem permissão" em vez do 403 cru
 * (`ComentariosClient`).
 */
export default async function ComentariosLayout({ children }: { children: ReactNode }) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const podeVer = !!activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;
  if (!podeVer) redirect("/app/inbox");
  const idioma = user.idioma;

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-6 max-lg:gap-3 max-lg:p-4">
      {/* No celular (`#/comentarios` do protótipo `mobile-novo`) a volta e o
          título moram na barra de cima da casca (sub-tela). */}
      <BarraDaSubtela
        voltar={{ href: "/app/inbox", rotulo: traduzir("Voltar ao Inbox", idioma) }}
        titulo={traduzir("Comentários do Instagram e do Facebook", idioma)}
      />
      {/* Protótipo `#/comentarios`: "Voltar ao Inbox" é a volta acima do título. */}
      <div className="max-lg:hidden">
        <Link
          className="inline-flex items-center gap-1 text-sm font-medium text-text-muted hover:text-text"
          href="/app/inbox"
        >
          <CaretLeft size={14} aria-hidden />
          {traduzir("Voltar ao Inbox", idioma)}
        </Link>
      </div>
      {/* O cabeçalho do protótipo: o título, "responda em público ou leve
          para o privado" e o "Atualizar" no canto. O título diz Instagram e
          Facebook porque a tela lista os dois (o protótipo só tem Instagram). */}
      <CabecalhoDaTela
        titulo={<span className="max-lg:sr-only">{traduzir("Comentários do Instagram e do Facebook", idioma)}</span>}
        subtitulo={traduzir("Responda em público ou leve para o privado", idioma)}
        acoes={<AtualizarComentarios />}
      />
      <AbasDosComentarios />
      {children}
    </div>
  );
}
