/**
 * AGENTE DE COMENTÁRIOS — CRIAR, CONFIGURAR E PUBLICAR PELA TELA (entrega 4 da
 * spec `docs/arvisx/specs/agente-de-comentarios.md`).
 *
 * O caminho de quem usa, sem seed do agente: em IA › Agentes, "Criar novo"
 * pergunta o tipo; "Comentários" pede o nome, cria e abre o editor. Ali a pessoa
 * escreve as instruções (vão para o rascunho), liga "Criar contato e negócio"
 * com o funil (operação, vale na hora), testa um comentário sem efeito e publica.
 * Depois troca a autonomia para "Responder sozinho" (entrega 6), com a
 * confirmação e o aviso que a tela mostra.
 *
 * O que o banco confirma no fim, pelo service role: o agente é `channel =
 * comments`, tem versão publicada, a operação ficou com `criar_lead` e o funil,
 * e o Testar não gravou comentário nem decisão.
 *
 * O que esta spec NÃO prova: a decisão do modelo no Testar. Nesta parte do CI o
 * provedor é controlado (`INTERNAL_AGENT_RUN_STUB`), então a resposta é a do
 * dublê; a régua da decisão é medida em `lib/comentarios/agentes/motor/simulacao.test.ts`
 * e a prova em par (tela e função com o mesmo comentário) na rota do Testar.
 */
import * as fs from "node:fs";
import * as path from "node:path";

import { createClient } from "@supabase/supabase-js";

import { bufToBytea, encryptKey } from "@/lib/crypto/aes_gcm";

import { credenciaisSupabaseDeTeste } from "../../scripts/lib/env-de-teste";
import { expect, test } from "./helpers/test";
import { lerCreds, loginComoAdmin, type CredsE2E } from "./helpers/login-admin";

const EVIDENCIA = path.join(process.cwd(), "evidence", "agente-de-comentarios");
const credenciais = credenciaisSupabaseDeTeste();
const db = createClient(credenciais.url, credenciais.serviceRole, { auth: { persistSession: false } });

let creds: CredsE2E = lerCreds();

test.use({ locale: "pt-BR" });
test.describe.configure({ timeout: 240_000 });

test.beforeEach(async ({ page }) => {
  fs.mkdirSync(EVIDENCIA, { recursive: true });
  creds = await loginComoAdmin(page, creds);
});

test("cria pelo tipo, configura, testa sem efeito e publica o agente de comentários", async ({ page }) => {
  const nome = `Comentários e2e ${Date.now()}`;

  // 1. "Criar novo" pergunta o tipo.
  await page.goto("/app/ai/agents");
  await page.getByTestId("novo-agente").first().click();
  await expect(page.getByText("Que tipo de agente você quer criar?")).toBeVisible();
  await page.getByTestId("tipo-comentarios").click();
  await page.getByTestId("nome-do-novo-agente").fill(nome);
  await page.screenshot({ path: path.join(EVIDENCIA, "01-novo-agente-tipo.png") });
  await page.getByTestId("continuar-novo-agente").click();

  // 2. O editor abre na aba Instruções, com endereço próprio.
  await page.waitForURL(/\/app\/ai\/agents\/[0-9a-f-]+\/comentarios\/instrucoes$/, { timeout: 30_000 });
  const agentId = page.url().match(/agents\/([0-9a-f-]+)\/comentarios/)![1]!;
  await expect(page.getByTestId("estado-do-agente")).toHaveText("Rascunho");

  // A chave da organização, conferida, do provedor que o agente nasceu usando.
  // O CI não tem chave de IA da instalação, e a publicação exige chave validada;
  // sem semear a própria, o teste dependeria do que outras specs deixam na org
  // dividida (medido: uma chave ativa e não validada, e o Publicar deu 422).
  const { data: versao } = await db
    .from("ai_agent_versions")
    .select("organization_id, provider, model")
    .eq("agent_id", agentId)
    .single();
  const rotuloDaChave = `Chave e2e comentários ${Date.now()}`;
  const cifrada = encryptKey("e2e-comentarios-provedor-controlado");
  const { data: chave, error: erroDaChave } = await db
    .from("ai_provider_credentials")
    .insert({
      organization_id: versao!.organization_id,
      provider: versao!.provider,
      label: rotuloDaChave,
      api_key_encrypted: bufToBytea(cifrada.ciphertext),
      api_key_iv: bufToBytea(cifrada.iv),
      api_key_tag: bufToBytea(cifrada.tag),
      api_key_last4: cifrada.last4,
      is_active: true,
      validated_at: new Date().toISOString(),
      models_available: [versao!.model],
    })
    .select("id")
    .single();
  expect(erroDaChave, "semear a chave validada").toBeNull();
  await page.reload();

  const instrucoes = page.getByTestId("instrucoes-do-agente");
  await instrucoes.fill(
    "Tom de voz: simpático. Agradeça elogios e convide quem tiver dúvida a chamar no privado. Nunca diga preço que não esteja no catálogo.",
  );
  // A chave: a da organização semeada acima.
  await page.locator("#chave-do-agente").selectOption({ label: rotuloDaChave });
  await page.getByTestId("salvar-instrucoes").click();
  await expect(page.getByText("Rascunho salvo. Publique para valer nos comentários.")).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: path.join(EVIDENCIA, "02-editor-instrucoes.png"), fullPage: true });

  // 3. Ações: ligar "Criar contato e negócio" exige o funil.
  await page.getByTestId("aba-acoes").click();
  await page.waitForURL(/\/comentarios\/acoes$/);
  await page.getByTestId("interruptor-criar_lead").click();
  await expect(page.getByText("Para criar contato e negócio, escolha o funil.")).toBeVisible();
  await expect(page.getByTestId("salvar-acoes")).toBeDisabled();
  await page.getByTestId("funil-do-lead").selectOption({ index: 1 });
  await page.getByTestId("salvar-acoes").click();
  await expect(page.getByText("Salvo. Já vale para os próximos comentários.")).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: path.join(EVIDENCIA, "03-editor-acoes.png"), fullPage: true });

  // 4. Testar: mostra o resultado e não grava nada.
  await page.getByTestId("aba-testar").click();
  await page.waitForURL(/\/comentarios\/testar$/);
  await page.getByTestId("comentario-de-teste").fill("Quanto custa e como faço para comprar?");
  await page.getByTestId("testar-comentario").click();
  await expect(page.getByTestId("resultado-do-teste")).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: path.join(EVIDENCIA, "04-testar.png"), fullPage: true });

  // 5. Publicar, com confirmação.
  await page.getByTestId("publicar-agente").click();
  await page.getByTestId("confirmar-publicacao").click();
  await expect(page.getByTestId("estado-do-agente")).toHaveText("No ar", { timeout: 20_000 });

  // O banco confirma o que a tela disse.
  const { data: agente } = await db
    .from("ai_agents")
    .select("organization_id, channel, published_version_id, paused_at")
    .eq("id", agentId)
    .single();
  expect(agente?.channel).toBe("comments");
  expect(agente?.published_version_id).not.toBeNull();
  const { data: operacao } = await db
    .from("agentes_de_comentarios")
    .select("criar_lead, pipeline_id")
    .eq("agent_id", agentId)
    .single();
  expect(operacao?.criar_lead).toBe(true);
  expect(operacao?.pipeline_id).not.toBeNull();
  const { count: decisoes } = await db
    .from("decisoes_de_comentario")
    .select("id", { count: "exact", head: true })
    .eq("agent_id", agentId);
  expect(decisoes).toBe(0);

  // 5b. Autonomia (entrega 6): "Responder sozinho" pede confirmação com a frase
  //     da spec; confirmado, a tela avisa o que isso quer dizer e o banco grava.
  await page.getByTestId("aba-autonomia").click();
  await page.waitForURL(/\/comentarios\/autonomia$/);
  await expect(page.getByTestId("autonomia-sugerir")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("autonomia-sozinho").click();
  await expect(
    page.getByText("A partir daqui o agente publica respostas sem ninguém aprovar, nas conexões em Ativo."),
  ).toBeVisible();
  await page.screenshot({ path: path.join(EVIDENCIA, "05-confirmar-responder-sozinho.png") });
  await page.getByTestId("confirmar-responder-sozinho").click();
  await expect(page.getByText("O agente está publicando sem aprovação.", { exact: false })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("autonomia-sozinho")).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: path.join(EVIDENCIA, "06-autonomia-sozinho.png"), fullPage: true });
  const { data: autonomia } = await db.from("agentes_de_comentarios").select("autonomia").eq("agent_id", agentId).single();
  expect(autonomia?.autonomia).toBe("sozinho");

  // 6. A lista mostra o tipo, e o agente não vira destino de conversa.
  await page.goto("/app/ai/agents");
  await page.getByTestId("filtro-tipo-do-agente").selectOption("comentarios");
  await expect(page.getByText(nome)).toBeVisible();
  const assignable = await page.request.get("/api/v1/ai/agents/assignable");
  const corpo = (await assignable.json()) as { data: Array<{ agent_id: string }> };
  expect(corpo.data.some((a) => a.agent_id === agentId)).toBe(false);

  // Limpa: arquiva, para não deixar agente de teste no ar no banco compartilhado.
  await db.from("ai_agents").update({ archived_at: new Date().toISOString() }).eq("id", agentId);
  await db.from("ai_provider_credentials").update({ is_active: false }).eq("id", chave!.id);
});
