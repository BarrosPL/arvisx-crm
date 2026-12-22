import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CabecalhoDaTela } from "@/components/operacao/kit";
import { Badge } from "@/components/ui/badge";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { ArrowLeft } from "@/lib/ui/icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Novo canal" };

/** Logotipo oficial do WhatsApp (o `brand("whatsapp")` do protótipo, traçado do Simple Icons). */
const CAMINHO_WHATSAPP =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z";

function LogoDoWhatsapp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-7 shrink-0">
      <path fill="var(--color-canal-whatsapp)" d={CAMINHO_WHATSAPP} />
    </svg>
  );
}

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
      icone: <LogoDoWhatsapp />,
      titulo: t("WhatsApp pelo celular"),
      texto: t("Leia um QR code com o celular da empresa. Pronto em 1 minuto."),
      selo: t("Mais usado"),
    },
    {
      href: "/app/connections?aba=oficial",
      icone: <LogoDoWhatsapp />,
      titulo: t("WhatsApp oficial (API da Meta)"),
      texto: t("Para volume alto e disparos com modelo aprovado."),
    },
    {
      href: "/app/connections?aba=sociais",
      icone: <IconeDoMenu nome="instagram" className="size-7" />,
      titulo: t("Instagram"),
      texto: t("Direct e comentários dos posts, na mesma caixa."),
    },
  ];

  return (
    <div className="flex h-full max-w-[780px] flex-col gap-6">
      <Link
        href="/app/connections"
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-text-muted hover:text-text lg:hidden"
      >
        <ArrowLeft size={14} aria-hidden /> {t("Conexões")}
      </Link>
      <CabecalhoDaTela
        titulo={t("Novo canal")}
        subtitulo={t("Escolha por onde seus clientes falam com você.")}
        acoes={<BotaoConfigurarDaArea area="conexoes" />}
      />
      <div className="grid gap-2.5 lg:grid-cols-3">
        {opcoes.map((opcao) => (
          <Link
            key={opcao.href}
            href={opcao.href}
            className="grid gap-2 rounded-md border border-border bg-surface p-4 text-left text-text transition-shadow hover:border-border-strong hover:shadow-md"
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
