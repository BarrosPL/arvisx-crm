/**
 * ALTERAR UMA RESPOSTA RÁPIDA — a escrita de `PATCH /api/v1/message-templates/[id]`,
 * aqui para a rota e o Vix (`resposta_rapida_editar`) gravarem do MESMO jeito.
 * O porquê das duas conferências de mídia e da ordem update → bucket está no
 * cabeçalho da rota.
 *
 * O cliente é o de quem chama: na sessão, a RLS `message_templates_write` barra
 * quem não é dono (agent) nem manager (compartilhado); no token (admin, sem RLS)
 * só a resposta COMPARTILHADA (`owner_user_id` nulo) é alcançável.
 */
import { isDeepStrictEqual } from "node:util";

import type { SupabaseClient } from "@supabase/supabase-js";

import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { snapshotDeMidiasSchema, type UpdateTemplateInput } from "@/lib/schemas/templates";
import { grupoDaOrganizacao } from "@/lib/templates/grupo-da-resposta";
import { apagarMidiasDoTemplate } from "@/lib/templates/midias-no-bucket";
import { conferirMidias, midiaPertenceAoTemplate, type MidiaDeTemplate } from "@/lib/templates/midias";

export const COLUNAS_DO_TEMPLATE =
  "id, organization_id, owner_user_id, title, body, shortcut, midias, mostrar_na_barra, grupo_id, created_by_user_id, created_at, updated_at, ordem";

export interface QuemAlteraOTemplate {
  organizationId: string;
  /** Autor só quando quem chama é uma pessoa; token não tem usuário, então NULL. */
  autor: string | null;
  apiTokenId?: string | null;
  viaToken: boolean;
  requestId: string;
  t?: (texto: string) => string;
}

export type ResultadoDoTemplate =
  | { ok: true; data: Record<string, unknown> & { id: string } }
  | {
      ok: false;
      code: "validation_failed" | "not_found" | "conflict" | "internal_error";
      status: 404 | 409 | 422 | 500;
      message: string;
      details?: Record<string, unknown>;
    };

export async function alterarTemplate(
  supabase: SupabaseClient,
  quem: QuemAlteraOTemplate,
  id: string,
  entrada: UpdateTemplateInput,
): Promise<ResultadoDoTemplate> {
  const t = quem.t ?? ((texto: string) => texto);
  const { organizationId: orgId, requestId } = quem;
  const falhaInterna = { ok: false as const, code: "internal_error" as const, status: 500 as const, message: "Erro ao atualizar template." };

  // O GRUPO (#3245): `undefined` não mexe no vínculo; `null` DESVINCULA (volta
  // à lista plana); um id só vale se for de grupo da organização ativa.
  if (entrada.grupo_id !== undefined) {
    try {
      if (!(await grupoDaOrganizacao(supabase, orgId, entrada.grupo_id))) {
        return {
          ok: false,
          code: "validation_failed",
          status: 422,
          message: t("Dados inválidos."),
          details: { grupo_id: [t("Grupo que não pertence a esta organização.")] },
        };
      }
    } catch {
      return falhaInterna;
    }
  }

  // A lista ATUAL vem antes do update: é dela que sai o diff. Sem esta leitura
  // um PATCH que só remove apagaria o arquivo errado — ou nenhum.
  let leitura = supabase.from("message_templates").select("midias").eq("id", id).eq("organization_id", orgId);
  // No token só o compartilhado (`owner_user_id` nulo) é alcançável.
  if (quem.viaToken) leitura = leitura.is("owner_user_id", null);
  const { data: linha, error: erroLeitura } = await leitura.maybeSingle();
  if (erroLeitura) {
    logger.error("[message-templates] falha ao ler midias", { detalhe: erroLeitura.message, requestId });
    return falhaInterna;
  }
  if (!linha) return { ok: false, code: "not_found", status: 404, message: t("Template não encontrado.") };

  const atuais = (linha as { midias: MidiaDeTemplate[] }).midias;
  const { midias_esperadas: esperadas, ...campos } = entrada;
  if (!snapshotDeMidiasSchema.safeParse(atuais).success || (esperadas !== undefined && !isDeepStrictEqual(atuais, esperadas))) {
    return { ok: false, code: "conflict", status: 409, message: t("As mídias mudaram. Recarregue a página.") };
  }
  const novas = campos.midias;
  let removidas: string[] = [];
  let mantidas: MidiaDeTemplate[] | undefined;
  if (novas !== undefined) {
    if (novas.some((m) => !midiaPertenceAoTemplate(m.storage_path, orgId, id))) {
      return {
        ok: false,
        code: "validation_failed",
        status: 422,
        message: t("Dados inválidos."),
        details: { midias: ["Imagem que não pertence a este template."] },
      };
    }
    const conferida = conferirMidias(atuais, novas);
    if (!conferida.ok) {
      // A tela está atrás da linha (outra aba mexeu) ou o corpo foi forjado.
      return { ok: false, code: "conflict", status: 409, message: t("As imagens mudaram. Recarregue a página.") };
    }
    removidas = conferida.removidas;
    mantidas = conferida.mantidas;
  }

  let atualizar = supabase
    .from("message_templates")
    // `midias` sai da LINHA conferida, nunca do corpo: o mime e o tamanho de
    // cada imagem são do upload que conferiu os bytes.
    .update(
      {
        ...campos,
        ...(mantidas ? { midias: mantidas } : {}),
        updated_at: new Date().toISOString(),
      },
      { count: "exact" },
    )
    .eq("id", id)
    .eq("organization_id", orgId)
    // Todos os escritores da lista usam a mesma precondição, inclusive o PATCH
    // legado sem snapshot esperado. O valor bruto é JSONB, não objeto implícito.
    .eq("midias", JSON.stringify(atuais));
  if (quem.viaToken) atualizar = atualizar.is("owner_user_id", null);
  const { data, error, count } = await Promise.resolve(atualizar.select(COLUNAS_DO_TEMPLATE).maybeSingle()).catch(() => ({
    data: null,
    error: { message: "write_failed" },
    count: null,
  }));
  if (error || (!data && count !== 0)) {
    return {
      ok: false,
      code: "internal_error",
      status: 500,
      message: t("Não foi possível confirmar a gravação. Recarregue a página antes de tentar de novo."),
    };
  }
  if (!data) return { ok: false, code: "conflict", status: 409, message: t("As mídias mudaram. Recarregue a página.") };
  const gravada = data as Record<string, unknown> & { id: string };

  // Só depois da linha gravada, e nunca derruba o PATCH: o pedido do operador
  // (remover a imagem) já foi atendido, o log é o que falta para a limpeza.
  const apagaveis = removidas.filter((caminho) => midiaPertenceAoTemplate(caminho, orgId, id));
  if (apagaveis.length) await apagarMidiasDoTemplate(apagaveis, requestId);

  void audit({
    action: "template.updated",
    actorUserId: quem.autor,
    actorApiTokenId: quem.apiTokenId ?? null,
    organizationId: orgId,
    resourceType: "message_template",
    resourceId: gravada.id,
    requestId,
    metadata: { fields: Object.keys(campos), removidas: removidas.length },
  });
  return { ok: true, data: gravada };
}
