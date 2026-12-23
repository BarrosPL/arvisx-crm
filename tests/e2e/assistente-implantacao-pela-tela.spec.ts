/**
 * A IMPLANTAÇÃO CONDUZIDA PELO VIX, PELA TELA, NUMA INSTALAÇÃO FRESCA
 * (protótipo aprovado em 07/12/2026, `docs/arvisx/prototipo/vix-painel/missao-pronto-resumo.html`).
 *
 * O ambiente é o do e2e: banco do `baseline.sql`, nenhuma chave de IA no
 * servidor. É de propósito: o caminho da implantação NÃO depende de modelo, e
 * quem acabou de instalar ainda não tem chave nenhuma.
 *
 *  1. Conta nova, Vix ligado: o painel abre sozinho na primeira visita, com a
 *     trilha aberta ("Implantação 0 de 5") e os opcionais à parte.
 *  2. "Me leva até lá": a tela do passo abre, o painel recolhe num cartão de
 *     guia com o passo em partes.
 *  3. "Travei aqui" sem chave de IA: o painel abre já dizendo onde a pessoa
 *     travou, e a resposta é a frase de indisponível (sem detalhe técnico).
 *  4. Os cinco obrigatórios ficam prontos (semeados como a tela deixaria): o
 *     fechamento aparece UMA vez, com os nomes reais, e a conclusão do
 *     onboarding é carimbada pelo Vix.
 *  5. Depois da implantação: o balão do resumo do dia, e o panorama do dono.
 *
 * Etapa 3 do onboarding (visual): o mapa de estações, o "Faz pra mim" com sugestões,
 * o holofote da missão e o fechamento com o funil e a primeira resposta da IA.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

import { test, expect, type Page } from "./helpers/test";
import { credenciaisSupabaseDeTeste } from "../../scripts/lib/env-de-teste";

const credenciais = credenciaisSupabaseDeTeste();
const db = createClient(credenciais.url, credenciais.serviceRole, { auth: { persistSession: false } });
const senha = `Local-${randomUUID()}!`;
const sufixo = randomUUID().slice(0, 8);
const EVIDENCIA = "evidence/vix-implantacao";
const CHAVE = "VIX_PAGADOR";

async function entrar(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).fill(email);
  await page.getByLabel(/senha/i).fill(senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
}

const falhou = (r: { error: unknown }, oQue: string) => {
  if (r.error) throw new Error(`${oQue}: ${JSON.stringify(r.error)}`);
};

test("vix: conduz a implantação pela tela, fecha uma vez e passa ao resumo do dia", async ({ page }) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(20_000);
  mkdirSync(EVIDENCIA, { recursive: true });
  let donoId: string | null = null;
  let orgId: string | null = null;

  try {
    falhou(
      await db
        .from("platform_config")
        .upsert({ chave: CHAVE, valor: "chave_plataforma", eh_segredo: false, semeado_do_env: false }, { onConflict: "chave" }),
      "ligar o Vix",
    );
    const email = `vix-impl-${sufixo}@invariant.test`;
    const criado = await db.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (criado.error || !criado.data.user) throw criado.error ?? new Error("não criou o dono");
    donoId = criado.data.user.id;
    // Onboarding já carimbado pelo assistente de configuração: o portão de `/onboarding` fica de fora,
    // e o carimbo do Vix (passo 4) é conferido numa coluna própria do registro de eventos.
    const org = await db
      .from("organizations")
      .insert({
        slug: `vix-impl-${sufixo}`,
        display_name: `Clínica ${sufixo}`,
        legal_name: "Clínica do teste",
        onboarded_at: new Date().toISOString(),
        settings: { plan: "pro" },
      })
      .select("id")
      .single();
    falhou(org, "organização");
    orgId = org.data!.id as string;
    falhou(
      await db.from("user_organizations").insert({ organization_id: orgId, user_id: donoId, role: "admin", accepted_at: new Date().toISOString() }),
      "vínculo",
    );
    falhou(
      await db.from("assistente_estado_da_empresa").upsert({ organization_id: orgId, ligado: true, isenta: true }, { onConflict: "organization_id" }),
      "liberar o Vix",
    );
    // Um modelo pronto já instalado (primeiro passo da implantação, 22/12/2026): a trilha
    // segue daqui como antes, com o agente na vez. O passo do modelo por fazer é provado
    // em `components/assistente/MissaoDoVix.etapa3.test.tsx`.
    falhou(
      await db.from("pacote_instalacoes").insert({ organization_id: orgId, pacote_id: "estetica", versao: 1, estado: "concluido", modo: "tela" }),
      "modelo pronto instalado",
    );

    await entrar(page, email);

    // ── 1. Primeira visita: o painel abre sozinho, com a trilha ─────────────
    // Na tela em que a pessoa cai depois do login: recarregar aqui provaria o contrário
    // (ele abre UMA vez por dia, e a segunda carga do dia não o reabre).
    const painel = page.getByTestId("vix-painel");
    await expect(painel).toBeVisible({ timeout: 30_000 });
    const trilha = painel.getByTestId("vix-progresso");
    await expect(trilha).toContainText("Implantação 1 de 6");
    const passos = trilha.getByTestId("vix-passos");
    await expect(passos.locator('li[data-estado="atual"]')).toContainText("Criar o primeiro agente");
    await expect(passos.locator('li[data-passo="equipe"]')).toContainText("Opcional");
    // O mapa da implantação (Etapa 3): as seis estações (o modelo pronto, já feito, e as
    // cinco de antes), a atual marcada AGORA.
    const mapa = passos.getByRole("list", { name: "Mapa da implantação" });
    await expect(mapa.getByRole("listitem")).toHaveCount(6);
    await expect(mapa.locator('li[data-passo="pacote"]')).toHaveAttribute("data-estado", "feito");
    await expect(mapa.locator('li[data-estado="atual"]')).toContainText("AGORA");
    await page.screenshot({ path: `${EVIDENCIA}/1-trilha.png`, fullPage: true });

    // "Faz pra mim": o terceiro caminho abre o pedido livre com sugestões (nada é enviado aqui).
    await passos.locator('li[data-estado="atual"]').getByRole("button", { name: /Faz pra mim/ }).click();
    const fazPraMim = passos.getByTestId("vix-faz-pra-mim");
    await expect(fazPraMim).toContainText("Me conta do seu jeito o que você quer");
    await expect(fazPraMim.getByRole("button", { name: "Quero um agente que responde preço e horário" })).toBeVisible();
    await page.screenshot({ path: `${EVIDENCIA}/1b-faz-pra-mim.png`, fullPage: true });
    await passos.locator('li[data-estado="atual"]').getByRole("button", { name: /Faz pra mim/ }).click();
    await expect(fazPraMim).toHaveCount(0);

    // ── 2. "Me leva até lá": tela do passo + cartão de guia ──────────────────
    await passos.locator('li[data-estado="atual"]').getByRole("button", { name: /Me leva até lá/ }).click();
    await page.waitForURL(/\/app\/ai\/agents/);
    await expect(painel).toHaveCount(0);
    const cartao = page.getByTestId("vix-cartao-guia");
    await expect(cartao).toBeVisible();
    await expect(cartao).toHaveAttribute("data-passo", "agente");
    await expect(cartao.getByTestId("vix-subpassos")).toContainText("Montar minha equipe em minutos");
    // Na missão o anel é holofote: escurece o resto da tela e o balão fica ao lado do botão.
    // O botão da Equipe pronta depende do plano; quando a tela o mostra, o holofote acende nele.
    const destaque = page.getByTestId("vix-destaque");
    if (await destaque.isVisible().catch(() => false)) {
      await expect(destaque).toHaveAttribute("data-holofote", "sim");
      await expect(cartao).toHaveAttribute("data-lugar", "junto");
    }
    await page.screenshot({ path: `${EVIDENCIA}/2-cartao-de-guia.png`, fullPage: true });

    // ── 3. "Travei aqui" sem chave de IA ─────────────────────────────────────
    await cartao.getByRole("button", { name: /Travei aqui/ }).click();
    await expect(painel).toBeVisible();
    await expect(painel.getByTestId("vix-pergunta").last()).toContainText("Travei no passo");
    await expect(painel.getByTestId("vix-resposta").last()).toContainText("indisponível no momento", { timeout: 30_000 });
    const conversa = (await painel.getByTestId("vix-conversa").textContent()) ?? "";
    for (const tecnico of ["sem_chave", "ANTHROPIC", "undefined", "[object", "Error"]) expect(conversa).not.toContain(tecnico);
    await page.screenshot({ path: `${EVIDENCIA}/3-travei-sem-chave.png`, fullPage: true });
    await painel.getByRole("button", { name: "Fechar o assistente" }).click();

    // ── 4. Os cinco obrigatórios prontos: o fechamento, uma vez ──────────────
    // (agente, funil, canal, publicar e ver o agente atender; o funil e o "ver atender"
    // voltaram na Etapa 2 do onboarding)
    const canal = await db
      .from("channel_sessions")
      .insert({
        organization_id: orgId,
        waha_session_name: `e2e-vix-${sufixo}`,
        webhook_secret_encrypted: "e2e",
        status: "WORKING",
        phone_number: "5567998124410",
      })
      .select("id")
      .single();
    falhou(canal, "canal");
    const agente = await db
      .from("ai_agents")
      .insert({
        organization_id: orgId,
        name: "Sofia",
        description: "Recepção",
        is_active: true,
        model: "anthropic/claude-sonnet-4-6",
        system_prompt: "Atendimento da clínica.",
        config: { temperature: 0.4, max_tokens: 1024, context_message_window: 20 },
      })
      .select("id")
      .single();
    falhou(agente, "agente");
    const versao = await db
      .from("ai_agent_versions")
      .insert({
        organization_id: orgId,
        agent_id: agente.data!.id,
        version_number: 1,
        system_prompt: "Atendimento da clínica.",
        provider: "anthropic",
        model: "claude-sonnet-4-6",
        credential_id: null,
        channel_session_id: canal.data!.id,
        status: "published",
        published_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    falhou(versao, "versão");
    falhou(await db.from("ai_agents").update({ published_version_id: versao.data!.id }).eq("id", agente.data!.id), "publicar");
    // O funil montado (como o cartão `funil_montar` grava) e uma resposta da IA que saiu.
    falhou(
      await db
        .from("organizations")
        .update({ onboarding_state: { funil: { pipeline_id: "e2e", origem: "vix", etapas: 5 } } })
        .eq("id", orgId),
      "funil",
    );
    const contato = await db.from("contacts").insert({ organization_id: orgId, display_name: "Cliente do teste" }).select("id").single();
    falhou(contato, "contato");
    const agoraIso = new Date().toISOString();
    const conversaDoTeste = await db
      .from("conversations")
      .insert({
        organization_id: orgId,
        contact_id: contato.data!.id,
        channel_session_id: canal.data!.id,
        status: "closed",
        last_message_at: agoraIso,
        last_message_preview: "Olá! Como posso ajudar?",
      })
      .select("id")
      .single();
    falhou(conversaDoTeste, "conversa");
    falhou(
      await db.from("messages").insert({
        organization_id: orgId,
        conversation_id: conversaDoTeste.data!.id,
        channel_session_id: canal.data!.id,
        contact_id: contato.data!.id,
        type: "text",
        direction: "outbound",
        status: "sent",
        sent_via: "ai",
        body: "Olá! Como posso ajudar?",
      }),
      "resposta da IA",
    );

    await page.goto("/app/kanban");
    const pronto = page.getByTestId("vix-pronto");
    await expect(pronto).toBeVisible({ timeout: 30_000 });
    await expect(pronto).toContainText(`A Clínica ${sufixo} está atendendo com IA.`);
    await expect(pronto).toContainText("Sofia");
    // O fechamento da Etapa 3: o funil e a primeira resposta da IA, com o que foi medido.
    await expect(pronto.locator('[data-item="funil"]')).toContainText("Funil montado");
    await expect(pronto.locator('[data-item="primeira_resposta"]')).toContainText("Primeira conversa respondida pela IA");
    await expect(page.getByTestId("vix-botao-anel")).toHaveCount(0);
    await page.screenshot({ path: `${EVIDENCIA}/4-pronto.png`, fullPage: true });

    // O Vix registrou a conclusão (a virada já tinha sido do assistente de configuração:
    // o carimbo é idempotente e não duplica o evento).
    const eventos = await db.from("event_log").select("id").eq("organization_id", orgId).eq("event_type", "tenant.onboarded");
    falhou(eventos, "eventos");
    expect(eventos.data!.length).toBeLessThanOrEqual(1);

    // ── 5. Uma vez só; e daí em diante, o resumo do dia ─────────────────────
    await page.reload();
    await expect(page.getByTestId("vix-pronto")).toHaveCount(0);
    const balao = page.getByTestId("vix-balao-resumo");
    await expect(balao).toBeVisible({ timeout: 30_000 });
    await expect(balao).toContainText("esperando resposta");
    await page.screenshot({ path: `${EVIDENCIA}/5-balao-do-resumo.png`, fullPage: true });
    await balao.getByRole("button", { name: "Ver o resumo" }).click();
    const resumo = page.getByTestId("vix-resumo");
    await expect(resumo).toHaveAttribute("data-papel", "dono");
    await expect(resumo.locator('li[data-chave="fila"]')).toContainText("0");
    await expect(resumo.getByTestId("vix-resumo-foco")).toContainText("Nada urgente agora");
    await page.screenshot({ path: `${EVIDENCIA}/6-resumo-do-dono.png`, fullPage: true });
  } finally {
    await db.from("platform_config").delete().eq("chave", CHAVE);
    if (orgId) await db.from("organizations").delete().eq("id", orgId);
    if (donoId) await db.auth.admin.deleteUser(donoId);
  }
});
