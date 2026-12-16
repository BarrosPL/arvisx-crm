/**
 * 9847 — o banco fecha a corrida do aviso ao dono do negócio: UM aviso
 * `mensagem_sem_atendente` ABERTO por (organização, conversa, dono).
 *
 *   1. o kind novo passa no CHECK;
 *   2. o segundo aviso aberto para a mesma conversa e o mesmo dono é recusado (23505);
 *   3. outro dono na mesma conversa entra;
 *   4. depois de resolvido, um aviso novo entra (a trava de 1 hora é do handler).
 *
 * Roda com: pnpm test:db tests/invariants/aviso-ao-dono-do-negocio.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { motivoDoErro, sql } from "./psql-transporte";

const ORG = "98479847-0000-4000-8000-000000000001";
const DONO_A = "98479847-0000-4000-8000-0000000000a1";
const DONO_B = "98479847-0000-4000-8000-0000000000b1";
const CONVERSA = "98479847-0000-4000-8000-0000000000c1";

function ultima(query: string): string {
  return sql(query).trim().split(/\r?\n/).at(-1) ?? "";
}

function inserir(dono: string): string {
  try {
    sql(`insert into public.agent_inbox_items (organization_id, para_user_id, kind, severity, title, ref_kind, ref_id)
         values ('${ORG}', '${dono}', 'mensagem_sem_atendente', 'info', 'teste', 'conversation', '${CONVERSA}');`);
    return "ok";
  } catch (err) {
    return motivoDoErro(err);
  }
}

function limpar() {
  sql(`delete from public.agent_inbox_items where organization_id = '${ORG}';
       delete from public.organizations where id = '${ORG}';
       delete from auth.users where id in ('${DONO_A}', '${DONO_B}');`);
}

beforeAll(() => {
  limpar();
  sql(`insert into public.organizations (id, slug, legal_name, display_name) values ('${ORG}', 'org-9847', 'Org 9847', 'Org 9847');
       insert into auth.users (id, email) values ('${DONO_A}', 'a9847@teste.local'), ('${DONO_B}', 'b9847@teste.local');`);
});
afterAll(() => limpar());

describe("9847 — um aviso aberto por conversa e dono", () => {
  it("o primeiro aviso entra; o segundo, aberto, é recusado pelo índice", () => {
    expect(inserir(DONO_A)).toBe("ok");
    expect(inserir(DONO_A)).toMatch(/uniq_aviso_mensagem_sem_atendente_aberto|duplicate key/);
  });
  it("outro dono na mesma conversa entra", () => {
    expect(inserir(DONO_B)).toBe("ok");
  });
  it("resolvido o aviso, um novo entra", () => {
    sql(`update public.agent_inbox_items set status = 'resolved', resolved_at = now()
          where organization_id = '${ORG}' and para_user_id = '${DONO_A}';`);
    expect(inserir(DONO_A)).toBe("ok");
    expect(
      ultima(`select count(*) from public.agent_inbox_items where organization_id = '${ORG}' and para_user_id = '${DONO_A}';`),
    ).toBe("2");
  });
});
