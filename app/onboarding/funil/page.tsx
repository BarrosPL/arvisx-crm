import { conexaoDoFunil } from "@/lib/assistente-gerencial/conexao-do-funil";
import { assistenteHabilitado } from "@/lib/assistente-gerencial/habilitado";
import { QuadroClient } from "./_client";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { dadosDoPasso } from "@/lib/onboarding/quadro-do-passo";
import { QuadroComAssistente } from "@/components/assistente-gerencial/AssistenteDoFunilInicial";
import { traduzir } from "@/lib/i18n/dicionario";
import { iaNoPlanoDaOrg } from "@/lib/onboarding/contexto";
import { roleAtLeast } from "@/lib/auth/types";

export const dynamic = "force-dynamic";

/**
 * "Onde ele organiza" — o quadro de clientes.
 *
 * O gatilho `trg_seed_default_pipeline_for_org` semeia o MESMO funil de
 * e-commerce em toda organização: "Carrinho abandonado", "Em separação",
 * "Enviado". A clínica que instalava o sistema abria o quadro dela e lia isso,
 * sem nunca ter sido perguntada em que ramo estava.
 *
 * A sugestão é pedida no RENDER, não num clique: a pessoa chega no passo com a
 * proposta já na tela. Mandar clicar em "gerar sugestão" antes cobraria um passo
 * a mais para chegar exatamente ao mesmo lugar.
 */
export default async function FunilPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/login");
  const idioma = user.idioma;

  // Sem IA no plano não há "ele" que organize: o quadro é da empresa e da equipe.
  const iaNoPlano = await iaNoPlanoDaOrg(activeOrg.orgId);
  // A regra do plano sem IA (quadro do pacote, sem chamar IA) mora em `dadosDoPasso`.
  const { atual, sugestao } = await dadosDoPasso(activeOrg.orgId, activeOrg.name);

  const comAssistente =
    !user.support &&
    roleAtLeast(activeOrg.role, "admin") &&
    (await assistenteHabilitado(activeOrg.orgId));

  return (
    <div className="grid gap-4 [&>*]:min-w-0">
      <header>
        <h2 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.025em]">
          {traduzir(iaNoPlano ? "Onde ele organiza seus clientes" : "Seu funil de clientes", idioma)}
        </h2>
        <p className="mt-1.5 text-text-muted">
          {traduzir(
            iaNoPlano
              ? "Cada cliente vira um cartão que anda por essas colunas. Ele mesmo move o cartão conforme a conversa avança — por isso cada coluna diz também quando ele deve usá-la."
              : "Cada cliente vira um cartão que anda por essas colunas. Você e a equipe movem o cartão conforme a conversa avança.",
            idioma,
          )}
        </p>
      </header>
      {comAssistente ? (
        <QuadroComAssistente
          key={JSON.stringify([activeOrg.orgId, user.id])}
          conexao={await conexaoDoFunil(activeOrg.orgId)}
          usuarioDaAba={user.id}
          atual={atual}
          sugestao={sugestao}
          iaNoPlano={iaNoPlano}
          organizacaoDaAba={activeOrg.orgId}
        />
      ) : (
        <QuadroClient atual={atual} sugestao={sugestao} iaNoPlano={iaNoPlano} />
      )}
    </div>
  );
}
