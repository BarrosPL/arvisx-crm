/**
 * A FOTO DA EMPRESA — o que já existe, lido antes de planejar e de novo dentro
 * da transação de cada peça (a tela pode ter mudado entre a prévia e o clique).
 *
 * ⚠️ Pool de serviço: toda consulta filtra `organization_id`.
 */
import type { Db } from "./registro";

export interface FunilLido {
  id: string;
  name: string;
  slug: string;
  is_archived: boolean;
  position: number;
  settings: Record<string, unknown> | null;
}
export interface EtapaLida {
  id: string;
  pipeline_id: string;
  name: string;
  slug: string;
  position: number;
  is_won: boolean;
  is_lost: boolean;
  is_archived: boolean;
}
export interface TipoLido {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  duration_minutes: number;
  location_kind: string;
}
export interface RespostaLida {
  id: string;
  shortcut: string | null;
  body: string;
}
export interface PropostaLida {
  id: string;
  slug: string;
  version: number;
  nome: string | null;
  is_active: boolean;
}
export interface FluxoLido {
  id: string;
  name: string;
  status: string;
  active_version_id: string | null;
}

export interface FotoDaEmpresa {
  nomeDaEmpresa: string;
  funis: FunilLido[];
  etapas: EtapaLida[];
  /** Nomes das tags do vocabulário (`organizations.settings.tags`). */
  tags: string[];
  respostas: RespostaLida[];
  tipos: TipoLido[];
  propostas: PropostaLida[];
  fluxos: FluxoLido[];
  perfil: { respostas: Record<string, unknown>; estado: string } | null;
}

export function nomeDaTag(item: unknown): string | null {
  if (typeof item === "string") return item;
  if (item && typeof item === "object" && typeof (item as { tag?: unknown }).tag === "string") return (item as { tag: string }).tag;
  return null;
}

export async function lerFoto(db: Db, orgId: string): Promise<FotoDaEmpresa> {
  const [org, funis, etapas, respostas, tipos, propostas, fluxos, perfil] = await Promise.all([
    db.query<{ display_name: string | null; legal_name: string | null; tags: unknown }>(
      `select display_name, legal_name, settings->'tags' as tags from public.organizations where id = $1`,
      [orgId],
    ),
    db.query<FunilLido>(
      `select id, name, slug, is_archived, position::float8 as position, settings
         from public.crm_pipelines where organization_id = $1 order by position, created_at`,
      [orgId],
    ),
    db.query<EtapaLida>(
      `select id, pipeline_id, name, slug, position::float8 as position, is_won, is_lost, is_archived
         from public.crm_stages where organization_id = $1 order by position`,
      [orgId],
    ),
    db.query<RespostaLida>(
      `select id, shortcut, body from public.message_templates where organization_id = $1`,
      [orgId],
    ),
    db.query<TipoLido>(
      `select id, name, slug, is_active, duration_minutes, location_kind
         from public.calendar_event_types where organization_id = $1`,
      [orgId],
    ),
    db.query<PropostaLida>(
      `select id, slug, version, nome, is_active from public.proposal_templates where organization_id = $1`,
      [orgId],
    ),
    db.query<FluxoLido>(
      `select id, name, status, active_version_id from public.followup_flow_pointers where organization_id = $1`,
      [orgId],
    ),
    db.query<{ respostas: Record<string, unknown>; estado: string }>(
      `select respostas, estado from public.equipe_pronta_perfis where organization_id = $1`,
      [orgId],
    ),
  ]);
  const daOrg = org.rows[0];
  const tags = Array.isArray(daOrg?.tags) ? (daOrg!.tags as unknown[]).map(nomeDaTag).filter((t): t is string => !!t) : [];
  return {
    nomeDaEmpresa: (daOrg?.display_name || daOrg?.legal_name || "").trim(),
    funis: funis.rows,
    etapas: etapas.rows,
    tags,
    respostas: respostas.rows,
    tipos: tipos.rows,
    propostas: propostas.rows,
    fluxos: fluxos.rows,
    perfil: perfil.rows[0] ?? null,
  };
}
