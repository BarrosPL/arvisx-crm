/**
 * COMENTÁRIOS DA PÁGINA DO FACEBOOK — o que a rede avisa DEPOIS do comentário
 * (`aplicarAlteracaoDoComentario`): editado, apagado, ocultado, reexibido.
 *
 * Spec `docs/arvisx/specs/agente-de-comentarios.md`, PR 2. O banco é o falso de
 * `tests/helpers`, que aplica os filtros de verdade: é ele que prova que a
 * alteração só toca a linha da organização e da rede da sessão.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { criarBancoFalso, type BancoFalso } from "@/tests/helpers/banco-falso-de-comentarios";

vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { aplicarAlteracaoDoComentario, type AlteracaoLida } from "./comentarios";
import type { SessaoDireta } from "./store";

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA_ORG = "22222222-2222-4222-8222-222222222222";
const PAGINA = "100200300";
const COMENT = "5550001_7770001";
const QUANDO = "2026-12-14T10:00:00.000Z";

const sessao = (modo: string | null, org = ORG): SessaoDireta => ({
  id: "33333333-3333-4333-8333-333333333333",
  organizationId: org,
  rede: "facebook",
  conta: PAGINA,
  pageId: PAGINA,
  displayName: "facebook · Loja",
  status: "WORKING",
  metadata: { social_platform: "facebook", ...(modo ? { comentarios_modo: modo } : {}) },
});

const alteracao = (a: AlteracaoLida["alteracao"], texto: string | null = null): AlteracaoLida => ({
  tipo: "comentario_alterado",
  rede: "facebook",
  conta: PAGINA,
  commentId: COMENT,
  alteracao: a,
  texto,
  quando: QUANDO,
});

function linha(id: string, org: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    organization_id: org,
    rede: "facebook",
    comment_id: COMENT,
    text: "Quanto custa?",
    author_id: "2222222222",
    public_reply: null,
    private_reply: null,
    removido_na_rede_em: null,
    oculto_na_rede_em: null,
    ...extra,
  };
}

let banco: BancoFalso;
const db = () => banco as never;
const comentario = (id = "c-1") => banco.tabelas.social_comments!.find((l) => l.id === id)!;
const decisao = (id: string) => banco.tabelas.decisoes_de_comentario!.find((l) => l.id === id)!;

function montar(extra: Record<string, unknown> = {}, decisoes: Record<string, unknown>[] = []) {
  banco = criarBancoFalso({
    social_comments: [
      linha("c-1", ORG, extra),
      // Mesmo id de comentário em OUTRA organização e no Instagram: não podem ser tocados.
      linha("c-2", OUTRA_ORG),
      linha("c-3", ORG, { rede: "instagram" }),
    ],
    decisoes_de_comentario: decisoes,
  });
}

beforeEach(() => montar());

describe("aplicarAlteracaoDoComentario", () => {
  it("⭐ com os comentários desligados, nada é lido nem gravado", async () => {
    expect(await aplicarAlteracaoDoComentario(db(), sessao(null), alteracao("removido"))).toBe("comentarios_desligados");
    expect(await aplicarAlteracaoDoComentario(db(), sessao("off"), alteracao("removido"))).toBe("comentarios_desligados");
    expect(banco.chamadas).toEqual([]);
  });

  it("comentário que o CRM não guardou: desconhecido, sem gravar", async () => {
    banco.tabelas.social_comments = [];
    expect(await aplicarAlteracaoDoComentario(db(), sessao("registrar"), alteracao("oculto"))).toBe(
      "comentario_desconhecido",
    );
  });

  it("⭐ apagado na rede: marca a hora, invalida a decisão que esperava aprovação, e só ela", async () => {
    montar({}, [
      { id: "d-1", organization_id: ORG, social_comment_id: "c-1", estado: "aguardando" },
      { id: "d-2", organization_id: ORG, social_comment_id: "c-1", estado: "executada" },
      { id: "d-3", organization_id: OUTRA_ORG, social_comment_id: "c-2", estado: "aguardando" },
    ]);
    expect(await aplicarAlteracaoDoComentario(db(), sessao("real"), alteracao("removido"))).toBe("comentario_alterado");
    expect(comentario().removido_na_rede_em).toBe(QUANDO);
    expect(comentario("c-2").removido_na_rede_em).toBeNull();
    expect(comentario("c-3").removido_na_rede_em).toBeNull();
    expect(decisao("d-1").estado).toBe("invalidada");
    expect(decisao("d-2").estado).toBe("executada");
    expect(decisao("d-3").estado).toBe("aguardando");
  });

  it("⭐ oculto e reexibido na rede: a marca vai e volta; ocultar invalida a decisão pendente", async () => {
    montar({}, [{ id: "d-1", organization_id: ORG, social_comment_id: "c-1", estado: "aguardando" }]);
    await aplicarAlteracaoDoComentario(db(), sessao("registrar"), alteracao("oculto"));
    expect(comentario().oculto_na_rede_em).toBe(QUANDO);
    expect(decisao("d-1").estado).toBe("invalidada");
    await aplicarAlteracaoDoComentario(db(), sessao("registrar"), alteracao("reexibido"));
    expect(comentario().oculto_na_rede_em).toBeNull();
  });

  it("⭐ editado: o texto novo entra enquanto ninguém respondeu nem decidiu", async () => {
    expect(await aplicarAlteracaoDoComentario(db(), sessao("registrar"), alteracao("editado", "Quanto custa a peça?"))).toBe(
      "comentario_alterado",
    );
    expect(comentario().text).toBe("Quanto custa a peça?");
    expect(comentario("c-2").text).toBe("Quanto custa?");
  });

  it.each([
    ["já respondido em público", { public_reply: { texto: "Oi" } }, []],
    ["já respondido em privado", { private_reply: { texto: "Oi" } }, []],
    ["anonimizado", { text: "(anonimizado)", author_id: null }, []],
    ["com decisão do agente", {}, [{ id: "d-1", organization_id: ORG, social_comment_id: "c-1", estado: "aguardando" }]],
  ])("editado e %s: o texto guardado não muda", async (_caso, extra, decisoes) => {
    montar(extra, decisoes);
    const antes = comentario().text;
    expect(await aplicarAlteracaoDoComentario(db(), sessao("real"), alteracao("editado", "outro texto"))).toBe(
      "edicao_ignorada",
    );
    expect(comentario().text).toBe(antes);
  });

  it("editado sem texto novo é ignorado", async () => {
    expect(await aplicarAlteracaoDoComentario(db(), sessao("real"), alteracao("editado", null))).toBe("edicao_ignorada");
    expect(comentario().text).toBe("Quanto custa?");
  });
});
