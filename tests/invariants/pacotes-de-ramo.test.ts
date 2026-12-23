import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { countAs, seedGov, writeCountAs } from "./gov-helpers";

import { PACOTE_IMIGRACAO } from "@/lib/pacotes-de-ramo/ramos/imigracao";
import type { PacoteDeRamo } from "@/lib/pacotes-de-ramo/esquema";
import {
  aplicarAtualizacao,
  desfazerItem,
  desfazerTudo,
  diferencaDaVersao,
  instalarPacote,
  lerInstalacaoViva,
  lerItens,
  previaDoPacote,
  type PortasDoMotor,
} from "@/lib/pacotes-de-ramo/motor";

/**
 * OS MODELOS PRONTOS CONTRA UM POSTGRES DE VERDADE (plano §7).
 *
 *   1. instalar cria o que o modelo diz, na organização certa, e o que é
 *      rascunho fica rascunho (follow-up em draft, modelo da Meta só no registro);
 *   2. ⭐ instalar DUAS vezes dá zero escritas;
 *   3. ⭐ nome repetido PERGUNTA (D3): sem resposta, nada é gravado; com
 *      "usar o que já existe", nada duplica;
 *   4. ⭐ desfazer o modelo inteiro é só do dono da conta (D8); um item sai com
 *      admin; item editado à mão pede confirmação; o que já era da empresa fica;
 *   5. ⭐ versão nova só é OFERECIDA (D6): ler a diferença não muda nada;
 *   6. peça que falha volta atrás sozinha e o resto instala (`parcial`);
 *   7. RLS: gerente lê só a própria organização; atendente não lê; ninguém
 *      escreve pelo PostgREST.
 */
const pool = new pg.Pool({
  connectionString: `postgresql://postgres:postgres@127.0.0.1:${process.env.TEST_DB_PORT ?? 54329}/postgres`,
  max: 5,
});

const PORTAS: PortasDoMotor = { lerPlano: async () => ({ tipo: "isenta" }) };

beforeAll(() => seedGov());
afterAll(() => pool.end());

async function novoUsuario(): Promise<string> {
  const id = randomUUID();
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@modelos.test`]);
  return id;
}

async function novaOrganizacao() {
  const org = randomUUID();
  const dono = await novoUsuario();
  const outroAdmin = await novoUsuario();
  const gerente = await novoUsuario();
  const atendente = await novoUsuario();
  await pool.query(
    "insert into organizations (id, slug, legal_name, display_name, created_by) values ($1, $2, 'Modelos', 'Modelos', $3)",
    [org, `modelos-${org}`, dono],
  );
  for (const [u, role] of [
    [dono, "admin"],
    [outroAdmin, "admin"],
    [gerente, "manager"],
    [atendente, "agent"],
  ] as const) {
    await pool.query("insert into user_organizations (user_id, organization_id, role, accepted_at) values ($1, $2, $3, now())", [u, org, role]);
  }
  return { org, dono, outroAdmin, gerente, atendente, ctx: { orgId: org, userId: dono } };
}

/**
 * Organização nova já nasce com o PISO do banco (triggers do INSERT): o funil
 * "Pedidos" com 8 etapas e 3 tipos de agendamento neutros. O que o modelo cria
 * ou desfaz é medido CONTRA esse piso, nunca contra zero.
 */
async function nomesDosFunis(org: string): Promise<string[]> {
  return (await pool.query("select name from crm_pipelines where organization_id=$1 order by position", [org])).rows.map((f) => f.name as string);
}

async function retrato(org: string) {
  const conta = async (sql: string) => Number((await pool.query(sql, [org])).rows[0].n);
  return {
    funis: await conta("select count(*) n from crm_pipelines where organization_id=$1"),
    etapas: await conta("select count(*) n from crm_stages where organization_id=$1"),
    respostas: await conta("select count(*) n from message_templates where organization_id=$1"),
    tipos: await conta("select count(*) n from calendar_event_types where organization_id=$1"),
    propostas: await conta("select count(*) n from proposal_templates where organization_id=$1"),
    fluxos: await conta("select count(*) n from followup_flow_pointers where organization_id=$1"),
    perfis: await conta("select count(*) n from equipe_pronta_perfis where organization_id=$1"),
    instalacoes: await conta("select count(*) n from pacote_instalacoes where organization_id=$1"),
    itens: await conta("select count(*) n from pacote_itens where organization_id=$1"),
    tags: await conta("select coalesce(jsonb_array_length(settings->'tags'), 0) n from organizations where id=$1"),
    carimbo: (await pool.query("select coalesce(max(atualizado_em)::text, '') c from pacote_itens where organization_id=$1", [org])).rows[0].c as string,
  };
}

const PEDIDO = { modo: "tela" as const, respostas: { servicos: "Visto D7, renovação e nacionalidade", consulta: "Só online" }, decisoes: {} };

describe("instalar um modelo", () => {
  it("cria funis, etapas, campos, tags, respostas, tipos, proposta e follow-ups em rascunho, na organização certa", async () => {
    const { org, ctx } = await novaOrganizacao();
    const doPiso = await nomesDosFunis(org);
    const r = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    expect(r.tipo).toBe("instalado");
    if (r.tipo !== "instalado") return;
    expect(r.estado).toBe("concluido");

    const funis = await pool.query("select id, name, settings from crm_pipelines where organization_id=$1 and not (name = any($2::text[])) order by position", [org, doPiso]);
    expect(funis.rows.map((f) => f.name)).toEqual(["Processos · Vendas", "Processos · Execução"]);
    expect(await nomesDosFunis(org)).toEqual(expect.arrayContaining(doPiso));
    const etapas = await pool.query("select name, is_won, is_lost from crm_stages where organization_id=$1 and pipeline_id=$2 order by position", [org, funis.rows[0].id]);
    expect(etapas.rows.map((e) => e.name)).toEqual(PACOTE_IMIGRACAO.funis[0]!.etapas.map((e) => e.nome));
    expect(etapas.rows.filter((e) => e.is_won)).toHaveLength(1);

    // O campo com "pede" ganha as opções da resposta; nunca opção inventada.
    const campos = funis.rows[0].settings.fields as Array<{ key: string; options?: Array<{ label: string }> }>;
    const tipo = campos.find((c) => c.key === "tipo_de_pedido")!;
    expect(tipo.options!.map((o) => o.label)).toEqual(["Visto D7", "renovação", "nacionalidade"]);

    const respostas = await pool.query("select shortcut, owner_user_id from message_templates where organization_id=$1", [org]);
    expect(respostas.rows.map((x) => x.shortcut).sort()).toEqual(PACOTE_IMIGRACAO.respostasRapidas.map((x) => x.atalho).sort());
    expect(respostas.rows.every((x) => x.owner_user_id === null)).toBe(true);

    // "Só online": o tipo presencial nasce desligado.
    const tipos = await pool.query("select name, is_active from calendar_event_types where organization_id=$1", [org]);
    expect(tipos.rows.find((t) => t.name === "Consulta presencial")!.is_active).toBe(false);
    expect(tipos.rows.find((t) => t.name === "Consulta de avaliação online")!.is_active).toBe(true);

    const fluxos = await pool.query("select status from followup_flow_pointers where organization_id=$1", [org]);
    expect(fluxos.rows).toHaveLength(PACOTE_IMIGRACAO.followups.length);
    expect(fluxos.rows.every((f) => f.status === "draft")).toBe(true);

    const perfil = await pool.query("select respostas, estado from equipe_pronta_perfis where organization_id=$1", [org]);
    expect(perfil.rows[0].respostas.negocio.tipo_de_negocio).toBe("imigracao");
    expect(perfil.rows[0].estado).toBe("rascunho");

    const inst = await lerInstalacaoViva(pool, org, "imigracao");
    const itens = [...(await lerItens(pool, org, inst!.id)).values()];
    expect(itens.filter((i) => i.peca === "modelosWhatsapp").every((i) => i.situacao === "rascunho")).toBe(true);
    expect(itens.filter((i) => i.peca === "metas" || i.peca === "automacoes").every((i) => i.situacao === "pulado")).toBe(true);
    expect(itens.some((i) => i.situacao === "falhou")).toBe(false);
  });

  it("⭐ instalar duas vezes: a segunda rodada dá zero escritas", async () => {
    const { org, ctx } = await novaOrganizacao();
    await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    const antes = await retrato(org);
    const r = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    expect(r).toMatchObject({ tipo: "instalado", escritas: 0, estado: "concluido" });
    expect(await retrato(org)).toEqual(antes);
  });
});

describe("⭐ nome repetido pergunta (D3)", () => {
  it("sem resposta nada é gravado; com 'usar o que já existe' nada duplica", async () => {
    const { org, ctx } = await novaOrganizacao();
    await pool.query("insert into crm_pipelines (organization_id, name, slug, is_default) values ($1, 'Processos · Vendas', 'meu-funil', false)", [org]);
    await pool.query(`update organizations set settings = jsonb_set(coalesce(settings,'{}'), '{tags}', '["familia"]') where id=$1`, [org]);
    const antes = await retrato(org);

    const r = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    expect(r.tipo).toBe("conflitos");
    if (r.tipo !== "conflitos") return;
    expect(r.conflitos.map((c) => c.decisao).sort()).toEqual(["funis:vendas", "tags:familia"]);
    expect(r.conflitos.every((c) => c.conflito?.sugestao === "usar_existente")).toBe(true);
    expect(await retrato(org)).toEqual(antes);

    const ok = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, { ...PEDIDO, decisoes: { "funis:vendas": "usar_existente", "tags:familia": "usar_existente" } }, PORTAS);
    expect(ok).toMatchObject({ tipo: "instalado", estado: "concluido" });
    const funis = await pool.query("select name from crm_pipelines where organization_id=$1 and name='Processos · Vendas'", [org]);
    expect(funis.rows).toHaveLength(1);
    const tags = await pool.query("select settings->'tags' t from organizations where id=$1", [org]);
    expect((tags.rows[0].t as unknown[]).filter((t) => t === "familia" || (t as { tag?: string }).tag === "familia")).toHaveLength(1);
    const inst = await lerInstalacaoViva(pool, org, "imigracao");
    const itens = await lerItens(pool, org, inst!.id);
    expect(itens.get("funis:vendas")!.situacao).toBe("reaproveitado");
    expect(itens.get("tags:familia")!.situacao).toBe("reaproveitado");
  });

  it("'criar com outro nome' cria ao lado sem mexer no que existe", async () => {
    const { org, ctx } = await novaOrganizacao();
    await pool.query("insert into crm_pipelines (organization_id, name, slug, is_default) values ($1, 'Processos · Vendas', 'meu-funil', false)", [org]);
    const r = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, { ...PEDIDO, decisoes: { "funis:vendas": "criar_com_sufixo" } }, PORTAS);
    expect(r).toMatchObject({ tipo: "instalado" });
    const nomes = (await pool.query("select name, slug from crm_pipelines where organization_id=$1 order by name", [org])).rows;
    expect(nomes.map((n) => n.name)).toContain("Processos · Vendas (modelo)");
    expect(nomes.find((n) => n.slug === "meu-funil")!.name).toBe("Processos · Vendas");
  });
});

describe("⭐ desfazer (D8)", () => {
  it("o modelo inteiro só pelo dono da conta, com a palavra; o que já era da empresa fica", async () => {
    const { org, ctx, outroAdmin } = await novaOrganizacao();
    await pool.query(`update organizations set settings = jsonb_set(coalesce(settings,'{}'), '{tags}', '["familia"]') where id=$1`, [org]);
    const piso = await retrato(org);
    const funisDoPiso = await nomesDosFunis(org);
    await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, { ...PEDIDO, decisoes: { "tags:familia": "usar_existente" } }, PORTAS);
    const instalado = await retrato(org);
    expect(instalado.funis).toBe(piso.funis + PACOTE_IMIGRACAO.funis.length);

    expect(await desfazerTudo(pool, { orgId: org, userId: outroAdmin }, PACOTE_IMIGRACAO, { palavra: "DESFAZER" })).toEqual({ tipo: "so_o_dono" });
    expect(await desfazerTudo(pool, ctx, PACOTE_IMIGRACAO, { palavra: "sim" })).toEqual({ tipo: "palavra_errada" });
    expect(await retrato(org)).toEqual(instalado);

    const r = await desfazerTudo(pool, ctx, PACOTE_IMIGRACAO, { palavra: "desfazer" });
    expect(r.tipo).toBe("desfeito");
    const depois = await retrato(org);
    expect(depois).toMatchObject({
      funis: piso.funis,
      etapas: piso.etapas,
      respostas: piso.respostas,
      tipos: piso.tipos,
      propostas: piso.propostas,
      fluxos: piso.fluxos,
    });
    expect(await nomesDosFunis(org)).toEqual(funisDoPiso);
    const tags = (await pool.query("select settings->'tags' t from organizations where id=$1", [org])).rows[0].t as unknown[];
    expect(tags).toEqual(["familia"]);
    expect(await lerInstalacaoViva(pool, org, "imigracao")).toBeNull();
  });

  it("um item sai com admin; editado à mão pede confirmação; reaproveitado nunca sai", async () => {
    const { org, ctx } = await novaOrganizacao();
    await pool.query(`update organizations set settings = jsonb_set(coalesce(settings,'{}'), '{tags}', '["familia"]') where id=$1`, [org]);
    await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, { ...PEDIDO, decisoes: { "tags:familia": "usar_existente" } }, PORTAS);
    const inst = await lerInstalacaoViva(pool, org, "imigracao");
    const itens = await lerItens(pool, org, inst!.id);

    const docs = itens.get("respostas:docs")!;
    await pool.query("update message_templates set body = 'Texto da empresa' where organization_id=$1 and id=$2", [org, docs.alvo_id]);
    expect((await desfazerItem(pool, org, PACOTE_IMIGRACAO, docs.id)).tipo).toBe("editado");
    expect((await pool.query("select 1 from message_templates where id=$1", [docs.alvo_id])).rows).toHaveLength(1);
    expect((await desfazerItem(pool, org, PACOTE_IMIGRACAO, docs.id, { confirmarEditado: true })).tipo).toBe("desfeito");
    expect((await pool.query("select 1 from message_templates where id=$1", [docs.alvo_id])).rows).toHaveLength(0);

    const taxas = itens.get("respostas:taxas")!;
    expect((await desfazerItem(pool, org, PACOTE_IMIGRACAO, taxas.id)).tipo).toBe("desfeito");

    expect(await desfazerItem(pool, org, PACOTE_IMIGRACAO, itens.get("tags:familia")!.id)).toEqual({ tipo: "nao_e_do_modelo", situacao: "reaproveitado" });
  });

  it("funil com negócio dentro é arquivado, nunca apagado", async () => {
    const { org, ctx } = await novaOrganizacao();
    await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    const inst = await lerInstalacaoViva(pool, org, "imigracao");
    const itens = await lerItens(pool, org, inst!.id);
    const funil = itens.get("funis:vendas")!;
    const etapa = itens.get("funis:vendas:novo-contato")!;
    const contato = randomUUID();
    await pool.query("insert into contacts (id, organization_id, display_name) values ($1, $2, 'Cliente')", [contato, org]);
    await pool.query("insert into crm_leads (organization_id, pipeline_id, stage_id, contact_id, title) values ($1, $2, $3, $4, 'Negócio')", [org, funil.alvo_id, etapa.alvo_id, contato]);

    const r = await desfazerItem(pool, org, PACOTE_IMIGRACAO, funil.id);
    expect(r.tipo).toBe("desfeito");
    const f = await pool.query("select is_archived from crm_pipelines where id=$1", [funil.alvo_id]);
    expect(f.rows[0].is_archived).toBe(true);
    expect((await pool.query("select count(*)::int n from crm_leads where organization_id=$1", [org])).rows[0].n).toBe(1);
  });
});

describe("⭐ versão nova só oferecida (D6)", () => {
  const v1: PacoteDeRamo = { ...PACOTE_IMIGRACAO, versao: 1 };
  const v2: PacoteDeRamo = {
    ...PACOTE_IMIGRACAO,
    versao: 2,
    respostasRapidas: PACOTE_IMIGRACAO.respostasRapidas.map((r) => (r.chave === "taxas" ? { ...r, texto: `${r.texto} (texto novo)` } : r)),
  };

  it("ler a diferença não muda nada; só o clique aplica, e o que a empresa editou fica", async () => {
    const { org, ctx } = await novaOrganizacao();
    await instalarPacote(pool, ctx, v1, PEDIDO, PORTAS);
    const inst = await lerInstalacaoViva(pool, org, "imigracao");
    const itens = await lerItens(pool, org, inst!.id);
    // A empresa editou a resposta /docs (que a v2 não muda) e a /taxas fica intacta.
    await pool.query("update message_templates set body='Meu texto' where id=$1", [itens.get("respostas:docs")!.alvo_id]);
    const antes = await retrato(org);

    const dif = await diferencaDaVersao(pool, org, v2);
    expect(dif).toMatchObject({ instalada: 1, disponivel: 2, oferecer: true });
    expect(dif!.itens).toEqual([expect.objectContaining({ chave: "taxas", mudanca: "mudou" })]);
    await previaDoPacote(pool, org, v2);
    expect(await retrato(org)).toEqual(antes);
    expect((await lerInstalacaoViva(pool, org, "imigracao"))!.versao).toBe(1);

    const r = await aplicarAtualizacao(pool, ctx, v2, { decisoes: {} }, PORTAS);
    expect(r).toMatchObject({ tipo: "instalado" });
    expect((await lerInstalacaoViva(pool, org, "imigracao"))!.versao).toBe(2);
    const taxas = await pool.query("select body from message_templates where id=$1", [itens.get("respostas:taxas")!.alvo_id]);
    expect(taxas.rows[0].body).toContain("(texto novo)");
    const docs = await pool.query("select body from message_templates where id=$1", [itens.get("respostas:docs")!.alvo_id]);
    expect(docs.rows[0].body).toBe("Meu texto");
    expect((await diferencaDaVersao(pool, org, v2))!.oferecer).toBe(false);
  });
});

describe("ajustar antes de instalar", () => {
  const v2: PacoteDeRamo = {
    ...PACOTE_IMIGRACAO,
    versao: 2,
    respostasRapidas: PACOTE_IMIGRACAO.respostasRapidas.map((r) => (r.chave === "taxas" ? { ...r, texto: `${r.texto} (texto novo)` } : r)),
  };

  it("instala o texto da pessoa, e o item já nasce dela: a versão nova não toca e desfazer pede confirmação", async () => {
    const { org, ctx } = await novaOrganizacao();
    const r = await instalarPacote(
      pool,
      ctx,
      { ...PACOTE_IMIGRACAO, versao: 1 },
      { ...PEDIDO, ajustes: { "respostas:taxas": { atalho: "/valores", texto: "Texto da empresa" } } },
      PORTAS,
    );
    expect(r).toMatchObject({ tipo: "instalado", estado: "concluido" });
    const inst = await lerInstalacaoViva(pool, org, "imigracao");
    const itens = await lerItens(pool, org, inst!.id);
    const taxas = itens.get("respostas:taxas")!;
    const linha = await pool.query("select shortcut, body from message_templates where organization_id=$1 and id=$2", [org, taxas.alvo_id]);
    expect(linha.rows[0]).toEqual({ shortcut: "/valores", body: "Texto da empresa" });

    const dif = await diferencaDaVersao(pool, org, v2);
    expect(dif!.itens).toEqual([expect.objectContaining({ chave: "taxas", mudanca: "editado" })]);
    await aplicarAtualizacao(pool, ctx, v2, { decisoes: {} }, PORTAS);
    const depois = await pool.query("select body from message_templates where id=$1", [taxas.alvo_id]);
    expect(depois.rows[0].body).toBe("Texto da empresa");

    expect((await desfazerItem(pool, org, v2, taxas.id)).tipo).toBe("editado");
  });

  it("atalho ajustado que coincide com um da empresa pergunta, como todo nome repetido (D3)", async () => {
    const { org, ctx } = await novaOrganizacao();
    await pool.query("insert into message_templates (organization_id, title, body, shortcut) values ($1, 'Valores', 'Meu texto', '/valores')", [org]);
    const antes = await retrato(org);
    const r = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, { ...PEDIDO, ajustes: { "respostas:taxas": { atalho: "/valores", texto: "Outro texto" } } }, PORTAS);
    expect(r.tipo).toBe("conflitos");
    if (r.tipo !== "conflitos") return;
    expect(r.conflitos.map((c) => c.decisao)).toEqual(["respostas:taxas"]);
    expect(await retrato(org)).toEqual(antes);
  });
});

describe("transação por peça", () => {
  it("a peça que falha não deixa linha; as outras instalam; retomar completa", async () => {
    const { org, ctx } = await novaOrganizacao();
    const piso = await retrato(org);
    const r = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, { ...PORTAS, falharNaPeca: "respostas" });
    expect(r).toMatchObject({ tipo: "instalado", estado: "parcial", pecasQueFalharam: ["respostas"] });
    const parcial = await retrato(org);
    expect(parcial.respostas).toBe(piso.respostas);
    expect(parcial.funis).toBe(piso.funis + 2);
    expect(parcial.tipos).toBe(piso.tipos + PACOTE_IMIGRACAO.tiposDeAgendamento.length);

    const retomada = await instalarPacote(pool, ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    expect(retomada).toMatchObject({ tipo: "instalado", estado: "concluido" });
    expect((await retrato(org)).respostas).toBe(piso.respostas + PACOTE_IMIGRACAO.respostasRapidas.length);
    expect((await retrato(org)).funis).toBe(piso.funis + 2);
  });
});

describe("RLS do registro", () => {
  it("gerente lê só a própria organização; atendente não lê; ninguém escreve pelo PostgREST", async () => {
    const a = await novaOrganizacao();
    const b = await novaOrganizacao();
    await instalarPacote(pool, a.ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);
    await instalarPacote(pool, b.ctx, PACOTE_IMIGRACAO, PEDIDO, PORTAS);

    expect(countAs(a.gerente, "select count(*) from public.pacote_instalacoes;")).toBe(1);
    expect(countAs(a.gerente, `select count(*) from public.pacote_instalacoes where organization_id='${b.org}';`)).toBe(0);
    expect(countAs(a.gerente, `select count(*) from public.pacote_itens where organization_id='${b.org}';`)).toBe(0);
    expect(countAs(a.gerente, `select count(*) from public.pacote_itens where organization_id='${a.org}';`)).toBeGreaterThan(0);
    expect(countAs(a.atendente, "select count(*) from public.pacote_instalacoes;")).toBe(0);

    let escreveu = 0;
    try {
      escreveu = writeCountAs(a.dono, `update public.pacote_instalacoes set estado='desfeito' where organization_id='${a.org}'`);
    } catch (err) {
      expect(String((err as { stderr?: string }).stderr ?? err)).toMatch(/permission denied/);
    }
    expect(escreveu).toBe(0);
  });
});
