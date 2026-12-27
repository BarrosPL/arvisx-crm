import { redirect } from "next/navigation";

import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";

import { AbrirOVix, VixClient } from "./_client";

export const dynamic = "force-dynamic";

/**
 * IA › VIX (protótipo `#/ia/vix`): a página do assistente, com as conversas
 * anteriores, a implantação e o resumo do dia. Tudo aqui só lê; cada botão
 * abre o Vix (o HUD do "Perguntar ao Vix") no ponto certo, e é lá que ele
 * conversa e propõe. O Vix nunca age sobre o cliente final.
 *
 * A aba "Estados e ações" do protótipo é a vitrine dos estados do painel para
 * a revisão do desenho; no app esses estados aparecem no próprio HUD.
 */
export default async function VixPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  const t = (texto: string) => traduzir(texto, user.idioma);
  const { aba } = await searchParams;
  const estado = await estadoDoVix(createAdminClient(), activeOrg.orgId);

  return (
    <div className="flex h-full flex-col gap-6 max-lg:min-h-full max-lg:gap-3">
      <CabecalhoDaPagina
        titulo="Vix"
        sub={t("Assistente: conversas, implantação e resumo do dia")}
        acoes={estado.ligado ? <AbrirOVix /> : null}
      />
      {estado.ligado ? (
        <VixClient
          aba={aba === "missao" || aba === "resumo" || aba === "ficha" ? aba : "conversas"}
          nome={user.full_name?.trim().split(/\s+/)[0] || null}
        />
      ) : (
        <p className="rounded-md border border-border bg-surface p-5 text-sm text-text-subtle" data-testid="vix-pagina-desligado">
          {estado.motivo === "sem_acesso"
            ? t("O assistente não está liberado para o seu acesso.")
            : t("O assistente está desligado para esta empresa.")}
        </p>
      )}
    </div>
  );
}
