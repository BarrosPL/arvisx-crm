import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CabecalhoDaTela } from "@/components/operacao/kit";
import { Badge } from "@/components/ui/badge";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { ArrowLeft, InstagramLogo, WhatsappLogo } from "@/lib/ui/icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Novo canal" };

/**
 * "Adicionar canal" (protótipo `#/conexoes/nova`): a escolha do tipo de canal.
 * Cada opção leva ao fluxo que o app já tem: o QR abre o "Conectar novo
 * WhatsApp" da aba Números por QR, a API oficial e o Instagram abrem as abas
 * deles em Conexões. Mesma régua de acesso da tela de Conexões (admin).
 */
export default async function NovoCanalPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (!(user.is_platform_admin && !user.support) && ROLE_RANK[activeOrg.role] < ROLE_RANK.admin) {
    redirect("/403");
  }
  const t = (texto: string) => traduzir(texto, user.idioma);

  const opcoes = [
    {
      href: "/app/connections?novo=whatsapp",
      icone: <WhatsappLogo size={28} style={{ color: "var(--color-canal-whatsapp)" }} aria-hidden />,
      titulo: t("WhatsApp pelo celular"),
      texto: t("Leia um QR code com o celular da empresa. Pronto em 1 minuto."),
      selo: t("Mais usado"),
    },
    {
      href: "/app/connections?aba=oficial",
      icone: <WhatsappLogo size={28} style={{ color: "var(--color-canal-whatsapp)" }} aria-hidden />,
      titulo: t("WhatsApp oficial (API da Meta)"),
      texto: t("Para volume alto e disparos com modelo aprovado."),
    },
    {
      href: "/app/connections?aba=sociais",
      icone: <InstagramLogo size={28} style={{ color: "var(--color-canal-instagram)" }} aria-hidden />,
      titulo: t("Instagram"),
      texto: t("Direct e comentários dos posts, na mesma caixa."),
    },
  ];

  return (
    <div className="flex h-full max-w-[860px] flex-col gap-6 p-6">
      <Link
        href="/app/connections"
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-text-muted hover:text-text md:hidden"
      >
        <ArrowLeft size={14} aria-hidden /> {t("Conexões")}
      </Link>
      <CabecalhoDaTela
        titulo={t("Novo canal")}
        subtitulo={t("Escolha por onde seus clientes falam com você.")}
      />
      <div className="grid gap-2.5 md:grid-cols-3">
        {opcoes.map((opcao) => (
          <Link
            key={opcao.href}
            href={opcao.href}
            className="grid content-start gap-2 rounded-md border border-border bg-surface p-4 text-left text-text transition-shadow hover:border-border-strong hover:shadow-md"
          >
            {opcao.icone}
            <b className="font-semibold">{opcao.titulo}</b>
            <span className="text-[13px] text-text-subtle">{opcao.texto}</span>
            {opcao.selo ? (
              <Badge variant="success" className="justify-self-start">
                {opcao.selo}
              </Badge>
            ) : null}
          </Link>
        ))}
      </div>
    </div>
  );
}
