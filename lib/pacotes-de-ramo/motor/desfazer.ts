/**
 * DESFAZER — um item (admin) ou o modelo inteiro (só o dono da conta, D8).
 *
 * Plano §3.6. Desfazer tira o que o modelo criou e NUNCA apaga dado da empresa:
 *   * item reaproveitado ("Já era sua") nunca sai;
 *   * com uso (negócios no funil, horários marcados no tipo, tag em negócios),
 *     arquiva ou mantém em vez de remover;
 *   * item editado à mão depois da instalação (hash atual ≠ instalado) só sai
 *     com a confirmação explícita ("Você mudou isto").
 *
 * ⚠️ Pool de serviço: toda consulta filtra `organization_id`.
 */
import type pg from "pg";

import type { PacoteDeRamo } from "../esquema";
import { PALAVRA_PARA_DESFAZER_TUDO } from "../palavra";
import type { SituacaoDoItem } from "../vocabulario";
import { nomeDaTag } from "./foto";
import { hashDe, itensDoPacote } from "./itens";
import { SITUACOES_DO_MODELO, lerInstalacaoViva, lerItens, type Db, type LinhaDoItem } from "./registro";

export { PALAVRA_PARA_DESFAZER_TUDO };

export type EfeitoDoDesfazer = "removido" | "arquivado" | "mantido";

export interface ItemDesfeito {
  id: string;
  peca: string;
  chave: string;
  efeito: EfeitoDoDesfazer;
  motivo?: string;
}

async function comSavepoint<T>(db: Db, fn: () => Promise<T>): Promise<{ ok: true; valor: T } | { ok: false; codigo: string }> {
  await db.query("savepoint desfazer_item");
  try {
    const valor = await fn();
    await db.query("release savepoint desfazer_item");
    return { ok: true, valor };
  } catch (err) {
    await db.query("rollback to savepoint desfazer_item");
    return { ok: false, codigo: String((err as { code?: string }).code ?? "erro") };
  }
}

/**
 * O hash do que está no banco hoje, na MESMA projeção que a instalação gravou.
 * `null` = não dá para comparar (o alvo sumiu ou a peça não tem conteúdo no banco).
 */
export async function hashAtual(db: Db, orgId: string, item: LinhaDoItem, pacote: PacoteDeRamo): Promise<string | null> {
  const id = item.alvo_id;
  if (!item.alvo_tabela || !id) return null;
  const um = async <T extends pg.QueryResultRow>(sql: string, p: unknown[]) => (await db.query<T>(sql, p)).rows[0] ?? null;
  switch (item.alvo_tabela) {
    case "crm_pipelines": {
      const r = await um<{ name: string }>(`select name from public.crm_pipelines where organization_id = $1 and id = $2`, [orgId, id]);
      return r ? hashDe({ name: r.name }) : null;
    }
    case "crm_stages": {
      const r = await um<{ name: string; is_won: boolean; is_lost: boolean }>(
        `select name, is_won, is_lost from public.crm_stages where organization_id = $1 and id = $2`,
        [orgId, id],
      );
      return r ? hashDe({ name: r.name, is_won: r.is_won, is_lost: r.is_lost }) : null;
    }
    case "crm_pipelines.settings.fields": {
      const [pid, key] = id.split("#");
      const r = await um<{ fields: unknown }>(
        `select settings->'fields' as fields from public.crm_pipelines where organization_id = $1 and id = $2`,
        [orgId, pid],
      );
      const campo = (Array.isArray(r?.fields) ? (r!.fields as Array<Record<string, unknown>>) : []).find((c) => c.key === key);
      if (!campo) return null;
      const doPacote = pacote.campos.find((c) => item.chave.endsWith(`:${c.chave}`));
      const opcoes = Array.isArray(campo.options) ? (campo.options as Array<{ label?: string; value?: string }>).map((o) => o.label ?? o.value ?? "") : [];
      return hashDe({ label: campo.label, type: campo.type, ...(doPacote?.opcoes ? { options: opcoes } : {}) });
    }
    case "organizations.settings.tags":
      return hashDe({ tag: id });
    case "message_templates": {
      const r = await um<{ shortcut: string | null; body: string }>(
        `select shortcut, body from public.message_templates where organization_id = $1 and id = $2`,
        [orgId, id],
      );
      return r ? hashDe({ shortcut: r.shortcut, body: r.body }) : null;
    }
    case "calendar_event_types": {
      const r = await um<{ name: string; duration_minutes: number; location_kind: string }>(
        `select name, duration_minutes, location_kind from public.calendar_event_types where organization_id = $1 and id = $2`,
        [orgId, id],
      );
      return r ? hashDe(r) : null;
    }
    case "proposal_templates": {
      const r = await um<{ nome: string | null; sections: unknown }>(
        `select nome, sections from public.proposal_templates where organization_id = $1 and id = $2`,
        [orgId, id],
      );
      if (!r) return null;
      const secoes = Array.isArray(r.sections) ? (r.sections as Array<{ title?: string }>).map((s) => s.title ?? "") : [];
      return hashDe({ nome: r.nome, secoes });
    }
    case "followup_flow_pointers": {
      const r = await um<{ name: string }>(`select name from public.followup_flow_pointers where organization_id = $1 and id = $2`, [orgId, id]);
      return r ? hashDe({ name: r.name }) : null;
    }
    case "equipe_pronta_perfis":
      return null;
  }
}

/** Foi editado à mão depois de instalado? */
export async function foiEditado(db: Db, orgId: string, item: LinhaDoItem, pacote: PacoteDeRamo): Promise<boolean> {
  if (!item.hash_instalado) return false;
  const atual = await hashAtual(db, orgId, item, pacote);
  return atual !== null && atual !== item.hash_instalado;
}

/** Tira um item do banco. Não toca o registro (quem chama grava a situação). */
async function tirar(db: Db, orgId: string, item: LinhaDoItem): Promise<{ efeito: EfeitoDoDesfazer; motivo?: string }> {
  const id = item.alvo_id;
  if (!item.alvo_tabela || !id) return { efeito: "removido" };
  const q = (sql: string, p: unknown[]) => db.query(sql, p);
  const apagarOuArquivar = async (apagar: string, arquivar: string): Promise<{ efeito: EfeitoDoDesfazer }> => {
    const r = await comSavepoint(db, () => q(apagar, [orgId, id]));
    if (r.ok) return { efeito: "removido" };
    await q(arquivar, [orgId, id]);
    return { efeito: "arquivado" };
  };
  switch (item.alvo_tabela) {
    case "crm_pipelines": {
      const usos = await db.query<{ n: number }>(
        `select count(*)::int as n from public.crm_leads where organization_id = $1 and pipeline_id = $2`,
        [orgId, id],
      );
      const padrao = await db.query<{ is_default: boolean }>(
        `select is_default from public.crm_pipelines where organization_id = $1 and id = $2`,
        [orgId, id],
      );
      if (padrao.rows[0]?.is_default) return { efeito: "mantido", motivo: "funil_padrao" };
      if ((usos.rows[0]?.n ?? 0) > 0) {
        await q(`update public.crm_pipelines set is_archived = true where organization_id = $1 and id = $2`, [orgId, id]);
        return { efeito: "arquivado", motivo: "com_negocios" };
      }
      return apagarOuArquivar(
        `delete from public.crm_pipelines where organization_id = $1 and id = $2`,
        `update public.crm_pipelines set is_archived = true where organization_id = $1 and id = $2`,
      );
    }
    case "crm_stages": {
      const usos = await db.query<{ n: number }>(
        `select count(*)::int as n from public.crm_leads where organization_id = $1 and stage_id = $2`,
        [orgId, id],
      );
      if ((usos.rows[0]?.n ?? 0) > 0) {
        await q(`update public.crm_stages set is_archived = true where organization_id = $1 and id = $2`, [orgId, id]);
        return { efeito: "arquivado", motivo: "com_negocios" };
      }
      return apagarOuArquivar(
        `delete from public.crm_stages where organization_id = $1 and id = $2`,
        `update public.crm_stages set is_archived = true where organization_id = $1 and id = $2`,
      );
    }
    case "crm_pipelines.settings.fields": {
      // Sem marca de arquivado na definição: sai do formulário, e os valores
      // já gravados em `custom_fields` dos negócios ficam onde estão.
      const [pid, key] = id.split("#");
      const r = await db.query<{ fields: unknown }>(
        `select settings->'fields' as fields from public.crm_pipelines where organization_id = $1 and id = $2 for update`,
        [orgId, pid],
      );
      const campos = Array.isArray(r.rows[0]?.fields) ? (r.rows[0]!.fields as Array<Record<string, unknown>>) : [];
      const resto = campos.filter((c) => c.key !== key);
      if (resto.length !== campos.length) {
        await q(
          `update public.crm_pipelines set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{fields}', $3::jsonb, true)
            where organization_id = $1 and id = $2`,
          [orgId, pid, JSON.stringify(resto)],
        );
      }
      return { efeito: "removido" };
    }
    case "organizations.settings.tags": {
      const usos = await db.query<{ n: number }>(
        `select count(*)::int as n from public.crm_leads where organization_id = $1 and tags @> array[$2]::text[]`,
        [orgId, id],
      );
      if ((usos.rows[0]?.n ?? 0) > 0) return { efeito: "mantido", motivo: "tag_em_uso" };
      const r = await db.query<{ tags: unknown }>(`select settings->'tags' as tags from public.organizations where id = $1 for update`, [orgId]);
      const vocab = Array.isArray(r.rows[0]?.tags) ? (r.rows[0]!.tags as unknown[]) : [];
      const resto = vocab.filter((t) => nomeDaTag(t) !== id);
      if (resto.length !== vocab.length) {
        await q(`update public.organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{tags}', $2::jsonb, true) where id = $1`, [
          orgId,
          JSON.stringify(resto),
        ]);
      }
      return { efeito: "removido" };
    }
    case "message_templates":
      await q(`delete from public.message_templates where organization_id = $1 and id = $2`, [orgId, id]);
      return { efeito: "removido" };
    case "calendar_event_types": {
      const usos = await db.query<{ n: number }>(
        `select count(*)::int as n from public.calendar_appointments where organization_id = $1 and event_type_id = $2`,
        [orgId, id],
      );
      if ((usos.rows[0]?.n ?? 0) > 0) {
        await q(`update public.calendar_event_types set is_active = false where organization_id = $1 and id = $2`, [orgId, id]);
        return { efeito: "arquivado", motivo: "com_agendamentos" };
      }
      return apagarOuArquivar(
        `delete from public.calendar_event_types where organization_id = $1 and id = $2`,
        `update public.calendar_event_types set is_active = false where organization_id = $1 and id = $2`,
      );
    }
    case "proposal_templates":
      return apagarOuArquivar(
        `delete from public.proposal_templates where organization_id = $1 and id = $2`,
        `update public.proposal_templates set is_active = false where organization_id = $1 and id = $2`,
      );
    case "followup_flow_pointers": {
      const r = await db.query<{ status: string }>(
        `select status from public.followup_flow_pointers where organization_id = $1 and id = $2`,
        [orgId, id],
      );
      if (r.rows[0] && r.rows[0].status !== "draft") {
        // A empresa ligou: desliga e guarda (com o histórico de execuções).
        await q(`update public.followup_flow_pointers set status = 'disabled' where organization_id = $1 and id = $2`, [orgId, id]);
        return { efeito: "arquivado", motivo: "estava_ligado" };
      }
      return apagarOuArquivar(
        `delete from public.followup_flow_pointers where organization_id = $1 and id = $2`,
        `update public.followup_flow_pointers set status = 'disabled' where organization_id = $1 and id = $2`,
      );
    }
    case "equipe_pronta_perfis":
      // O modelo só preparou o questionário (os agentes nascem pela tela da
      // Equipe pronta). As respostas são da empresa: ficam.
      return { efeito: "mantido", motivo: "questionario_da_empresa" };
  }
}

function situacaoDoEfeito(efeito: EfeitoDoDesfazer): SituacaoDoItem | null {
  if (efeito === "removido") return "desfeito";
  if (efeito === "arquivado") return "arquivado";
  return null;
}

async function marcar(db: Db, orgId: string, item: LinhaDoItem, efeito: EfeitoDoDesfazer, motivo?: string) {
  const situacao = situacaoDoEfeito(efeito) ?? "desfeito";
  await db.query(
    `update public.pacote_itens set situacao = $3, motivo = $4, atualizado_em = now() where organization_id = $1 and id = $2`,
    [orgId, item.id, situacao, motivo ?? null],
  );
}

export type ResultadoDoDesfazerItem =
  | { tipo: "nao_encontrado" }
  | { tipo: "nao_e_do_modelo"; situacao: SituacaoDoItem }
  | { tipo: "editado"; item: { id: string; peca: string; chave: string } }
  | { tipo: "desfeito"; itens: ItemDesfeito[] };

/** As etapas do funil saem junto com ele. */
function dependentes(item: LinhaDoItem, registro: Map<string, LinhaDoItem>): LinhaDoItem[] {
  if (item.peca !== "funis" || item.chave.includes(":")) return [];
  return [...registro.values()].filter((l) => l.peca === "funis" && l.chave.startsWith(`${item.chave}:`));
}

async function emTx<T>(client: pg.PoolClient, orgId: string, ramo: string, fn: () => Promise<T>): Promise<T> {
  await client.query("begin");
  try {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`pacote-de-ramo:${orgId}:${ramo}`]);
    const r = await fn();
    await client.query("commit");
    return r;
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    throw err;
  }
}

export async function desfazerItem(
  pool: pg.Pool,
  orgId: string,
  pacote: PacoteDeRamo,
  itemId: string,
  opcoes: { confirmarEditado?: boolean } = {},
): Promise<ResultadoDoDesfazerItem> {
  const client = await pool.connect();
  try {
    return await emTx(client, orgId, pacote.id, async () => {
      const instalacao = await lerInstalacaoViva(client, orgId, pacote.id);
      if (!instalacao) return { tipo: "nao_encontrado" as const };
      const registro = await lerItens(client, orgId, instalacao.id);
      const item = [...registro.values()].find((l) => l.id === itemId);
      if (!item) return { tipo: "nao_encontrado" as const };
      if (!SITUACOES_DO_MODELO.includes(item.situacao)) return { tipo: "nao_e_do_modelo" as const, situacao: item.situacao };
      if (!opcoes.confirmarEditado && (await foiEditado(client, orgId, item, pacote))) {
        return { tipo: "editado" as const, item: { id: item.id, peca: item.peca, chave: item.chave } };
      }
      const feitos: ItemDesfeito[] = [];
      // Etapas antes do funil: o funil sem negócios apaga em cascata, e o
      // registro precisa saber o que aconteceu com cada uma.
      for (const dep of dependentes(item, registro)) {
        if (!SITUACOES_DO_MODELO.includes(dep.situacao)) continue;
        const r = await tirar(client, orgId, dep);
        await marcar(client, orgId, dep, r.efeito, r.motivo);
        feitos.push({ id: dep.id, peca: dep.peca, chave: dep.chave, efeito: r.efeito, motivo: r.motivo });
      }
      const r = await tirar(client, orgId, item);
      if (r.efeito !== "mantido") await marcar(client, orgId, item, r.efeito, r.motivo);
      feitos.push({ id: item.id, peca: item.peca, chave: item.chave, efeito: r.efeito, motivo: r.motivo });
      return { tipo: "desfeito" as const, itens: feitos };
    });
  } finally {
    client.release();
  }
}

export type ResultadoDoDesfazerTudo =
  | { tipo: "nao_encontrado" }
  | { tipo: "so_o_dono" }
  | { tipo: "palavra_errada" }
  | { tipo: "editados"; itens: Array<{ id: string; peca: string; chave: string }> }
  | { tipo: "desfeito"; instalacaoId: string; itens: ItemDesfeito[] };

/** Quem abriu a organização (`organizations.created_by`). Não há papel "dono" em `Role`. */
export async function ehDonoDaConta(db: Db, orgId: string, userId: string): Promise<boolean> {
  const r = await db.query<{ ok: boolean }>(
    `select (created_by = $2) as ok from public.organizations where id = $1`,
    [orgId, userId],
  );
  return r.rows[0]?.ok === true;
}

export async function desfazerTudo(
  pool: pg.Pool,
  ctx: { orgId: string; userId: string },
  pacote: PacoteDeRamo,
  opcoes: { palavra: string; confirmarEditados?: boolean },
): Promise<ResultadoDoDesfazerTudo> {
  if (opcoes.palavra.trim().toUpperCase() !== PALAVRA_PARA_DESFAZER_TUDO) return { tipo: "palavra_errada" };
  const client = await pool.connect();
  try {
    if (!(await ehDonoDaConta(client, ctx.orgId, ctx.userId))) return { tipo: "so_o_dono" };
    return await emTx(client, ctx.orgId, pacote.id, async () => {
      const instalacao = await lerInstalacaoViva(client, ctx.orgId, pacote.id);
      if (!instalacao) return { tipo: "nao_encontrado" as const };
      const registro = await lerItens(client, ctx.orgId, instalacao.id);
      const doModelo = [...registro.values()].filter((l) => SITUACOES_DO_MODELO.includes(l.situacao));
      if (!opcoes.confirmarEditados) {
        const editados = [];
        for (const l of doModelo) if (await foiEditado(client, ctx.orgId, l, pacote)) editados.push({ id: l.id, peca: l.peca, chave: l.chave });
        if (editados.length > 0) return { tipo: "editados" as const, itens: editados };
      }
      // Ordem inversa da instalação: o que depende sai antes do que é dependido.
      const ordem = itensDoPacote(pacote).map((i) => `${i.peca}:${i.chave}`);
      const pos = (l: LinhaDoItem) => {
        const p = ordem.indexOf(`${l.peca}:${l.chave}`);
        return p < 0 ? ordem.length : p;
      };
      const feitos: ItemDesfeito[] = [];
      for (const l of doModelo.sort((a, b) => pos(b) - pos(a))) {
        const r = await tirar(client, ctx.orgId, l);
        await marcar(client, ctx.orgId, l, r.efeito, r.motivo);
        feitos.push({ id: l.id, peca: l.peca, chave: l.chave, efeito: r.efeito, motivo: r.motivo });
      }
      await client.query(
        `update public.pacote_instalacoes set estado = 'desfeito', atualizado_em = now() where organization_id = $1 and id = $2`,
        [ctx.orgId, instalacao.id],
      );
      return { tipo: "desfeito" as const, instalacaoId: instalacao.id, itens: feitos };
    });
  } finally {
    client.release();
  }
}
