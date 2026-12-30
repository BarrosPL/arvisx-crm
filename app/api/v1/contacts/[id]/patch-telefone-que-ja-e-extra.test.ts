/**
 * PATCH de contato: o telefone principal novo já é um EXTRA (30/12/2026).
 *
 * Caso real: o agente de pós-venda pediu para o número de São Tomé
 * (`+2399967829`, DDI 239 e 7 dígitos) virar o principal da ficha. Esse número
 * já era um extra da MESMA ficha. O gatilho "um número, uma ficha" (9043)
 * recusava com 23505, a releitura do conflito não achava ninguém e a rota
 * devolvia 500.
 *
 * Chama o handler real (`patchContactHandler`) com um cliente fake.
 *
 * ─── SABOTAGEM (o que faz este arquivo ficar vermelho) ─────────────────────
 * - Tirar a consulta a `contact_phones` depois do 23505: o caso "extra desta
 *   ficha vira principal" cai (o rpc não é chamado e o 23505 volta).
 * - Tirar o mapeamento do 23505 residual: o caso "nunca 500" cai.
 */
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/types";
import { contactPatchSchemaDoPais } from "@/lib/schemas/contacts";
import { perfilDoPais } from "@/lib/legal/perfil-do-pais";

import { patchContactHandler } from "../_handler";

vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/supabase/admin", () => {
  // O servidor também não acha principal com o número (a releitura do conflito).
  const vazio: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "in", "or", "limit", "order"]) vazio[m] = () => vazio;
  vazio.maybeSingle = async () => ({ data: null, error: null });
  vazio.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
  return {
    createAdminClient: () => ({ rpc: () => Promise.resolve({ error: null }), from: () => vazio }),
  };
});
vi.mock("@/lib/atendimento/origem", () => ({ observeServiceOrigin: vi.fn(async () => null) }));

const ORG = "22222222-2222-4222-8222-222222222222";
const CONTATO = "44444444-4444-4444-8444-444444444444";
const OUTRO = "77777777-7777-4777-8777-777777777777";
const EXTRA_ID = "55555555-5555-4555-8555-555555555555";
const SAO_TOME = "+2399967829";
const RECUSA_9043 = { code: "23505", message: "telefone_de_outra_ficha" };

const FICHA = {
  id: CONTATO,
  organization_id: ORG,
  is_anonymized: false,
  tags: [],
  email: null,
  phone_number: "+351923244241",
  name: "Cliente",
  display_name: null,
  consent: {},
  custom_fields: {},
};

const CTX = {
  organization_id: ORG,
  actor: { type: "user" as const, id: "11111111-1111-4111-8111-111111111111" },
  requestId: "req-1",
  idioma: "pt-BR" as const,
};

interface Opcoes {
  extras: { id: string; contact_id: string }[];
  erroDoUpdate?: { code: string; message: string } | null;
}

function fake({ extras, erroDoUpdate = null }: Opcoes) {
  const rpcs: { nome: string; args: unknown }[] = [];
  const gravados: Record<string, unknown>[] = [];
  const cliente = {
    from: (tabela: string) => {
      let ehUpdate = false;
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        is: () => q,
        in: () => q,
        or: () => q,
        order: () => q,
        limit: () => q,
        update: (v: Record<string, unknown>) => {
          ehUpdate = true;
          gravados.push(v);
          return q;
        },
        // A leitura inicial devolve a ficha com o principal antigo; o UPDATE, a ficha com o novo.
        maybeSingle: async () => {
          if (tabela !== "contacts") return { data: null, error: null };
          // O gatilho 9043 só recusa quando o UPDATE leva o número.
          if (ehUpdate && erroDoUpdate && "phone_number" in (gravados[gravados.length - 1] ?? {})) {
            return { data: null, error: erroDoUpdate };
          }
          return { data: ehUpdate ? { ...FICHA, phone_number: SAO_TOME } : FICHA, error: null };
        },
        then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
          Promise.resolve({ data: tabela === "contact_phones" ? extras : [], error: null }).then(ok, ko),
      };
      return q;
    },
    rpc: (nome: string, args: unknown) => {
      rpcs.push({ nome, args });
      return Promise.resolve({ data: null, error: null });
    },
  };
  return { cliente, rpcs, gravados };
}

describe("PATCH de contato — principal novo que já é extra", () => {
  it("o schema aceita DDI de qualquer país (+239 com 7 dígitos), também em organização brasileira", () => {
    for (const pais of ["BR", "PT"] as const) {
      const r = contactPatchSchemaDoPais(perfilDoPais(pais)).safeParse({ phone_number: SAO_TOME });
      expect(r.success).toBe(true);
      expect(r.success && r.data.phone_number).toBe(SAO_TOME);
    }
  });

  it("extra DESTA ficha: vira principal pelo fn_tornar_telefone_principal, e o UPDATE não regrava o número", async () => {
    const f = fake({ extras: [{ id: EXTRA_ID, contact_id: CONTATO }], erroDoUpdate: RECUSA_9043 });

    await patchContactHandler(f.cliente as never, CTX, CONTATO, { phone_number: SAO_TOME } as never);

    const troca = f.rpcs.find((r) => r.nome === "fn_tornar_telefone_principal");
    expect(troca?.args).toEqual({ p_org: ORG, p_contato: CONTATO, p_extra: EXTRA_ID });
    // 1º UPDATE com o número (recusado pelo gatilho), 2º sem ele, depois da troca.
    expect(f.gravados).toHaveLength(2);
    expect(f.gravados[1]).not.toHaveProperty("phone_number");
  });

  it("extra de OUTRA ficha: 409 contact_exists com o id de quem tem o número, nada além do UPDATE recusado", async () => {
    const f = fake({ extras: [{ id: EXTRA_ID, contact_id: OUTRO }], erroDoUpdate: RECUSA_9043 });

    const erro = await patchContactHandler(f.cliente as never, CTX, CONTATO, { phone_number: SAO_TOME } as never).catch(
      (e: unknown) => e,
    );

    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(409);
    expect((erro as ApiError).code).toBe("contact_exists");
    expect(f.gravados).toHaveLength(1);
    expect(f.rpcs.find((r) => r.nome === "fn_tornar_telefone_principal")).toBeUndefined();
  });

  it("23505 que a releitura não explica (extra fora da vista): 409 phone_in_use, nunca 500", async () => {
    const f = fake({ extras: [], erroDoUpdate: RECUSA_9043 });

    const erro = await patchContactHandler(f.cliente as never, CTX, CONTATO, { phone_number: SAO_TOME } as never).catch(
      (e: unknown) => e,
    );

    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(409);
    expect((erro as ApiError).code).toBe("phone_in_use");
  });
});
