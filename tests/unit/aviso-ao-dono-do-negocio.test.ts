/**
 * AVISO AO DONO DO NEGÓCIO (9847): o cliente escreveu numa conversa sem
 * atendente e o dono do negócio aberto recebe UM aviso na Central, só dentro
 * do CRM, com trava anti-spam por (conversa, dono).
 *
 * Propriedades cobradas:
 *   1. a decisão pura: grupo, conversa assumida, contato pessoal e sem dono não avisam;
 *   2. trava: aviso aberto bloqueia; aviso resolvido há menos de 1 hora bloqueia;
 *      resolvido há mais de 1 hora libera;
 *   3. dois donos, cada um com a sua trava;
 *   4. o handler grava `para_user_id` = dono, `ref_kind='conversation'` e o kind novo;
 *   5. dono revogado não recebe;
 *   6. só dentro do CRM: o kind não tem som nem push (`somDoAviso` devolve null).
 *
 * Roda com: pnpm vitest run tests/unit/aviso-ao-dono-do-negocio.test.ts
 */
import { describe, expect, it, vi } from "vitest";

import type { EventRow } from "@/lib/event-log/dispatcher";
import {
  decidirAvisoAoDono,
  INTERVALO_MINIMO_MS,
  KIND_DO_AVISO,
} from "@/lib/notifications/aviso-ao-dono-do-negocio.handler";
import { somDoAviso } from "@/lib/notifications/sons-da-org";

const AGORA = new Date("2026-12-15T15:00:00Z");
const base = {
  isGroup: false,
  atendenteId: null,
  contatoPessoal: false,
  donos: ["u-jaque"],
  anteriores: [],
  agora: AGORA,
};
const haMinutos = (min: number) => new Date(AGORA.getTime() - min * 60_000).toISOString();

describe("decidirAvisoAoDono — quando avisa", () => {
  it("conversa sem atendente com dono avisa o dono", () => {
    expect(decidirAvisoAoDono(base)).toEqual({ avisar: ["u-jaque"] });
  });
  it("grupo, conversa assumida, contato pessoal e sem dono não avisam", () => {
    expect(decidirAvisoAoDono({ ...base, isGroup: true })).toEqual({ pular: "conversa_em_grupo" });
    expect(decidirAvisoAoDono({ ...base, atendenteId: "u-emer" })).toEqual({ pular: "com_atendente" });
    expect(decidirAvisoAoDono({ ...base, contatoPessoal: true })).toEqual({ pular: "contato_pessoal" });
    expect(decidirAvisoAoDono({ ...base, donos: [] })).toEqual({ pular: "sem_dono" });
  });
});

describe("decidirAvisoAoDono — trava anti-spam", () => {
  it("aviso ABERTO bloqueia, por mais antigo que seja", () => {
    const anteriores = [{ para_user_id: "u-jaque", status: "open", created_at: haMinutos(600) }];
    expect(decidirAvisoAoDono({ ...base, anteriores })).toEqual({ pular: "ja_avisado" });
  });
  it("aviso resolvido há menos de 1 hora bloqueia", () => {
    const anteriores = [{ para_user_id: "u-jaque", status: "resolved", created_at: haMinutos(59) }];
    expect(decidirAvisoAoDono({ ...base, anteriores })).toEqual({ pular: "ja_avisado" });
  });
  it("aviso resolvido há mais de 1 hora libera um novo", () => {
    const anteriores = [{ para_user_id: "u-jaque", status: "resolved", created_at: haMinutos(61) }];
    expect(decidirAvisoAoDono({ ...base, anteriores })).toEqual({ avisar: ["u-jaque"] });
    expect(INTERVALO_MINIMO_MS).toBe(60 * 60 * 1000);
  });
  it("dois donos: a trava de um não cala o outro", () => {
    const anteriores = [{ para_user_id: "u-jaque", status: "open", created_at: haMinutos(5) }];
    expect(decidirAvisoAoDono({ ...base, donos: ["u-jaque", "u-renan", "u-renan"], anteriores })).toEqual({
      avisar: ["u-renan"],
    });
  });
});

describe("só dentro do CRM", () => {
  it("o kind não tem som e por isso não vira push (`montarPush` devolve null)", () => {
    expect(somDoAviso({ kind: KIND_DO_AVISO, ref_kind: "conversation" })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Handler com o banco dublado
// ---------------------------------------------------------------------------

function evento(): EventRow {
  return {
    id: 1,
    organization_id: "org-1",
    event_type: "message.received",
    entity_kind: "message",
    entity_id: "msg-1",
    payload: { conversation_id: "conv-1", contact_id: "contato-1" },
    metadata: {},
    consumed_by: [],
    attempts: 0,
  } as unknown as EventRow;
}

type Linha = Record<string, unknown>;

function dublarBanco(linhas: Record<string, Linha[]>, inseridos: Linha[]) {
  function cadeia(tabela: string) {
    const filtros: Array<(l: Linha) => boolean> = [];
    const resolver = () => ({ data: (linhas[tabela] ?? []).filter((l) => filtros.every((f) => f(l))), error: null });
    const builder = {
      select: () => builder,
      eq: (col: string, v: unknown) => (filtros.push((l) => l[col] === v), builder),
      in: (col: string, v: unknown[]) => (filtros.push((l) => v.includes(l[col])), builder),
      not: (col: string) => (filtros.push((l) => l[col] !== null && l[col] !== undefined), builder),
      order: () => builder,
      limit: () => builder,
      maybeSingle: async () => {
        const r = resolver();
        return { data: r.data[0] ?? null, error: null };
      },
      insert: async (linha: Linha) => {
        inseridos.push(linha);
        return { error: null };
      },
      then: (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) => Promise.resolve(resolver()).then(ok, falha),
    };
    return builder;
  }
  vi.doMock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: cadeia }) }));
}

const membro = (user_id: string, revoked_at: string | null = null) => ({
  user_id,
  organization_id: "org-1",
  role: "agent",
  accepted_at: "2026-01-01",
  revoked_at,
});

function cenario(extra: Partial<Record<string, Linha[]>> = {}): Record<string, Linha[]> {
  return {
    conversations: [{ id: "conv-1", organization_id: "org-1", contact_id: "contato-1", assigned_to_user_id: null, is_group: false }],
    contacts: [{ id: "contato-1", organization_id: "org-1", is_personal: false }],
    crm_leads: [{ organization_id: "org-1", contact_id: "contato-1", status: "open", owner_user_id: "u-jaque" }],
    user_organizations: [membro("u-jaque")],
    agent_inbox_items: [],
    organizations: [{ id: "org-1", locale: "pt-BR" }],
    channel_sessions: [],
    ...extra,
  } as Record<string, Linha[]>;
}

async function rodar(linhas: Record<string, Linha[]>) {
  const inseridos: Linha[] = [];
  vi.resetModules();
  dublarBanco(linhas, inseridos);
  const { avisoAoDonoDoNegocioHandler } = await import("@/lib/notifications/aviso-ao-dono-do-negocio.handler");
  const r = await avisoAoDonoDoNegocioHandler.handle(evento());
  vi.doUnmock("@/lib/supabase/admin");
  vi.resetModules();
  return { r, inseridos };
}

describe("handler", () => {
  it("grava o aviso pessoal do dono, apontando para a conversa", async () => {
    const { r, inseridos } = await rodar(cenario());
    expect(r.status).toBe("ok");
    expect(inseridos).toHaveLength(1);
    expect(inseridos[0]).toMatchObject({
      organization_id: "org-1",
      para_user_id: "u-jaque",
      kind: KIND_DO_AVISO,
      ref_kind: "conversation",
      ref_id: "conv-1",
    });
  });

  it("com aviso aberto para a conversa, não grava outro", async () => {
    const { r, inseridos } = await rodar(
      cenario({
        agent_inbox_items: [
          {
            organization_id: "org-1",
            kind: KIND_DO_AVISO,
            ref_kind: "conversation",
            ref_id: "conv-1",
            para_user_id: "u-jaque",
            status: "open",
            created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
          },
        ],
      }),
    );
    expect(r).toMatchObject({ status: "skipped", detail: "ja_avisado" });
    expect(inseridos).toHaveLength(0);
  });

  it("conversa assumida não avisa o dono", async () => {
    const { r, inseridos } = await rodar(
      cenario({
        conversations: [{ id: "conv-1", organization_id: "org-1", contact_id: "contato-1", assigned_to_user_id: "u-emer", is_group: false }],
      }),
    );
    expect(r).toMatchObject({ status: "skipped", detail: "com_atendente" });
    expect(inseridos).toHaveLength(0);
  });

  it("dono que saiu da equipe não recebe", async () => {
    const { r, inseridos } = await rodar(cenario({ user_organizations: [membro("u-jaque", "2026-02-01")] }));
    expect(r).toMatchObject({ status: "skipped", detail: "sem_dono" });
    expect(inseridos).toHaveLength(0);
  });
});
