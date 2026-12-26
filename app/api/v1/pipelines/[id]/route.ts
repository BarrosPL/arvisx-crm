import { requireSupportWrite } from "@/lib/impersonate/support";
/**
 * PATCH/DELETE /api/v1/pipelines/[id] — renomear, descrever, reordenar, eleger
 * padrão, arquivar e (só no caso limpo) excluir um funil.
 *
 * ⚠️ DELETE ARQUIVA POR PADRÃO. Três dependências cobram isso, e só uma delas o
 * banco defende sozinho: `crm_leads_pipeline_id_fkey` é `ON DELETE RESTRICT` (o
 * Postgres recusa funil com negócio), mas `webhook_sources.default_pipeline_id` é
 * `ON DELETE CASCADE` — apagar o funil apagaria a fonte de webhook do cliente EM
 * SILÊNCIO — e `automation_rules.actions` cita `pipeline_id` dentro de jsonb, sem
 * FK nenhuma. `?definitivo=1` só passa pelo caso honesto do "criei sem querer":
 * funil sem negócio, sem formulário e sem automação apontando para ele.
 *
 * Desde a #4043 o PATCH também aceita `ordem_dos_campos`: as CHAVES dos campos
 * personalizados na ordem nova, que são gravadas em `settings.fields` como
 * permutação dos objetos já existentes (nada nasce, nada morre, nenhum atributo
 * é reescrito).
 *
 * Auth: sessão por cookie, papel manager+. `organization_id` sai do JWT — nunca
 * do body nem da URL. As regras vivem em `lib/pipelines/pipeline-editing.ts`
 * (puras, testadas); aqui só há transporte e a ORDEM das escritas, que é o que o
 * índice único de padrão cobra.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { audit } from "@/lib/audit";
import {
  podeExcluirDeVez,
  reordenarCamposDoFunil,
  validarArquivamento,
  type FunilEditavel,
} from "@/lib/pipelines/pipeline-editing";
import { chaveDeCampoDoFunilSchema } from "@/lib/schemas/settings";
import { conflitoDoBanco, corpo, lerDependencias, lerFunis } from "../_funis";
import { alterarFunil } from "@/lib/pipelines/operacoes-do-funil";
import { IDIOMA_PADRAO } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";

interface RouteCtx {
  params: Promise<{ id: string }>;
}

/**
 * `depois_de` é o vizinho DE CIMA (`null` = primeiro da lista), não um número de
 * posição: quem clica na seta sabe onde o funil vai parar, não qual fração de
 * `position` isso vira. Mandar o número da tela duplicaria a conta que
 * `posicaoEntre` já faz — e as duas divergiriam no primeiro ajuste.
 */
const bodySchema = z
  .object({
    name: z.string().min(1).max(80).optional(),
    description: z.string().max(280).nullable().optional(),
    is_default: z.boolean().optional(),
    /**
     * ⚠️ `false` É ACEITO AQUI, ao contrário de `is_default: false` — e a
     * assimetria é deliberada, não descuido. Toda organização PRECISA de um
     * funil padrão (sem ele, lead criado sem funil escolhido fica sem destino);
     * nenhuma precisa de um funil de clientes, e não ter é o estado de fábrica.
     * Recusar o desligamento prenderia o operador numa escolha que ele fez para
     * experimentar. Quem "consertar" esta assimetria quebra o desfazer.
     */
    is_client_pipeline: z.boolean().optional(),
    /**
     * TIRAR DO ARQUIVO (#979). `true` é aceito pelo schema e recusado pelo
     * handler, de propósito: quem manda `is_archived: true` quer arquivar, e
     * arquivar tem porta própria (`DELETE`) porque conta as dependências antes
     * — formulário apontando para o funil, automação ativa, ser o padrão ou o
     * último vivo. Deixar o PATCH arquivar daria a volta em todas elas. Recusar
     * no handler, e não com `z.literal(false)`, é o que permite responder
     * "use o DELETE" em vez de "não entendi o que mudar neste funil".
     */
    is_archived: z.boolean().optional(),
    depois_de: z.string().min(1).nullable().optional(),
    /**
     * A ORDEM DOS CAMPOS PERSONALIZADOS (#4043) — as CHAVES, na ordem nova.
     *
     * ⚠️ CHAVES, E NÃO OS CAMPOS. O corpo desta rota é `.strict()` e a porta de
     * escrita do `settings` é a `updatePipelineConfig`, que valida cada campo por
     * `pipelineConfigPatchSchema`. Aceitar `fields` inteiro aqui abriria uma
     * segunda porta — a que recria campo e apaga opção sem passar por aquela
     * régua. Com a lista de chaves só existe PERMUTAÇÃO: o handler reordena os
     * objetos que já estão gravados, na ordem pedida, e não toca em atributo.
     *
     * A chave usa a MESMA régua do `customFieldSchema` (letras, números e
     * underscore): não é texto livre, e é o formato que qualquer campo do card
     * já tem.
     */
    ordem_dos_campos: z.array(chaveDeCampoDoFunilSchema).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: "Nada para alterar." });

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "crm_pipelines",
    role: "manager",
    scope: "config:write",
    tokenRole: "admin",
  });
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "pipelines.id", requestId);
  if (teto) return teto;
  const t = (texto: string) => traduzir(texto, authz.idioma ?? IDIOMA_PADRAO);
  const orgId = authz.organizationId;

  const { id: pipelineId } = await ctx.params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return fail("invalid_request", t("Corpo não é JSON válido."), 400, { requestId });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return fail("unprocessable_entity", t("Não entendi o que mudar neste funil."), 422, {
      requestId,
      details: parsed.error.flatten(),
    });
  }
  // A regra (arquivado não se edita, nome, padrão, vizinho, a ORDEM das
  // escritas, auditoria) mora em `lib/pipelines/operacoes-do-funil.ts`: o Vix
  // (`funil_alterar`) altera pelo MESMO caminho.
  const { ordem_dos_campos: ordemDosCampos, ...pedido } = parsed.data;
  const supabase = authz.supabase;

  // ─── A ORDEM DOS CAMPOS PERSONALIZADOS (#4043) ────────────────────────────
  //
  // O card, o dossiê e o formulário de novo negócio desenham os campos na ordem
  // do array `settings.fields`. O que esta rota aceita é a PERMUTAÇÃO das
  // chaves, e só isso: o `settings` é lido AGORA (uma linha, pela id e pela
  // organização) e regravado com os MESMOS objetos, na ordem pedida. Nenhum
  // campo é criado, apagado ou normalizado.
  //
  // O resto do pedido (nome, padrão, vizinho…) passa por `alterarFunil`
  // (`lib/pipelines/operacoes-do-funil.ts`), o caminho que o Vix também usa. A
  // nova ordem é CONFERIDA antes dele (recusa aqui não deixa nada gravado pela
  // metade) e GRAVADA depois dele.
  let settingsReordenado: Record<string, unknown> | null = null;
  if (ordemDosCampos !== undefined) {
    let funis: FunilEditavel[];
    try {
      funis = await lerFunis(supabase, orgId);
    } catch (err) {
      return fail("internal_error", (err as Error).message, 500, { requestId });
    }
    const alvo = funis.find((f) => f.id === pipelineId);
    if (!alvo) return fail("not_found", t("Funil não encontrado."), 404, { requestId });
    // Arquivado não se edita (a mesma guarda de `alterarFunil`).
    if (alvo.is_archived) {
      return fail(
        "state_conflict",
        `O funil «${alvo.name}» está arquivado e não está mais na sua lista. Tire-o do arquivo antes de editar.`,
        409,
        { requestId },
      );
    }

    // ⚠️ A LEITURA É SEPARADA DE `lerFunis` DE PROPÓSITO: aquele select é a lista
    // de funis (id, nome, posição) e trazer `settings` de todos eles carregaria as
    // centenas de opções de cada funil da organização em toda edição de nome.
    const { data: configuracao, error: erroDaLeitura } = await supabase
      .from("crm_pipelines")
      .select("settings")
      .eq("id", pipelineId)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (erroDaLeitura) return fail("internal_error", erroDaLeitura.message, 500, { requestId });
    // Entre `lerFunis` e esta linha o funil pode ter sido excluído de vez.
    if (!configuracao) return fail("not_found", t("Funil não encontrado."), 404, { requestId });

    const settingsLidos =
      configuracao.settings && typeof configuracao.settings === "object" && !Array.isArray(configuracao.settings)
        ? (configuracao.settings as Record<string, unknown>)
        : null;

    const reordenado = reordenarCamposDoFunil(settingsLidos, ordemDosCampos);
    // 400, e não 422: o corpo está bem formado, o que não fecha é a ordem contra
    // o que o funil TEM — chave inventada, campo ausente ou chave repetida. A
    // recusa é a diferença entre "tente de novo com a lista certa" e uma lista
    // truncada gravada em silêncio, que apagaria campo do card.
    if (!reordenado.ok) return fail("invalid_request", reordenado.erro, 400, { requestId });

    // As outras chaves do `settings` (motivos de perda, reabertura, atalhos…)
    // viajam como estão: reordenar campo não é reescrever a configuração.
    settingsReordenado = { ...(settingsLidos ?? {}), fields: reordenado.fields };
  }

  let funisDepois: FunilEditavel[] | null = null;
  if (Object.keys(pedido).length > 0) {
    const r = await alterarFunil(
      supabase,
      {
        organizationId: orgId,
        actorUserId: authz.actor.type === "user" ? authz.actor.id : null,
        apiTokenId: authz.apiTokenId ?? null,
        requestId,
        t,
      },
      pipelineId,
      pedido,
    );
    if (!r.ok) return fail(r.code, r.message, r.status, { requestId });
    funisDepois = r.funis;
  }

  if (settingsReordenado !== null && ordemDosCampos !== undefined) {
    const { error } = await supabase
      .from("crm_pipelines")
      .update({ settings: settingsReordenado })
      .eq("id", pipelineId)
      .eq("organization_id", orgId);
    if (error) return fail("internal_error", error.message, 500, { requestId });

    // ⚠️ A AUDITORIA NÃO CARREGA O `settings` INTEIRO. Ele traz as OPÇÕES de todos
    // os campos, e a linha de auditoria existe para dizer O QUE mudou — a ordem
    // nova já está em `ordem_dos_campos`.
    void audit({
      action: "pipeline.updated",
      actorUserId: authz.actor.type === "user" ? authz.actor.id : null,
      actorApiTokenId: authz.apiTokenId ?? null,
      organizationId: orgId,
      resourceType: "crm_pipeline",
      resourceId: pipelineId,
      requestId,
      metadata: { pedido: { ordem_dos_campos: ordemDosCampos } },
    });
    funisDepois = null;
  }

  try {
    return ok(corpo(funisDepois ?? (await lerFunis(supabase, orgId))), { requestId });
  } catch (err) {
    return fail("internal_error", (err as Error).message, 500, { requestId });
  }
}

export async function DELETE(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "crm_pipelines",
    role: "manager",
    scope: "config:write",
    tokenRole: "admin",
  });
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "pipelines.id", requestId);
  if (teto) return teto;
  const t = (texto: string) => traduzir(texto, authz.idioma ?? IDIOMA_PADRAO);
  const orgId = authz.organizationId;

  const { id: pipelineId } = await ctx.params;
  const definitivo = req.nextUrl.searchParams.get("definitivo") === "1";

  const supabase = authz.supabase;

  let funis: FunilEditavel[];
  try {
    funis = await lerFunis(supabase, orgId);
  } catch (err) {
    return fail("internal_error", (err as Error).message, 500, { requestId });
  }
  const alvo = funis.find((f) => f.id === pipelineId);
  if (!alvo) return fail("not_found", t("Funil não encontrado."), 404, { requestId });

  let deps;
  try {
    deps = await lerDependencias(supabase, orgId, pipelineId);
  } catch (err) {
    return fail("internal_error", (err as Error).message, 500, { requestId });
  }

  const veredito = definitivo
    ? podeExcluirDeVez(funis, pipelineId, deps)
    : validarArquivamento(funis, pipelineId, deps);
  if (!veredito.ok) {
    // A CONTAGEM VAI EM `details`, não só dentro da frase: a tela mostra "este
    // funil tem N negócios" sem precisar extrair o número da mensagem com regex —
    // segunda régua que quebraria na primeira vez que alguém melhorasse o texto.
    //
    // `t()` + `replace("{nome}")` É O QUE DÁ IDIOMA À RECUSA NOVA DA #2559:
    // `validarArquivamento` devolve o `{nome}` por preencher justamente para a
    // frase casar a chave do dicionário. As outras recusas já vêm com o nome
    // colado, não são chave de nada e caem no fallback do `traduzir` — que
    // devolve o texto como está, sem mudar uma letra.
    return fail("unprocessable_entity", t(veredito.erro).replace("{nome}", alvo.name), 422, {
      requestId,
      details: {
        negocios: deps.negocios,
        fontes_de_webhook: deps.fontesDeWebhook,
        automacoes: deps.regrasAtivas,
      },
    });
  }

  const { error } = definitivo
    ? await supabase.from("crm_pipelines").delete().eq("id", pipelineId).eq("organization_id", orgId)
    : await supabase
        .from("crm_pipelines")
        .update({ is_archived: true })
        .eq("id", pipelineId)
        .eq("organization_id", orgId);

  if (error) {
    const conflito = conflitoDoBanco(error as { code?: string }, alvo.name, requestId);
    if (conflito) return conflito;
    return fail("internal_error", error.message, 500, { requestId });
  }

  void audit({
    action: definitivo ? "pipeline.deleted" : "pipeline.archived",
    actorUserId: authz.actor.type === "user" ? authz.actor.id : null,
    actorApiTokenId: authz.apiTokenId ?? null,
    organizationId: orgId,
    resourceType: "crm_pipeline",
    resourceId: pipelineId,
    requestId,
    metadata: { name: alvo.name, slug: alvo.slug, negocios: deps.negocios },
  });

  try {
    return ok(corpo(await lerFunis(supabase, orgId)), { requestId });
  } catch (err) {
    return fail("internal_error", (err as Error).message, 500, { requestId });
  }
}
