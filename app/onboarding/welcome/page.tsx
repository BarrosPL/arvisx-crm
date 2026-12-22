import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { WelcomeForm } from "./_form";
import { marcaDaSaida } from "@/lib/branding/saida";
import { createClient } from "@/lib/supabase/server";
import { lerRetratoDaInstalacao } from "@/lib/instalacao/retrato";
import { JaEstaPronto } from "../_components/JaEstaPronto";
import { traduzir } from "@/lib/i18n/dicionario";
import { iaNoPlanoDaOrg } from "@/lib/onboarding/contexto";

export const dynamic = "force-dynamic";

export default async function WelcomePage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/login");
  const idioma = user.idioma;

  // O nome em texto vem do resolvedor do BANCO (`marcaDaSaida`), não do
  // `branding()` — que lê só o `.env`. O banco vence; o `.env` é o piso.
  const marca = await marcaDaSaida(null);

  const supabase = await createClient();
  const retrato = await lerRetratoDaInstalacao({ supabase, orgId: activeOrg.orgId });
  // Sem IA no plano o roteiro não monta "quem vai atender": fala da empresa.
  const iaNoPlano = await iaNoPlanoDaOrg(activeOrg.orgId);

  return (
    <div className="grid gap-4 [&>*]:min-w-0">
      <header>
        <h2 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.025em]">
          {traduzir("Boas-vindas ao", idioma)} {marca.nome}
        </h2>
        <p className="mt-1.5 text-text-muted">
          {traduzir(
            iaNoPlano
              ? "Vamos montar quem vai atender seus clientes — e onde ele vai trabalhar."
              : "Vamos deixar a sua empresa pronta para atender: o WhatsApp, o funil e a equipe.",
            idioma,
          )}
        </p>
      </header>

      <JaEstaPronto retrato={retrato} idioma={idioma} iaNoPlano={iaNoPlano} />

      {/*
        O instalador NUNCA pergunta o nome do negócio: toda organização nasce
        "Minha Empresa", hardcoded. Mandar esse texto como valor inicial fazia a
        pessoa ter de apagá-lo antes de escrever o nome dela — e quem não
        percebia seguia com o placeholder no cabeçalho do sistema para sempre.
      */}
      <WelcomeForm defaultOrgName={retrato.empresa.aindaSemNomeProprio ? "" : activeOrg.name} orgId={activeOrg.orgId} iaNoPlano={iaNoPlano} />
    </div>
  );
}
