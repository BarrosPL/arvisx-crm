/**
 * MEXER NO VOCABULÁRIO DE ETIQUETAS (renomear, juntar, excluir, definir a cor)
 * — a escrita de `POST /api/v1/tags/vocabulario`, aqui para a rota e o Vix
 * (`etiqueta_criar`, `etiqueta_renomear`) gravarem do MESMO jeito.
 *
 * O cliente é o da SESSÃO: o portão de escrita é o da FUNÇÃO do banco
 * (`fn_role_at_least(p_org, 'manager')`), e 42501 vira "sem permissão". O
 * papel e a verificação em duas etapas são conferidos por quem chama.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { audit } from "@/lib/audit";
import { tagsPageResultSchema, type VocabularioDeTagsInput } from "@/lib/schemas/tags";

export type ResultadoDoVocabulario =
  | { ok: true; data: Record<string, unknown> }
  | {
      ok: false;
      code: "destino_inexistente" | "forbidden" | "validation_failed" | "internal_error";
      status: 403 | 422 | 500;
      message: string;
    };

export async function operarVocabularioDeTags(
  db: SupabaseClient,
  quem: { organizationId: string; userId: string; requestId: string },
  pedido: VocabularioDeTagsInput,
): Promise<ResultadoDoVocabulario> {
  const { acao, tag, destino, cor } = pedido;
  const falhaInterna = { ok: false as const, code: "internal_error" as const, status: 500 as const, message: "Não foi possível concluir a operação." };

  // #2855 — com a tela paginada, o destino da junção é digitado, não escolhido
  // numa lista. A função só recusa destino vazio: um nome que não existe faria
  // "juntar" virar um renomear sem aviso. A conferência é no vocabulário INTEIRO
  // (curado + em uso + regras), pela mesma leitura paginada da tela.
  // ponytail: lê só os 200 primeiros nomes que CONTÊM o destino; acima disso uma
  // etiqueta existente pode ser recusada (falha fechada, sem perda de dado).
  if (acao === "juntar" && destino) {
    const { data: achadas, error: erroDaBusca } = await db.rpc("fn_vocabulario_de_tags_pagina", {
      p_org: quem.organizationId,
      p_busca: destino.trim(),
      p_offset: 0,
      p_limit: 200,
    });
    const pagina = tagsPageResultSchema.safeParse(achadas);
    if (erroDaBusca || !pagina.success) return falhaInterna;
    const chave = destino.trim().toLowerCase();
    if (!pagina.data.items.some((linha) => linha.tag.trim().toLowerCase() === chave))
      return { ok: false, code: "destino_inexistente", status: 422, message: "A etiqueta de destino não existe nesta organização." };
  }

  // Uma chamada só. Renomear a etiqueta e trocar o nome nas regras `add_tag` e
  // `remove_tag` acontece na MESMA transação — é isto que impede o estado que a issue
  // descreve: contato renomeado com o agente ainda escrevendo o nome antigo.
  // `p_cor` vai sempre (nulo fora do `definir_cor`): a assinatura da função tem
  // o parâmetro com `default null`, e mandar o campo explícito evita depender de
  // como o PostgREST resolve chamadas com argumento faltando.
  const { data, error } = await db.rpc("fn_vocabulario_de_tags_operar", {
    p_org: quem.organizationId,
    p_acao: acao,
    p_tag: tag,
    p_destino: destino ?? null,
    p_cor: cor ?? null,
  });
  if (error) {
    if (error.code === "42501")
      return { ok: false, code: "forbidden", status: 403, message: "Esta sessão não pode mudar as etiquetas da organização." };
    if (error.code === "22023")
      return { ok: false, code: "validation_failed", status: 422, message: "Confira a etiqueta, o novo nome e a cor." };
    return falhaInterna;
  }

  const resultado = (data ?? {}) as Record<string, unknown>;
  void audit({
    action: "tag_vocabulary.changed",
    actorUserId: quem.userId,
    organizationId: quem.organizationId,
    resourceType: "organization",
    resourceId: quem.organizationId,
    requestId: quem.requestId,
    metadata: { acao, tag, destino: destino ?? null, cor: cor ?? null, ...resultado },
  });
  return { ok: true, data: resultado };
}
