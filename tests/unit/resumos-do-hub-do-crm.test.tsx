/**
 * Hub do CRM como o protótipo `#/crm`: a linha curta de cada cartão (contagem
 * real onde há o que contar), a ordem do protótipo, e o ícone do protótipo
 * quando o catálogo o declara.
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { SupabaseClient } from "@supabase/supabase-js";

import { NavHub } from "@/components/shell/NavHub";
import { DICIONARIO } from "@/lib/i18n/dicionario";
import { NAV_DESTINATIONS } from "@/lib/navigation/registry";
import {
  rotulosDoHubDoCrm,
  ORDEM_DO_HUB_DO_CRM,
  ordenarPeloPrototipo,
  resumosDoHubDoCrm,
} from "@/lib/navigation/resumos-do-hub-do-crm";

afterEach(cleanup);

const ORG = "00000000-0000-4000-8000-000000000001";

/** Um cliente de mentira que responde `count` por tabela e o prazo das tarefas. */
function dbFalso(contagens: Record<string, number | null>, prazos: string[] = []): SupabaseClient {
  return {
    from(tabela: string) {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "is", "in", "gte", "lte", "limit", "maybeSingle"])
        q[m] = () => q;
      q.maybeSingle = async () => ({ data: { timezone: "America/Sao_Paulo" }, error: null });
      q.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve(
          tabela === "crm_tasks"
            ? { data: prazos.map((due_date) => ({ due_date })), error: null }
            : contagens[tabela] === null
              ? { count: null, error: { code: "42P01" } }
              : { count: contagens[tabela] ?? 0, error: null },
        ).then(ok);
      return q;
    },
  } as unknown as SupabaseClient;
}

describe("resumos do hub do CRM", () => {
  it("contagens reais com as frases do protótipo", async () => {
    const agora = new Date("2026-12-22T15:00:00Z");
    const r = await resumosDoHubDoCrm(
      dbFalso({ contacts: 186, crm_proposals: 7, campaigns: 1 }, [
        "2026-12-22T13:00:00Z",
        "2026-12-22T20:00:00Z",
        "2026-12-22T21:00:00Z",
        "2026-12-23T12:00:00Z", // amanhã em São Paulo
      ]),
      ORG,
      "pt-BR",
      agora,
    );
    expect(r["/app/contacts"]).toBe("186 pessoas");
    expect(r["/app/proposals"]).toBe("7 em aberto");
    expect(r["/app/tasks"]).toBe("3 para hoje");
    expect(r["/app/campaigns"]).toBe("1 enviando");
    expect(r["/app/companies"]).toBe("Módulo B2B");
    expect(r["/app/kanban"]).toBe("Leads por etapa");
  });

  it("consulta que falha devolve o cartão à descrição do catálogo", async () => {
    const r = await resumosDoHubDoCrm(dbFalso({ contacts: null }), ORG, "pt-BR");
    expect(r["/app/contacts"]).toBeUndefined();
    const contatos = NAV_DESTINATIONS.find((d) => d.href === "/app/contacts")!;
    render(
      <NavHub
        capacidadesLigadas={[]}
        modulosLigados={[]}
        group="crm"
        isPlatformAdmin
        role="admin"
        title="CRM"
        subtitle=""
        estilo="grade"
        secoes={[{ section: "", items: [contatos] }]}
        resumos={r}
      />,
    );
    expect(screen.getByText(contatos.description)).toBeTruthy();
  });

  it("cliente que lança (sem banco) não derruba o hub", async () => {
    const r = await resumosDoHubDoCrm({} as SupabaseClient, ORG, "pt-BR");
    expect(r["/app/people"]).toBe("Decisores");
    expect(r["/app/contacts"]).toBeUndefined();
  });

  it("espanhol: as frases têm tradução", async () => {
    const r = await resumosDoHubDoCrm(
      dbFalso({ contacts: 1, crm_proposals: 2, campaigns: 0 }),
      ORG,
      "es",
    );
    expect(r["/app/contacts"]).toBe("1 persona");
    expect(r["/app/proposals"]).toBe("2 abiertas");
    expect(DICIONARIO["Leads por etapa"]?.es).toBeTruthy();
  });

  it("o cartão do quadro se chama Funil no hub (no menu, Funis)", () => {
    const funis = NAV_DESTINATIONS.find((d) => d.href === "/app/kanban")!;
    expect(funis.label).toBe("Funis");
    render(
      <NavHub
        capacidadesLigadas={[]}
        modulosLigados={[]}
        group="crm"
        isPlatformAdmin
        role="admin"
        title="CRM"
        subtitle=""
        estilo="grade"
        secoes={[{ section: "", items: [funis] }]}
        rotulos={rotulosDoHubDoCrm("pt-BR")}
      />,
    );
    expect(screen.getByText("Funil")).toBeTruthy();
    expect(screen.queryByText("Funis")).toBeNull();
  });

  it("ordem do protótipo, e o que ele não tem vem depois", () => {
    const itens = [
      { href: "/app/extra" },
      { href: "/app/tasks" },
      { href: "/app/kanban" },
      { href: "/app/contacts" },
    ];
    expect(ordenarPeloPrototipo(itens, ORDEM_DO_HUB_DO_CRM).map((i) => i.href)).toEqual([
      "/app/kanban",
      "/app/contacts",
      "/app/tasks",
      "/app/extra",
    ]);
  });

  it("o cartão desenha o ícone do protótipo quando o catálogo o declara", () => {
    const meta = NAV_DESTINATIONS.find((d) => d.href === "/app/ads/meta")!;
    const conversas = NAV_DESTINATIONS.find((d) => d.href === "/app/analise/conversas")!;
    expect(meta.iconeDoPrototipo).toBe("megaphone");
    expect(conversas.iconeDoPrototipo).toBe("inbox");
    const { container } = render(
      <NavHub
        capacidadesLigadas={[]}
        modulosLigados={[]}
        group="analise"
        isPlatformAdmin
        role="admin"
        title="Análise"
        subtitle=""
        secoes={[{ section: "Os números do período", items: [meta, conversas] }]}
      />,
    );
    expect(
      [...container.querySelectorAll("[data-icone]")].map((e) => e.getAttribute("data-icone")),
    ).toEqual(["megaphone", "inbox"]);
  });
});
