/**
 * GET/POST /api/v1/tags/vocabulario — o vocabulário de etiquetas da organização
 * ativa, e as operações que faltavam nele (issue #852, fatia S4; cor: #1271, S6).
 *
 * ── Por que manager, e não agent ─────────────────────────────────────────────
 *
 * A leitura é inofensiva, mas a escrita REESCREVE o vocabulário de todo mundo da
 * organização, inclusive as regras `add_tag` e `remove_tag` — é decisão de
 * configuração, não de atendimento. Mesmo gate do roteamento de filas
 * (`settings_routing`), que também é configuração de organização.
 *
 * `definir_cor` é configuração pelo mesmo motivo, ainda que não toque em linha
 * nenhuma: quem escolhe a cor de "reclamação" está dizendo como a organização
 * inteira lê a lista. A leitura leve das cores para o CHIP tem portão próprio
 * (`GET /api/v1/tags/cores`, `viewer`) — o que muda ali é a pergunta, não o
 * dado: "de que cor é esta etiqueta" não é "posso mexer nesta etiqueta".
 *
 * ── Por que a rota existe, se o Inbox já lê `GET /conversation-tags` ─────────
 *
 * São perguntas diferentes. `conversation-tags` responde "que etiqueta eu posso
 * oferecer neste atendimento" (vocabulário + o que está em uso). Esta responde
 * "onde esta etiqueta está, com que peso, e o que acontece se eu mexer nela" —
 * com uso por tabela e o número de regras de agente que ainda escrevem o nome.
 * A tela de Tags precisa das duas informações antes de deixar renomear: sem
 * elas, renomear é aposta.
 *
 * ── Contrato de leitura (combinado no fio da #852) ───────────────────────────
 *
 * `data` é uma lista, uma linha por etiqueta:
 * `{ tag, uso_em_contatos, uso_em_leads, uso_em_conversas, em_regras, cor,
 *    descricao, no_vocabulario }` — os mesmos nomes de campo que a leitura "em
 * uso" já usa, para a troca de fonte custar uma linha por campo.
 */
import { randomUUID } from "node:crypto";
import { tagsPageQuerySchema, tagsPageResultSchema } from "@/lib/schemas/tags";
import type { NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { mfaEmDivida } from "@/lib/auth/server";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { operarVocabularioDeTags } from "@/lib/tags/operar-vocabulario";
import { vocabularioDeTagsSchema, type LinhaDeVocabulario } from "@/lib/schemas/tags";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const auth = await resolveAuthDual(req, {
    requestId,
    resource: "settings_tags",
    role: "manager",
    scope: "config:read",
    tokenRole: "admin",
  });
  if (!auth.ok) return auth.response;
  const teto = await tetoDeEscritaDoToken(auth, "tags.vocabulario", requestId);
  if (teto) return teto;
  // O MFA é de PESSOA: o token não tem fator, quem o prova é a sessão. No ramo do
  // token a verificação não se aplica (a mesma régua de `channel-sessions`).
  if (auth.via === "session" && (await mfaEmDivida()))
    return fail("mfa_required", "Confirme a verificação em duas etapas.", 403, { requestId });

  if (req.nextUrl.searchParams.has("page") || req.nextUrl.searchParams.has("busca")) {
    const parsed = tagsPageQuerySchema.safeParse({
      page: req.nextUrl.searchParams.get("page") ?? undefined,
      busca: req.nextUrl.searchParams.get("busca") ?? undefined,
    });
    if (!parsed.success) return fail("validation_failed", "Confira a busca e a página.", 422, { requestId });
    const db = auth.supabase;
    const { data, error } = await db.rpc("fn_vocabulario_de_tags_pagina", {
      p_org: auth.organizationId, p_busca: parsed.data.busca,
      p_offset: (parsed.data.page - 1) * 100, p_limit: 100,
    });
    const page = tagsPageResultSchema.safeParse(data);
    if (error || !page.success) return fail("internal_error", "Não foi possível carregar as etiquetas.", 500, { requestId });
    return ok(page.data.items, { requestId, meta: { total: page.data.total, page: parsed.data.page, per_page: 100 } });
  }

  const db = auth.supabase;
  // Client da SESSÃO: a função é `security invoker`, então quem recorta a
  // organização é a RLS e o `p_org` da sessão — pedir a de outro tenant não
  // devolve nada. No ramo do token o client é o admin (sem RLS): quem recorta é o
  // `p_org` da linha do token, que a própria função também filtra por dentro.
  const { data, error } = await db.rpc("fn_vocabulario_de_tags", {
    p_org: auth.organizationId,
  });
  if (error) return fail("internal_error", "Não foi possível carregar as etiquetas.", 500, { requestId });

  const tags = (data ?? []) as LinhaDeVocabulario[];
  return ok(tags, {
    requestId,
    meta: {
      total: tags.length,
      // Quantas etiquetas a TELA não pode renomear em silêncio: cada uma delas
      // é um agente que ainda vai escrever esse nome amanhã.
      em_regras: tags.filter((t) => t.em_regras > 0).length,
    },
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  const denied = await requireSupportWrite();
  if (denied) return denied;
  const requestId = randomUUID();
  // ⚠️ SEM `allowPlatformAdmin`. O portão de escrita é o da FUNÇÃO
  // (`fn_role_at_least(p_org, 'manager')`, que não conhece platform admin), e
  // deixar passar aqui só adiava o 42501 → 403 para depois do clique. A leitura
  // acima segue a mesma régua, para a tela não oferecer o que a escrita recusa.
  const auth = await requireRole("manager", { requestId, resource: "settings_tags" });
  if (!auth.ok) return auth.response;
  if (await mfaEmDivida())
    return fail("mfa_required", "Confirme a verificação em duas etapas.", 403, { requestId });

  const parsed = vocabularioDeTagsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail("validation_failed", "Confira a etiqueta, o novo nome e a cor.", 422, {
      requestId,
      details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  // A escrita (conferência do destino da junção, a função do banco numa
  // transação, auditoria) mora em `lib/tags/operar-vocabulario.ts`: o Vix
  // (`etiqueta_criar`, `etiqueta_renomear`) grava pelo MESMO caminho.
  const db = await createClient();
  const { acao, tag } = parsed.data;
  // #5012 — `criar` dá nome e cor a uma etiqueta antes do primeiro uso. A
  // conferência do nome repetido vem ANTES de qualquer escrita: num nome que já
  // existe `definir_cor` (a operação que acrescenta ao vocabulário curado) só
  // trocaria a cor dele, e o operador talvez nem soubesse que a etiqueta
  // existia. A busca é a MESMA paginada da tela e da junção (#2855).
  // ponytail: lê só os 200 primeiros nomes que CONTÊM o nome; acima disso um
  // nome existente pode escapar e `definir_cor` só repinta a cor dele — sem
  // perda de dado.
  if (acao === "criar") {
    const { data: achadas, error: erroDaBusca } = await db.rpc("fn_vocabulario_de_tags_pagina", {
      p_org: auth.org.orgId,
      p_busca: tag.trim(),
      p_offset: 0,
      p_limit: 200,
    });
    const pagina = tagsPageResultSchema.safeParse(achadas);
    if (erroDaBusca || !pagina.success)
      return fail("internal_error", "Não foi possível concluir a operação.", 500, { requestId });
    const chave = tag.trim().toLowerCase();
    if (pagina.data.items.some((linha) => linha.tag.trim().toLowerCase() === chave))
      return fail(
        "tag_ja_existe",
        "Essa etiqueta já existe. Para mudar a cor dela, use o botão Cor na lista.",
        422,
        { requestId },
      );
  }

  // #5012 — `criar` não tem migration própria: `definir_cor` é a operação que JÁ
  // acrescenta ao vocabulário curado (`organizations.settings.tags`) o nome
  // ausente, com a cor pedida. O nome repetido já foi recusado acima; a
  // resposta fala a ação que a tela pediu.
  const r = await operarVocabularioDeTags(
    db,
    { organizationId: auth.org.orgId, userId: auth.user.id, requestId },
    acao === "criar" ? { ...parsed.data, acao: "definir_cor" } : parsed.data,
  );
  if (!r.ok) return fail(r.code, r.message, r.status, { requestId });
  return ok({ ...r.data, ...(acao === "criar" ? { acao: "criar" } : {}) }, { requestId });
}
