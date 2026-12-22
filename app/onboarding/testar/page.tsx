import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TestarClient } from "./_client";
import { traduzir } from "@/lib/i18n/dicionario";
import { iaNoPlanoDaOrg } from "@/lib/onboarding/contexto";

export const dynamic = "force-dynamic";

/**
 * "Ver ele atender" — o passo que faltava no fim do wizard.
 *
 * O onboarding terminava com um botão "Ir para o Inbox" que entregava a pessoa
 * numa caixa vazia dizendo "Sem conversas por aqui". Ela tinha acabado de montar
 * um funcionário e nunca o vira fazer nada. Se algo estivesse errado — chave sem
 * saldo, modelo que não responde — ela só descobriria quando um cliente de
 * verdade escrevesse.
 *
 * Aqui o ensaio roda o runtime real com `is_dry_run=true`: nada é enviado pelo
 * WhatsApp, nenhuma conversa é criada, nenhum contato é tocado.
 */
export default async function TestarPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/login");
  // Plano sem IA: o ensaio chama a API de agentes, que responde 403
  // `fora_do_plano`. O passo não existe no roteiro; volta ao roteador.
  if (!(await iaNoPlanoDaOrg(activeOrg.orgId))) redirect("/onboarding");
  const idioma = user.idioma;

  const admin = createAdminClient();
  const { data: agente } = await admin
    .from("ai_agents")
    .select("id, name, published_version_id")
    .eq("organization_id", activeOrg.orgId)
    .eq("is_default", true)
    .maybeSingle();

  // O último ensaio que deu resposta (a pergunta e a resposta que o próprio
  // ensaio grava em `ai_agent_runs`): quem volta a este passo vê a conversa,
  // como no protótipo, em vez de um campo vazio.
  const versaoPublicada = (agente?.published_version_id as string | null | undefined) ?? null;
  const { data: ultimo } = versaoPublicada
    ? await admin
        .from("ai_agent_runs")
        .select("input_text, output_text")
        .eq("organization_id", activeOrg.orgId)
        .eq("agent_version_id", versaoPublicada)
        .eq("is_dry_run", true)
        .eq("status", "completed")
        .not("output_text", "is", null)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };
  const ultimoEnsaio =
    ultimo?.input_text && ultimo?.output_text
      ? { pergunta: ultimo.input_text as string, resposta: ultimo.output_text as string }
      : null;

  return (
    <div className="grid gap-4 [&>*]:min-w-0">
      <header>
        <h2 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.025em]">{traduzir("Veja ele atender", idioma)}</h2>
        <p className="mt-1.5 text-text-muted">
          {traduzir(
            "Escreva como se fosse um cliente. Nada é enviado pelo WhatsApp — é só um ensaio, entre você e ele.",
            idioma,
          )}
        </p>
      </header>
      <TestarClient
        nome={(agente?.name as string | undefined) ?? null}
        agenteId={(agente?.id as string | undefined) ?? null}
        versaoId={versaoPublicada}
        ultimoEnsaio={ultimoEnsaio}
      />
    </div>
  );
}
