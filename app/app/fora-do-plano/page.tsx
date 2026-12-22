import Link from "next/link";
import { headers } from "next/headers";

import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { roleAtLeast } from "@/lib/auth/types";
import { DESTINO_DA_EQUIPE_PRONTA } from "@/lib/ai/equipe-pronta/constantes";
import { destinoDaPagina } from "@/lib/cobranca/rotas-do-plano";
import { traduzir } from "@/lib/i18n/dicionario";
import { NAV_CATALOG } from "@/lib/navigation/catalogo";

export const dynamic = "force-dynamic";

/**
 * "ISSO NÃO ESTÁ NO SEU PLANO" (ArvisX, telas do plano — migration 9802).
 *
 * Não tem porta no menu de propósito: quem chega aqui é o `proxy.ts`, que
 * REESCREVE a página pedida para esta quando o plano da empresa não a libera
 * (a URL da barra continua a que a pessoa pediu). O caminho original chega pelo
 * `x-pathname`, gravado pelo proxy antes do rewrite, e dá o nome da tela.
 *
 * Nunca um 404 mudo: diz o que falta, que os dados continuam guardados, e o
 * caminho — a tela de assinatura para quem administra; para os outros, quem
 * pode resolver.
 */
export default async function ForaDoPlanoPage() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  const idioma = user.idioma;
  const t = (texto: string) => traduzir(texto, idioma);
  const caminho = (await headers()).get("x-pathname") ?? "";
  const destino = destinoDaPagina(caminho);
  const tela = destino ? NAV_CATALOG.find((d) => d.href === destino) : undefined;
  const administra = !!org && (roleAtLeast(org.role, "admin") || (user.is_platform_admin && !user.support));

  const frase = tela
    ? t("A tela {tela} não faz parte do plano da sua empresa.").replace("{tela}", t(tela.label))
    : t("Esta tela não faz parte do plano da sua empresa.");

  return (
    // Desenho do protótipo (`#/fora-do-plano`): título de página, e um cartão
    // estreito com a frase e os botões alinhados à esquerda.
    <div className="flex h-full w-full max-w-[560px] flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">
        {t("Isso não está no seu plano")}
      </h1>
      <Card className="flex flex-col gap-4 p-5" role="status" data-testid="fora-do-plano">
        <p className="text-sm leading-normal text-text">
          {frase}{" "}
          {t("Nada foi apagado: o que já existe continua guardado e volta quando o plano incluir esta tela.")}
        </p>
        {administra ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/app/settings/billing">{t("Ver planos e assinatura")}</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/app">{t("Voltar ao início")}</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm text-text-muted">{t("Peça a quem administra a empresa para mudar o plano.")}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="secondary">
                <Link href="/app">{t("Voltar ao início")}</Link>
              </Button>
            </div>
          </>
        )}
      </Card>
      {destino === DESTINO_DA_EQUIPE_PRONTA ? (
        <Aviso tipo="gold" data-testid="fora-do-plano-equipe-pronta">
          {t(
            "A Equipe de IA pronta traz SDR, Agendamento, Proposta e Recuperador de vendas — você responde o questionário e ativa. Ela vem nos planos que incluem esta tela.",
          )}
        </Aviso>
      ) : null}
    </div>
  );
}
