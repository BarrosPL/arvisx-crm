/**
 * /team/accept-invite/[token] — public route (added to PUBLIC_PATHS).
 *
 * Behavior matrix:
 *  - Invalid/expired token         → render error
 *  - Unauthenticated user          → render CTA → /login?next=...
 *  - Authenticated, email mismatch → render mismatch + sign-out CTA
 *  - Authenticated, email match    → form posts to Server Action which inserts
 *                                    membership and redirects to /app/inbox
 */
import Link from "next/link";
import { redirect } from "next/navigation";

import { verifyInviteToken } from "@/lib/auth/invite-token";
import { authRateLimited, AUTH_LIMITS } from "@/lib/auth/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./AcceptInviteForm";
import { Button } from "@/components/ui/button";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { CascaDaEntrada } from "@/components/auth/CascaDaEntrada";
import { LogoDaEntrada } from "@/components/auth/LogoDaEntrada";
import { marcaDaSaida } from "@/lib/branding/saida";
import type { MarcaDeSaida } from "@/lib/branding/saida";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";
import type { Idioma } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function AcceptInvitePage({ params }: PageProps) {
  const { token } = await params;

  // Rota pública, fora da árvore de `app/app/layout.tsx` — sem o `IdiomaProvider` de lá,
  // então resolve o idioma direto, como `admin/forbidden/page.tsx`. Buscado
  // ANTES do teto de tentativas e da validação do token porque toda ramificação
  // abaixo (inclusive as de erro) precisa do mesmo idioma — quem ainda não tem
  // conta cai no ramo sem `user` e usa o `Accept-Language` do navegador antes
  // do padrão (`idiomaDoVisitante`).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const idioma = await idiomaDoVisitante(
    (user?.user_metadata?.locale as string | undefined) ?? null,
  );
  const t = (texto: string) => traduzir(texto, idioma);
  const marca = await marcaDaSaida(null);

  // O gargalo de enumeração é AQUI, não no aceite: a rota é pública e cada
  // GET testa um token. Sem teto, varrer o espaço de tokens sai de graça
  // (issue #64). Barrar antes de verificar mantém a resposta indistinguível
  // entre token válido e inválido para quem está varrendo.
  if (await authRateLimited("invite_accept", null, AUTH_LIMITS.invite_accept)) {
    return (
      <Shell idioma={idioma} marca={marca}>
        <CabecalhoDaEntrada titulo={t("Muitas tentativas")}>
          <SubtituloDaEntrada>
            {t("Aguarde alguns minutos e abra o link do convite de novo.")}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
      </Shell>
    );
  }

  const payload = verifyInviteToken(token);

  if (!payload) {
    return (
      <Shell idioma={idioma} marca={marca}>
        <CabecalhoDaEntrada titulo={t("Convite inválido ou expirado")}>
          <SubtituloDaEntrada>
            {t(
              "Este link não é válido ou já passou da janela de 24h. Peça um novo convite ao admin do tenant.",
            )}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
      </Shell>
    );
  }

  if (!user) {
    const next = encodeURIComponent(`/team/accept-invite/${token}`);
    return (
      <Shell idioma={idioma} marca={marca}>
        <CabecalhoDaEntrada titulo={t("Você foi convidado")}>
          <SubtituloDaEntrada>
            {t("Use o e-mail")} <strong>{payload.email}</strong>{" "}
            {t(
              "para entrar na equipe que convidou você. Se ainda não tem conta, crie a sua. Se já tem, entre com ela.",
            )}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
        <div className="flex flex-col items-stretch gap-2">
          {/*
            Criar conta é o caminho de quem ainda não tem conta.
            As duas saídas levam o token: sem ele,
            a conta nova caía no provisionamento comum e ganhava uma empresa
            própria em vez de entrar nesta equipe.
          */}
          <Button asChild className="w-full">
            <Link href={`/signup?invite=${encodeURIComponent(token)}`}>
              {t("Criar minha conta")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href={`/login?next=${next}`}>{t("Já tenho conta? Entrar")}</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  const userEmail = (user.email ?? "").trim().toLowerCase();
  if (userEmail !== payload.email.trim().toLowerCase()) {
    return (
      <Shell idioma={idioma} marca={marca}>
        <CabecalhoDaEntrada titulo={t("Email não corresponde")}>
          <SubtituloDaEntrada>
            {t("Você está logado como")} <strong>{user.email}</strong>,{" "}
            {t("mas o convite foi enviado para")} <strong>{payload.email}</strong>.{" "}
            {t("Saia e faça login com o email correto.")}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
        <form action="/api/auth/signout" method="post">
          <Button type="submit" variant="outline" className="w-full">
            {t("Sair")}
          </Button>
        </form>
      </Shell>
    );
  }

  // Convite que ESTA pessoa já aceitou não pede aceite de novo. O link antigo
  // continua no e-mail e no histórico do navegador (inclusive como
  // `/login?next=` deste caminho), e reabri-lo depois de o vínculo ter mudado
  // (revogado nesta org, ativo em outra) mostrava o botão e um erro de "convite
  // vencido" a quem já está dentro. Org e convite vêm do token assinado;
  // `accepted_by` amarra ao usuário logado.
  const { data: jaAceito } = await createAdminClient()
    .from("team_invites")
    .select("id")
    .eq("id", payload.invite_id)
    .eq("organization_id", payload.organization_id)
    .eq("accepted_by", user.id)
    .not("accepted_at", "is", null)
    .maybeSingle();
  if (jaAceito) redirect("/app");

  return (
    <Shell idioma={idioma} marca={marca}>
      <CabecalhoDaEntrada titulo={t("Aceitar convite")}>
        <SubtituloDaEntrada>
          {t("Você foi convidado para entrar como")} <strong>{payload.role}</strong>.{" "}
          {t("Confirme abaixo para ativar seu acesso.")}
        </SubtituloDaEntrada>
      </CabecalhoDaEntrada>
      <AcceptInviteForm
        token={token}
        label={t("Aceitar convite")}
        pendingLabel={t("Confirmando…")}
        failureLabel={t(
          "Não foi possível aceitar este convite. Ele pode ter vencido ou seu acesso foi revogado. Peça um novo link ao administrador.",
        )}
        rateLimitedLabel={t("Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.")}
        planLimitLabel={t(
          "A empresa que te convidou atingiu o limite de pessoas do plano. Avise quem te convidou.",
        )}
        suspendedLabel={t(
          "A empresa que te convidou está com a conta suspensa. Um novo link não resolve: fale com quem te convidou.",
        )}
      />
    </Shell>
  );
}

// Toda ramificação passa por aqui, então é aqui que o idioma chega ao
// `IdiomaProvider` — o único que acerta o `lang` do documento (ver
// `admin/forbidden/page.tsx`). Sem ele, o convite em espanhol saía com
// `lang="pt-BR"`, na primeira tela que o convidado vê.
function Shell({
  idioma,
  marca,
  children,
}: {
  idioma: Idioma;
  marca: MarcaDeSaida;
  children: React.ReactNode;
}) {
  // Direção D · Simples (protótipo de entrada): a mesma casca do login — logo em
  // cima, cartão no centro, rodapé mínimo. A marca é a da instalação (`null`),
  // resolvida pela página: quem abre o convite ainda não está dentro da empresa.
  const t = (texto: string) => traduzir(texto, idioma);
  return (
    <IdiomaProvider locale={idioma}>
      <CascaDaEntrada logo={<LogoDaEntrada marca={marca} />} t={t}>
        <CartaoDeEntrada>{children}</CartaoDeEntrada>
      </CascaDaEntrada>
    </IdiomaProvider>
  );
}
