/**
 * O REGISTRO DA INSTALAÇÃO (`pacote_instalacoes` + `pacote_itens`, migration 9849).
 *
 * ⚠️ Pool de serviço: TODA consulta filtra `organization_id`, que vem da sessão
 * (quem chama), nunca do corpo nem do manifesto.
 */
import type pg from "pg";

import type { AlvoDoItem, EstadoDaInstalacao, ModoDaInstalacao, Peca, SituacaoDoItem } from "../vocabulario";

export type Db = Pick<pg.PoolClient, "query">;

export interface LinhaDaInstalacao {
  id: string;
  pacote_id: string;
  versao: number;
  estado: EstadoDaInstalacao;
  modo: ModoDaInstalacao;
  respostas: Record<string, string>;
  instalado_por: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface LinhaDoItem {
  id: string;
  instalacao_id: string;
  peca: Peca;
  chave: string;
  alvo_tabela: AlvoDoItem | null;
  alvo_id: string | null;
  situacao: SituacaoDoItem;
  hash_instalado: string | null;
  versao_do_item: number;
  motivo: string | null;
  atualizado_em: string;
}

/** Situações em que o item está resolvido: rodar de novo não escreve nada. */
export const SITUACOES_RESOLVIDAS: readonly SituacaoDoItem[] = ["criado", "reaproveitado", "renomeado", "rascunho", "pulado"];
/** Situações em que o item existe na empresa por causa do modelo (desfazer tira). */
export const SITUACOES_DO_MODELO: readonly SituacaoDoItem[] = ["criado", "renomeado", "rascunho"];

export function chaveDoRegistro(peca: string, chave: string): string {
  return `${peca}:${chave}`;
}

export async function lerInstalacaoViva(db: Db, orgId: string, pacoteId: string): Promise<LinhaDaInstalacao | null> {
  const r = await db.query<LinhaDaInstalacao>(
    `select id, pacote_id, versao, estado, modo, respostas, instalado_por, criado_em, atualizado_em
       from public.pacote_instalacoes
      where organization_id = $1 and pacote_id = $2 and estado <> 'desfeito'
      limit 1`,
    [orgId, pacoteId],
  );
  return r.rows[0] ?? null;
}

export async function lerInstalacoesVivas(db: Db, orgId: string): Promise<LinhaDaInstalacao[]> {
  const r = await db.query<LinhaDaInstalacao>(
    `select id, pacote_id, versao, estado, modo, respostas, instalado_por, criado_em, atualizado_em
       from public.pacote_instalacoes
      where organization_id = $1 and estado <> 'desfeito'
      order by criado_em`,
    [orgId],
  );
  return r.rows;
}

export async function lerItens(db: Db, orgId: string, instalacaoId: string): Promise<Map<string, LinhaDoItem>> {
  const r = await db.query<LinhaDoItem>(
    `select id, instalacao_id, peca, chave, alvo_tabela, alvo_id, situacao, hash_instalado, versao_do_item, motivo, atualizado_em
       from public.pacote_itens
      where organization_id = $1 and instalacao_id = $2`,
    [orgId, instalacaoId],
  );
  return new Map(r.rows.map((l) => [chaveDoRegistro(l.peca, l.chave), l]));
}

export interface Gravacao {
  peca: Peca;
  chave: string;
  situacao: SituacaoDoItem;
  alvo_tabela?: AlvoDoItem | null;
  alvo_id?: string | null;
  hash?: string | null;
  motivo?: string | null;
}

export async function gravarItem(db: Db, orgId: string, instalacaoId: string, versao: number, g: Gravacao): Promise<void> {
  await db.query(
    `insert into public.pacote_itens
       (organization_id, instalacao_id, peca, chave, alvo_tabela, alvo_id, situacao, hash_instalado, versao_do_item, motivo)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict (instalacao_id, peca, chave) do update set
       alvo_tabela = excluded.alvo_tabela,
       alvo_id = excluded.alvo_id,
       situacao = excluded.situacao,
       hash_instalado = excluded.hash_instalado,
       versao_do_item = excluded.versao_do_item,
       motivo = excluded.motivo,
       atualizado_em = now()`,
    [orgId, instalacaoId, g.peca, g.chave, g.alvo_tabela ?? null, g.alvo_id ?? null, g.situacao, g.hash ?? null, versao, g.motivo ?? null],
  );
}

export async function mudarSituacao(db: Db, orgId: string, itemId: string, situacao: SituacaoDoItem, motivo: string | null): Promise<void> {
  await db.query(
    `update public.pacote_itens set situacao = $3, motivo = $4, atualizado_em = now()
      where organization_id = $1 and id = $2`,
    [orgId, itemId, situacao, motivo],
  );
}
