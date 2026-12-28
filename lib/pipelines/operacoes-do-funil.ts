/**
 * CRIAR E ALTERAR UM FUNIL — a escrita de `POST /api/v1/pipelines` e de
 * `PATCH /api/v1/pipelines/[id]`, aqui para as rotas e o Vix (`funil_criar`,
 * `funil_alterar`) gravarem do MESMO jeito. As rotas ficam com o transporte
 * (autenticação, papel, corpo); as regras puras continuam em
 * `./pipeline-editing.ts`, e a leitura compartilhada em
 * `app/api/v1/pipelines/_funis.ts`.
 *
 * O cliente é o de quem chama (sessão ou token, com o filtro de organização
 * escrito à mão em cada consulta). A organização e o autor vêm de fonte
 * confiável, nunca do corpo.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { lerFunis } from "@/app/api/v1/pipelines/_funis";
import { audit } from "@/lib/audit";
import {
  ETAPAS_INICIAIS,
  nomeOcupadoPorAtivo,
  posicaoEntre,
  slugDeFunil,
  updatesDeMarcaExclusiva,
  updatesDePadrao,
  validarNomeDeFunil,
  type FunilEditavel,
} from "@/lib/pipelines/pipeline-editing";

export interface QuemMexeNoFunil {
  organizationId: string;
  actorUserId: string | null;
  apiTokenId?: string | null;
  requestId: string;
  t?: (texto: string) => string;
}

export type RecusaDoFunil = {
  ok: false;
  code: "unprocessable_entity" | "not_found" | "state_conflict" | "internal_error";
  status: 404 | 409 | 422 | 500;
  message: string;
  details?: unknown;
};

/**
 * Recusa do banco traduzida — ou `null` se o erro não é de conflito. A mesma
 * frase de `conflitoDoBanco` (`_funis.ts`), em forma de resultado.
 */
function conflito(erro: { code?: string } | null | undefined, nomeDoFunil: string): RecusaDoFunil | null {
  if (erro?.code !== "23505") return null;
  return {
    ok: false,
    code: "state_conflict",
    status: 409,
    message:
      `«${nomeDoFunil}» mudou enquanto você editava — outro funil já ocupa esse nome ou o lugar de padrão. ` +
      `Recarregue a página e tente de novo.`,
  };
}

/** As etapas com que o funil nasce, já com a régua de posição do board. */
function etapasIniciais(orgId: string, pipelineId: string) {
  return ETAPAS_INICIAIS.map((etapa, i) => ({
    organization_id: orgId,
    pipeline_id: pipelineId,
    name: etapa.name,
    slug: etapa.slug,
    position: (i + 1) * 1000,
    is_won: etapa.is_won,
    is_lost: etapa.is_lost,
  }));
}

export async function criarFunil(
  supabase: SupabaseClient,
  quem: QuemMexeNoFunil,
  entrada: { name: string; description?: string | null },
): Promise<{ ok: true; pipelineId: string; funis: FunilEditavel[] } | RecusaDoFunil> {
  const orgId = quem.organizationId;
  const name = entrada.name.trim();
  const description = entrada.description?.trim() || null;

  let funis: FunilEditavel[];
  try {
    funis = await lerFunis(supabase, orgId);
  } catch (err) {
    return { ok: false, code: "internal_error", status: 500, message: (err as Error).message };
  }

  // ⚠️ VALIDAR ANTES DE TOCAR O BANCO. O índice único é a rede de segurança, não
  // a primeira linha: um 23505 cru não diz QUAL funil já tem esse nome.
  const veredito = validarNomeDeFunil(name, funis, null);
  if (!veredito.ok) return { ok: false, code: "unprocessable_entity", status: 422, message: veredito.erro };

  const row = {
    organization_id: orgId,
    name,
    description,
    // Arquivados entram na conta do slug: `uniq_crm_pipelines_org_slug` não é parcial.
    slug: slugDeFunil(name, funis.map((f) => f.slug)),
    // No fim da lista: funil novo aparecendo no meio seria a tela decidindo por
    // quem criou. `lerFunis` vem ordenado.
    position: posicaoEntre(funis[funis.length - 1]?.position ?? null, null),
    // ⚠️ O PRIMEIRO FUNIL DA ORGANIZAÇÃO NASCE PADRÃO. Numa instalação onde o
    // gatilho de seed não rodou, a org fica sem padrão nenhum — e todo lead
    // criado sem funil escolhido não teria para onde ir. `uniq_..._org_default`
    // é parcial, então só os ativos disputam esse lugar.
    is_default: funis.filter((f) => !f.is_archived).length === 0,
  };

  const { data: criado, error } = await supabase.from("crm_pipelines").insert(row).select("id").single();
  if (error) {
    return conflito(error as { code?: string }, name) ?? { ok: false, code: "internal_error", status: 500, message: error.message };
  }
  const pipelineId = (criado as { id: string }).id;

  const { error: etapasErr } = await supabase.from("crm_stages").insert(etapasIniciais(orgId, pipelineId));

  // ⚠️ COMPENSAÇÃO, PORQUE SÃO DUAS ESCRITAS SEM TRANSAÇÃO. Um funil sem etapa é
  // quadro morto: o board abre sem coluna nenhuma, não recebe negócio, e quem
  // criou não tem como saber que aquilo nasceu quebrado. O funil recém-criado
  // ainda não tem negócio, então `crm_leads_pipeline_id_fkey ON DELETE RESTRICT`
  // não atrapalha o desfazimento. A alternativa correta-por-construção seria uma
  // função SQL transacional — que custaria migration + apêndice no baseline para
  // um caso que estas três linhas cobrem.
  if (etapasErr) {
    await supabase.from("crm_pipelines").delete().eq("id", pipelineId).eq("organization_id", orgId);
    return {
      ok: false,
      code: "internal_error",
      status: 500,
      message: `Não consegui criar as etapas de «${name}». Nada foi salvo — tente de novo.`,
      details: { erro: etapasErr.message },
    };
  }

  void audit({
    action: "pipeline.created",
    actorUserId: quem.actorUserId,
    actorApiTokenId: quem.apiTokenId ?? null,
    organizationId: orgId,
    resourceType: "crm_pipeline",
    resourceId: pipelineId,
    requestId: quem.requestId,
    metadata: { name, slug: row.slug, is_default: row.is_default },
  });

  // Relê em vez de espelhar o que foi pedido: a tela mostra o que o banco tem.
  try {
    return { ok: true, pipelineId, funis: await lerFunis(supabase, orgId) };
  } catch (err) {
    return { ok: false, code: "internal_error", status: 500, message: (err as Error).message };
  }
}

/** O pedido do PATCH, já validado pelo schema da rota. */
export interface PedidoDoFunil {
  name?: string;
  description?: string | null;
  is_default?: boolean;
  is_client_pipeline?: boolean;
  is_archived?: boolean;
  /**
   * `depois_de` é o vizinho DE CIMA (`null` = primeiro da lista), não um número de
   * posição: quem clica na seta sabe onde o funil vai parar, não qual fração de
   * `position` isso vira.
   */
  depois_de?: string | null;
}

type PatchDoFunil = {
  name?: string;
  description?: string | null;
  position?: number;
  is_default?: boolean;
  is_client_pipeline?: boolean;
  is_archived?: boolean;
  /**
   * O jsonb do funil, com `fields` na ordem nova (#4043). Só chega aqui pelo
   * caminho de `ordem_dos_campos` da rota, sempre com as outras chaves preservadas.
   */
  settings?: Record<string, unknown>;
};

/**
 * A ORDEM DOS CAMPOS PERSONALIZADOS (#4043), já conferida pela rota: o
 * `settings` regravado com os mesmos objetos na ordem pedida e a ordem em si,
 * que é o que a auditoria registra. Viaja no MESMO update do alvo — reordenar
 * junto com renomear é uma escrita só, como no upstream.
 */
export interface CamposReordenados {
  settings: Record<string, unknown>;
  ordem: string[];
}

export async function alterarFunil(
  supabase: SupabaseClient,
  quem: QuemMexeNoFunil,
  pipelineId: string,
  pedido: PedidoDoFunil,
  camposReordenados?: CamposReordenados,
): Promise<{ ok: true; funis: FunilEditavel[] } | RecusaDoFunil> {
  const orgId = quem.organizationId;
  const t = quem.t ?? ((texto: string) => texto);

  let funis: FunilEditavel[];
  try {
    funis = await lerFunis(supabase, orgId);
  } catch (err) {
    return { ok: false, code: "internal_error", status: 500, message: (err as Error).message };
  }

  // Funil de outra org morre AQUI, antes de qualquer escrita: `lerFunis` filtra
  // por `organization_id`, então ele simplesmente não está nesta lista — e a
  // resposta é a mesma de um funil inexistente (dizer "existe, mas não é seu" já
  // vaza a existência).
  const alvo = funis.find((f) => f.id === pipelineId);
  if (!alvo) return { ok: false, code: "not_found", status: 404, message: t("Funil não encontrado.") };

  // ⚠️ ARQUIVAR É DO `DELETE`, NÃO DAQUI — ele conta as dependências antes
  // (`validarArquivamento`), e este handler não conta nenhuma.
  if (pedido.is_archived === true) {
    return {
      ok: false,
      code: "unprocessable_entity",
      status: 422,
      message:
        `Para arquivar «${alvo.name}», use a opção Arquivar da lista de funis — ela confere antes se algum ` +
        `formulário ou automação ainda manda negócio para ele. Por aqui só dá para tirar do arquivo.`,
    };
  }

  // ⚠️ ARQUIVADO NÃO SE EDITA — e a guarda fica, mas o MOTIVO escrito aqui era
  // falso. Dizia que `uniq_crm_pipelines_org_default` é parcial em
  // `is_archived`, e que por isso marcar um arquivado como padrão "passa pelo
  // índice". Medido em `supabase/baseline.sql`: ele é `where (is_default = true)`
  // e mais nada, então essa marcação bate em 23505, não passa.
  //
  // O que a guarda evita de verdade é pior de explicar ao usuário: editar nome,
  // posição ou marca de um funil que sumiu da lista dele. Alcançável sem má-fé —
  // uma aba aberta antes de o funil ser arquivado — e o erro do banco, quando
  // vem, fala de índice, não do que a pessoa fez.
  //
  // ⚠️ A ÚNICA EXCEÇÃO É TIRÁ-LO DO ARQUIVO, E SÓ SE FOR ISSO SOZINHO (#979).
  // Pedido MISTO (desarquivar + renomear, por exemplo) continua 409: quem o
  // montou está com uma tela antiga na frente, e as validações de nome e de
  // posição são medidas contra a lista de ATIVOS — lista de onde o alvo ainda
  // não saiu no instante em que elas rodariam. Aceitar metade do pedido seria
  // pior: o funil voltaria com o nome velho e ninguém saberia por quê.
  const soTiraDoArquivo = pedido.is_archived === false && Object.keys(pedido).length === 1;
  if (alvo.is_archived && !soTiraDoArquivo) {
    return {
      ok: false,
      code: "state_conflict",
      status: 409,
      message: `O funil «${alvo.name}» está arquivado e não está mais na sua lista. Tire-o do arquivo antes de editar.`,
    };
  }

  if (pedido.name !== undefined) {
    const veredito = validarNomeDeFunil(pedido.name, funis, pipelineId);
    if (!veredito.ok) return { ok: false, code: "unprocessable_entity", status: 422, message: veredito.erro };
  }

  // ⚠️ O PADRÃO SE MUDA, NÃO SE APAGA — mesma regra da marcação de ganho nas
  // etapas. Sem funil padrão, todo lead criado sem funil escolhido fica sem
  // destino; e o índice único não impede a organização de ficar com ZERO.
  if (pedido.is_default === false) {
    return {
      ok: false,
      code: "unprocessable_entity",
      status: 422,
      message:
        `«${alvo.name}» é o funil padrão e a organização precisa de um. Marque OUTRO funil como padrão — ` +
        `o padrão se muda, não se apaga.`,
    };
  }

  const patchDoAlvo: PatchDoFunil = {};
  if (camposReordenados !== undefined) patchDoAlvo.settings = camposReordenados.settings;
  if (pedido.name !== undefined) patchDoAlvo.name = pedido.name.trim();
  if (pedido.description !== undefined) {
    patchDoAlvo.description = pedido.description?.trim() || null;
  }

  // Tirar do arquivo é update SIMPLES: nenhum índice a disputar (nem o de slug
  // nem o de padrão são parciais em `is_archived`, então o funil já ocupava o
  // lugar dele enquanto estava arquivado). Só entra no patch se ele ESTIVER
  // arquivado — pedir de novo em quem já está fora é pedido já atendido, e uma
  // escrita vazia viraria linha de auditoria sem fato nenhum por trás.
  const tiraDoArquivo = pedido.is_archived === false && alvo.is_archived;
  if (tiraDoArquivo) {
    patchDoAlvo.is_archived = false;

    // #2559 — TIRAR DO ARQUIVO TAMBÉM CONFERE O NOME. O pedido misto
    // (desarquivar + renomear) é recusado lá em cima de propósito, então este é
    // o ÚNICO ponto onde a volta do funil poderia colidir: se alguém criou outro
    // funil ATIVO com o mesmo nome enquanto ele estava arquivado, o update
    // simples devolveria dois funis iguais na lista, sem aviso e sem como
    // renomear no mesmo passo. Recusa com 409 e o conselho — mesma família do
    // 409 do pedido misto; a renomeação automática sairia de baixo de quem.
    const ocupado = nomeOcupadoPorAtivo(funis, pipelineId);
    if (ocupado) {
      return {
        ok: false,
        code: "state_conflict",
        status: 409,
        message: t(
          "Já existe um funil ativo chamado «{nome}». Renomeie um dos dois antes de tirar este funil do arquivo.",
        ).replace("{nome}", ocupado),
      };
    }
  }

  if (pedido.depois_de !== undefined) {
    // Só os ativos compõem a régua: arquivado não ocupa lugar na lista.
    const ativos = funis.filter((f) => !f.is_archived && f.id !== pipelineId);
    const i = pedido.depois_de === null ? -1 : ativos.findIndex((f) => f.id === pedido.depois_de);
    if (pedido.depois_de !== null && i < 0) {
      return {
        ok: false,
        code: "unprocessable_entity",
        status: 422,
        message: t("O funil que você escolheu como vizinho não está mais na lista. Recarregue a página."),
      };
    }
    const posicao = posicaoEntre(ativos[i]?.position ?? null, ativos[i + 1]?.position ?? null);
    // `posicaoEntre` devolve NaN com vizinhos de MESMA posição (lista que precisa
    // de rebalanceamento). NaN vira `null` no JSON e a coluna é NOT NULL: seria um
    // 23502 cru. Recusar aqui é a diferença entre "tente de novo" e "null value in
    // column position violates not-null constraint".
    if (!Number.isFinite(posicao)) {
      return {
        ok: false,
        code: "state_conflict",
        status: 409,
        message: t("Os funis desta lista estão empatados na ordenação. Recarregue a página e mova o funil para outro lugar."),
      };
    }
    patchDoAlvo.position = posicao;
  }

  // Eleger padrão pode exigir DOIS updates (liberar o antigo, ocupar o lugar);
  // nome, descrição e posição viajam junto com o update do alvo, nunca num terceiro.
  // O tipo é o mais LARGO dos dois de propósito: `UpdateDePadrao` (só `is_default`)
  // cabe aqui dentro, e declarar assim evita o cast que esconderia um erro real
  // se o formato do patch de padrão mudasse.
  const updates: Array<{ pipelineId: string; patch: PatchDoFunil }> =
    pedido.is_default === true
      ? updatesDePadrao(funis, pipelineId)
      : pedido.is_client_pipeline === true
        ? updatesDeMarcaExclusiva(funis, pipelineId, "is_client_pipeline")
        : [];

  // Desligar é update SIMPLES: não há anterior a liberar, e nenhum índice a
  // disputar. Entra pelo patch do alvo como nome e descrição entram.
  if (pedido.is_client_pipeline === false) patchDoAlvo.is_client_pipeline = false;
  if (Object.keys(patchDoAlvo).length > 0) {
    const i = updates.findIndex((u) => u.pipelineId === pipelineId);
    if (i >= 0) updates[i] = { pipelineId, patch: { ...updates[i]!.patch, ...patchDoAlvo } };
    else updates.push({ pipelineId, patch: patchDoAlvo });
  }

  // ⚠️ EM SEQUÊNCIA, NA ORDEM QUE `updatesDePadrao` DEVOLVE.
  // `uniq_crm_pipelines_org_default` é imediato (não deferível): marcar o novo
  // antes de liberar o antigo é 23505 na cara do usuário. Disparar em paralelo
  // desfaz exatamente essa proteção.
  for (const u of updates) {
    const { error } = await supabase
      .from("crm_pipelines")
      .update(u.patch)
      .eq("id", u.pipelineId)
      .eq("organization_id", orgId);
    if (!error) continue;

    const nome = funis.find((f) => f.id === u.pipelineId)?.name ?? alvo.name;
    return conflito(error as { code?: string }, nome) ?? { ok: false, code: "internal_error", status: 500, message: error.message };
  }

  // ⚠️ A AUDITORIA NÃO CARREGA O `settings` INTEIRO. Ele traz as OPÇÕES de todos
  // os campos (756 num dos campos do relato), e a linha de auditoria existe para
  // dizer O QUE mudou — a ordem nova já está em `pedido.ordem_dos_campos`.
  const updatesAuditados = updates.map((u) => {
    if (u.patch.settings === undefined) return u;
    const patchSemSettings = { ...u.patch };
    delete patchSemSettings.settings;
    return { ...u, patch: patchSemSettings };
  });
  const pedidoAuditado =
    camposReordenados !== undefined ? { ...pedido, ordem_dos_campos: camposReordenados.ordem } : pedido;

  if (updates.length > 0) {
    void audit({
      // Tirar do arquivo tem código PRÓPRIO, espelhando o `pipeline.archived`
      // que o DELETE emite: quem audita quer saber quem trouxe o funil de volta,
      // e `pipeline.updated` esconderia isso entre os renames.
      action: tiraDoArquivo ? "pipeline.unarchived" : "pipeline.updated",
      actorUserId: quem.actorUserId,
      actorApiTokenId: quem.apiTokenId ?? null,
      organizationId: orgId,
      resourceType: "crm_pipeline",
      resourceId: pipelineId,
      requestId: quem.requestId,
      metadata: { pedido: pedidoAuditado, updates: updatesAuditados },
    });
  }

  try {
    return { ok: true, funis: await lerFunis(supabase, orgId) };
  } catch (err) {
    return { ok: false, code: "internal_error", status: 500, message: (err as Error).message };
  }
}
