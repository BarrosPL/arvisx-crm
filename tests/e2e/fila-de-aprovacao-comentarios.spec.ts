/**
 * FILA DE APROVAÇÃO DO AGENTE DE COMENTÁRIOS — PROVA PELA TELA (entrega 5 da
 * spec `docs/arvisx/specs/agente-de-comentarios.md`, seções 5.7 e 9.2).
 *
 * O caminho de quem usa: o administrador vê o número de sugestões no item
 * "Comentários" do menu, abre "Para aprovar", aprova uma sugestão como está,
 * edita e aprova outra, e descarta uma terceira. Depois, dois pedidos de
 * aprovação ao mesmo tempo sobre a mesma sugestão: só um executa. E o atendente
 * não chega à fila (a tela devolve ao Inbox e a rota responde 403).
 *
 * ─── Onde está a "Graph simulada" ───────────────────────────────────────────
 *
 * A conexão fica em modo de REGISTRO: as ações aprovadas passam por toda a regra
 * de `lib/comentarios/acoes.ts` e são GRAVADAS como simuladas, sem chamar a
 * Graph. É a simulação que o próprio produto oferece. A resposta aceita pela
 * Meta (200 com id) é medida com espião em
 * `lib/channels/meta-social/comentarios-resposta.test.ts`.
 *
 * O agente, a conexão, os comentários e as decisões `aguardando` são semeados
 * direto no banco: o motor que GERA a decisão é a entrega 3 (medido em
 * `tests/invariants/comment-turn-fila.test.ts`); esta spec prova o que a pessoa
 * faz com ela. Tudo é apagado no fim.
 *
 * Pré-requisito: `.e2e-creds.json` (gerado por scripts/seed-e2e-credentials.ts).
 */
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import * as path from "node:path";

import { createClient } from "@supabase/supabase-js";

import { CHANNEL_PROVIDER_SOCIAL_DIRETO } from "@/lib/channels/capabilities";
import { criarAgenteDeComentarios } from "@/lib/comentarios/agentes/servidor";
import { encryptWebhookSecret } from "@/lib/webhooks/secrets";

import { credenciaisSupabaseDeTeste, destinoEhLocal } from "../../scripts/lib/env-de-teste";
import { lerCreds, loginComoAdmin } from "./helpers/login-admin";
import { expect, test, type Page } from "./helpers/test";

const { url, serviceRole } = credenciaisSupabaseDeTeste();
if (!destinoEhLocal(url)) throw new Error("E2E da fila de aprovação recusado: Supabase não é local");
const db = createClient(url, serviceRole, { auth: { autoRefreshToken: false, persistSession: false } });

let creds = lerCreds();
const ORG = (creds as unknown as { org_id?: string }).org_id;
if (!ORG) throw new Error("E2E da fila de aprovação: .e2e-creds.json sem org_id (rode o seed de credenciais)");

const EVIDENCE = path.join(process.cwd(), "evidence", "agente-de-comentarios", "fila-de-aprovacao");
mkdirSync(EVIDENCE, { recursive: true });

const SUFIXO = Date.now().toString(36);
const numerico = () => `17${randomInt(10 ** 12, 10 ** 13)}`;

let canal = "";
let agente = "";
const decisoes: Record<"aprovar" | "editar" | "descartar" | "corrida", string> = {
  aprovar: "",
  editar: "",
  descartar: "",
  corrida: "",
};
const comentarios: Record<keyof typeof decisoes, string> = { aprovar: "", editar: "", descartar: "", corrida: "" };

const TEXTOS: Record<keyof typeof decisoes, { comentario: string; publico: string }> = {
  aprovar: { comentario: `Vocês entregam em Curitiba? (${SUFIXO})`, publico: `Entregamos sim! (${SUFIXO}-1)` },
  editar: { comentario: `Qual o horário da loja? (${SUFIXO})`, publico: `Abrimos às 9h. (${SUFIXO}-2)` },
  descartar: { comentario: `Que lindo! (${SUFIXO})`, publico: `Obrigado! (${SUFIXO}-3)` },
  corrida: { comentario: `Tem tamanho P? (${SUFIXO})`, publico: `Temos sim! (${SUFIXO}-4)` },
};

async function decisao(id: string) {
  const { data, error } = await db
    .from("decisoes_de_comentario")
    .select("estado, revision, aprovada_por_user_id, texto_publico")
    .eq("organization_id", ORG!)
    .eq("id", id)
    .single();
  if (error) throw new Error(`decisoes_de_comentario: ${error.message}`);
  return data as { estado: string; revision: number; aprovada_por_user_id: string | null; texto_publico: string | null };
}

async function comentario(id: string) {
  const { data, error } = await db
    .from("social_comments")
    .select("estado, public_reply")
    .eq("organization_id", ORG!)
    .eq("id", id)
    .single();
  if (error) throw new Error(`social_comments: ${error.message}`);
  return data as { estado: string; public_reply: { simulada: boolean; texto: string } | null };
}

const cartao = (page: Page, texto: string) => page.getByTestId("sugestao").filter({ hasText: texto });

test.describe.configure({ mode: "serial", timeout: 180_000 });

test.describe("fila de aprovação do agente de comentários", () => {
  test.beforeAll(async () => {
    const segredo = await encryptWebhookSecret(db, randomBytes(32).toString("hex"));
    const token = await encryptWebhookSecret(db, `token-sintetico-${randomUUID()}`);
    if (!segredo || !token) throw new Error("E2E da fila: a cifra do banco local não respondeu");
    const sessao = await db
      .from("channel_sessions")
      .insert({
        organization_id: ORG,
        provider: CHANNEL_PROVIDER_SOCIAL_DIRETO,
        meta_social_account_id: numerico(),
        meta_social_page_id: numerico(),
        meta_social_token_encrypted: token,
        webhook_path_token: randomBytes(24).toString("hex"),
        webhook_secret_encrypted: segredo,
        display_name: `instagram · @e2e-fila-${SUFIXO}`,
        status: "WORKING",
        metadata: {
          social_platform: "instagram",
          meta_page_name: "Página E2E",
          comentarios_modo: "registrar",
          meta_escopos_concedidos: ["instagram_basic", "instagram_manage_comments", "instagram_manage_messages", "pages_manage_metadata"],
        },
      })
      .select("id")
      .single();
    if (sessao.error || !sessao.data) throw new Error(`channel_sessions: ${sessao.error?.message}`);
    canal = (sessao.data as { id: string }).id;

    const criado = await criarAgenteDeComentarios(
      db,
      { org: ORG!, userId: null },
      { nome: `Fila e2e ${SUFIXO}`, provider: "anthropic", model: "anthropic/claude-sonnet-4-6" },
    );
    if (!criado.ok) throw new Error(`agente: ${criado.mensagem}`);
    agente = criado.agentId;
    // Ações do agente: pública e passar para a equipe (padrão), privada desligada.

    const agora = Date.now();
    for (const [i, chave] of (["aprovar", "editar", "descartar", "corrida"] as const).entries()) {
      const c = await db
        .from("social_comments")
        .insert({
          organization_id: ORG,
          channel_session_id: canal,
          rede: "instagram",
          comment_id: numerico(),
          media_id: numerico(),
          media_product_type: "REELS",
          author_id: numerico(),
          author_username: `cliente.fila.${SUFIXO}.${i + 1}`,
          text: TEXTOS[chave].comentario,
          commented_at: new Date(agora - (i + 1) * 60_000).toISOString(),
          estado: "sugerido",
        })
        .select("id")
        .single();
      if (c.error || !c.data) throw new Error(`social_comments: ${c.error?.message}`);
      comentarios[chave] = (c.data as { id: string }).id;
      const d = await db
        .from("decisoes_de_comentario")
        .insert({
          organization_id: ORG,
          social_comment_id: comentarios[chave],
          agent_id: agente,
          agent_version_id: criado.versionId,
          classe: chave === "descartar" ? "elogio" : "duvida",
          acoes: ["responder_publico"],
          texto_publico: TEXTOS[chave].publico,
          motivo: `Motivo e2e ${chave}`,
          estado: "aguardando",
          decidida_por: "agente",
        })
        .select("id")
        .single();
      if (d.error || !d.data) throw new Error(`decisoes_de_comentario: ${d.error?.message}`);
      decisoes[chave] = (d.data as { id: string }).id;
    }
  });

  test.afterAll(async () => {
    if (canal) {
      await db.from("social_comments").delete().eq("organization_id", ORG!).eq("channel_session_id", canal);
      await db.from("channel_sessions").delete().eq("organization_id", ORG!).eq("id", canal);
    }
    if (agente) await db.from("ai_agents").update({ archived_at: new Date().toISOString() }).eq("organization_id", ORG!).eq("id", agente);
  });

  test("o menu mostra as sugestões; aprovar, editar e descartar pela tela (modo de registro)", async ({ page }) => {
    creds = await loginComoAdmin(page, creds);
    await page.goto("/app/inbox");

    // 1. O item "Comentários" do menu, com o número de sugestões esperando (P3).
    const menu = page.getByRole("navigation", { name: "Navegação principal" });
    const item = menu.getByRole("link", { name: /Comentários/ });
    await expect(item).toBeVisible();
    await expect(menu.getByTestId("contador-de-comentarios")).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE, "01-menu-com-contador.png") });

    // 2. A sub-tela "Para aprovar", com endereço próprio.
    await page.goto("/app/inbox/comentarios/aprovar");
    await expect(page.getByRole("link", { name: /Para aprovar \(\d+\)/ })).toBeVisible();
    await expect(cartao(page, TEXTOS.aprovar.comentario)).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE, "02-para-aprovar.png"), fullPage: true });

    // 3. Aprovar como está: a resposta pública sai SIMULADA (modo de registro).
    await cartao(page, TEXTOS.aprovar.comentario).getByRole("button", { name: "Aprovar" }).click();
    await expect(page.getByText("Aprovada. A conexão está em modo de registro: nada foi publicado.")).toBeVisible();
    await expect(cartao(page, TEXTOS.aprovar.comentario)).toHaveCount(0);
    const aprovada = await decisao(decisoes.aprovar);
    expect(aprovada.estado).toBe("executada");
    expect(aprovada.aprovada_por_user_id).not.toBeNull();
    const respondido = await comentario(comentarios.aprovar);
    expect(respondido.estado).toBe("respondido");
    expect(respondido.public_reply).toMatchObject({ simulada: true, texto: TEXTOS.aprovar.publico });

    // 4. Editar e aprovar: o texto que sai é o da pessoa.
    const editar = cartao(page, TEXTOS.editar.comentario);
    await editar.getByRole("button", { name: "Editar" }).click();
    const novoTexto = `Abrimos às 9h e fechamos às 18h. (${SUFIXO})`;
    await editar.getByLabel("Resposta pública").fill(novoTexto);
    await page.screenshot({ path: path.join(EVIDENCE, "03-editando.png"), fullPage: true });
    await editar.getByRole("button", { name: "Salvar e aprovar" }).click();
    await expect(cartao(page, TEXTOS.editar.comentario)).toHaveCount(0);
    expect(await decisao(decisoes.editar)).toMatchObject({ estado: "editada", texto_publico: novoTexto });
    expect((await comentario(comentarios.editar)).public_reply).toMatchObject({ simulada: true, texto: novoTexto });

    // 5. Descartar: nada sai, o comentário volta para a equipe.
    await cartao(page, TEXTOS.descartar.comentario).getByRole("button", { name: "Descartar" }).click();
    await expect(page.getByText("Sugestão descartada. O comentário voltou para a equipe.")).toBeVisible();
    expect((await decisao(decisoes.descartar)).estado).toBe("descartada");
    expect(await comentario(comentarios.descartar)).toMatchObject({ estado: "novo", public_reply: null });
    await page.screenshot({ path: path.join(EVIDENCE, "04-depois-de-resolver.png"), fullPage: true });
  });

  test("dois pedidos de aprovação ao mesmo tempo: só um executa", async ({ page }) => {
    creds = await loginComoAdmin(page, creds);
    const rota = `/api/v1/social-comments/sugestoes/${decisoes.corrida}/aprovar`;
    const [a, b] = await Promise.all([
      page.request.post(rota, { data: { revision: 1 } }),
      page.request.post(rota, { data: { revision: 1 } }),
    ]);
    const status = [a.status(), b.status()].sort();
    expect(status).toEqual([200, 409]);
    expect((await decisao(decisoes.corrida)).estado).toBe("executada");
    expect((await comentario(comentarios.corrida)).public_reply).toMatchObject({ simulada: true, texto: TEXTOS.corrida.publico });
  });

  test("resposta publicada pelo agente sozinho leva o selo com o nome do agente (entrega 6)", async ({ page }) => {
    // O que `responderSozinho` grava ao publicar em modo de registro: a pública
    // simulada com `quem` = o agente. O caminho até aqui é medido em
    // `lib/comentarios/agentes/aprovacao.test.ts` e `tests/invariants/comment-turn-sozinho.test.ts`;
    // esta spec prova o que a equipe vê.
    const texto = `Chega amanhã? (${SUFIXO}-sozinho)`;
    const publica = `Chega sim! (${SUFIXO}-5)`;
    const c = await db.from("social_comments").insert({
      organization_id: ORG,
      channel_session_id: canal,
      rede: "instagram",
      comment_id: numerico(),
      media_id: numerico(),
      media_product_type: "REELS",
      author_id: numerico(),
      author_username: `cliente.fila.${SUFIXO}.5`,
      text: texto,
      commented_at: new Date().toISOString(),
      estado: "respondido",
      public_reply: {
        id: null,
        texto: publica,
        quando: new Date().toISOString(),
        quem: { tipo: "ai_agent", id: agente },
        simulada: true,
        situacao: "concluida",
      },
    });
    expect(c.error, "semear o comentário respondido pelo agente").toBeNull();

    creds = await loginComoAdmin(page, creds);
    await page.goto("/app/inbox/comentarios");
    const card = page.getByTestId("comentario").filter({ hasText: texto });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.getByTestId("selo-pelo-agente")).toHaveText(`Pelo agente Fila e2e ${SUFIXO}`, { timeout: 15_000 });
    await expect(card.getByText(publica)).toBeVisible();
    await card.screenshot({ path: path.join(EVIDENCE, "05-respondido-pelo-agente.png") });
  });

  test("o atendente não chega à fila: a tela devolve ao Inbox e a rota responde 403", async ({ page }) => {
    const atendente = creds.users.agent;
    test.skip(!atendente, ".e2e-creds.json sem usuário atendente");
    await page.goto("/login");
    await page.locator("#email").fill(atendente!.email);
    await page.locator("#password").fill(creds.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL(/\/app\//);
    await page.goto("/app/inbox/comentarios/aprovar");
    await page.waitForURL(/\/app\/inbox(\?|$)/);
    const r = await page.request.get("/api/v1/social-comments/sugestoes?fila=aprovar");
    expect(r.status()).toBe(403);
    await expect(page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: /Comentários/ })).toHaveCount(0);
  });
});
