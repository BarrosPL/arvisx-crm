/**
 * As três capacidades próprias que não leem o banco com a sessão: ajuda, guia
 * de telas e plano. (As que leem o banco são medidas com PostgREST real em
 * `tests/invariants/assistente-proprias-isolamento.test.ts`.)
 *
 * O que importa aqui: o guia de telas nunca devolve endereço que não esteja no
 * catálogo de navegação nem tela que a pessoa não alcança, e a ajuda sai da
 * base do treinamento, sem texto próprio.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { telaForaDoPlano } from "@/lib/cobranca/trava-do-plano";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { NAV_CATALOG, type NavMetadata } from "@/lib/navigation/catalogo";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";

import type { Capacidade, ContextoDoAssistente, PapelHumano } from "../tipos";

vi.mock("@/lib/cobranca/trava-do-plano", () => ({ telaForaDoPlano: vi.fn(async () => false) }));
vi.mock("@/lib/instalacao/modulos", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  modulosLigados: vi.fn(async () => []),
}));
vi.mock("@/lib/organizacao/capacidades", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  capacidadesDaOrganizacao: vi.fn(async () => []),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})) }));

const { CAPACIDADES_PROPRIAS } = await import("./proprias");

const ORG = "11111111-1111-4111-8111-111111111111";
const cap = (nome: string): Capacidade => {
  const achada = CAPACIDADES_PROPRIAS.find((c) => c.nome === nome);
  if (!achada) throw new Error(`capacidade ${nome} não existe`);
  return achada;
};
const ctx = (papel: PapelHumano = "viewer"): ContextoDoAssistente => ({
  orgId: ORG,
  userId: "22222222-2222-4222-8222-222222222222",
  papel,
  idioma: "pt-BR",
  requestId: "req",
  db: {} as never,
});

const DESTINOS = NAV_CATALOG as readonly NavMetadata[];

beforeEach(() => {
  vi.mocked(telaForaDoPlano).mockResolvedValue(false);
  vi.mocked(modulosLigados).mockResolvedValue([]);
  vi.mocked(capacidadesDaOrganizacao).mockResolvedValue([]);
});

describe("ajuda_buscar", () => {
  type Retorno = {
    licoes: { licao: string; tela_no_menu: string; passos: { passo: string; o_que_fazer: string }[] }[];
  };
  const buscarAjuda = (consulta: string) =>
    cap("ajuda_buscar").executar({ consulta } as never, ctx()) as Promise<Retorno>;

  it("devolve o passo a passo da lição, com o nome do menu e não o endereço", async () => {
    const r = await buscarAjuda("credenciais");
    expect(r.licoes.length).toBeGreaterThan(0);
    expect(r.licoes.length).toBeLessThanOrEqual(4);
    for (const l of r.licoes) {
      expect(l.passos.length).toBeGreaterThan(0);
      expect(l.tela_no_menu.startsWith("/")).toBe(false);
    }
  });

  it("nada do que volta para o modelo é endereço de tela ou link", async () => {
    const r = await buscarAjuda("agente");
    expect(JSON.stringify(r)).not.toMatch(/\/app\//);
  });

  it("pergunta com a palavra do cliente acha a lição do produto", async () => {
    const r = await buscarAjuda("como mudo minha consulta de presencial para online");
    expect(r.licoes.map((l) => l.licao)).toContain("Criar um tipo de agendamento");
  });

  it("a tela atual do painel chega à busca e põe a lição da tela na frente", async () => {
    const naTela = (await cap("ajuda_buscar").executar(
      { consulta: "lembrete" } as never,
      { ...ctx(), telaAtual: "/app/settings/tenant/agenda" },
    )) as Retorno;
    expect(naTela.licoes[0]!.tela_no_menu).toBe("Tipos de agendamento");
    expect(naTela.licoes.length).toBeLessThanOrEqual(4);
  });

  it("busca sem resultado devolve lista vazia, não inventa", async () => {
    const r = await buscarAjuda("zzqqxxyy inexistente");
    expect(r.licoes).toEqual([]);
  });
});

describe("telas_apontar", () => {
  const apontar = (href: string, papel: PapelHumano = "viewer") =>
    cap("telas_apontar").executar({ href } as never, ctx(papel)) as Promise<Record<string, unknown>>;

  it("acha a tela pelo NOME do menu, sem acento e sem diferenciar maiúsculas", async () => {
    const r = (await cap("telas_apontar").executar({ nome: "conexoes" } as never, ctx("admin"))) as Record<string, unknown>;
    expect(r).toMatchObject({ existe: true, pode_abrir: true, nome: "Conexões" });
  });

  it("nome que não existe: devolve nomes parecidos, não inventa tela", async () => {
    const r = (await cap("telas_apontar").executar({ nome: "Conexões secretas do sistema" } as never, ctx("admin"))) as Record<string, unknown>;
    expect(r.existe === false || r.pode_abrir !== undefined).toBe(true);
    const nada = (await cap("telas_apontar").executar({ nome: "zzqqxx" } as never, ctx("admin"))) as Record<string, unknown>;
    expect(nada).toEqual({ existe: false, motivo: "tela_desconhecida" });
  });

  it("tela do catálogo que a pessoa alcança: devolve o endereço do catálogo", async () => {
    const r = await apontar("/app/inbox");
    expect(r).toMatchObject({ existe: true, pode_abrir: true, abrir: "/app/inbox" });
  });

  it.each([
    "/app/nao-existe",
    "/app/inbox/../../admin",
    "/app/ai/credentials?next=https://evil.example",
    "/app//evil.example",
  ])("endereço fora do catálogo (%s): não devolve nada para abrir", async (href) => {
    const r = await apontar(href, "admin");
    expect(r).toEqual({ existe: false, motivo: "tela_desconhecida" });
  });

  it("o schema recusa endereço que não começa em /app (site de fora, painel da plataforma)", () => {
    const entrada = cap("telas_apontar").entrada;
    for (const href of ["https://evil.example/app", "/admin/sistema", "javascript:alert(1)", "//evil.example"]) {
      expect(entrada.safeParse({ href }).success, href).toBe(false);
    }
  });

  it("tela acima do papel: diz que existe e não devolve endereço para abrir", async () => {
    const restrita = DESTINOS.find((d) => d.minRole === "admin" && !d.modulo && !d.capacidade);
    expect(restrita, "o catálogo precisa ter ao menos uma tela só de administrador").toBeDefined();
    const r = await apontar(restrita!.href, "agent");
    expect(r).toMatchObject({ existe: true, pode_abrir: false, motivo: "papel_insuficiente" });
    expect(r.abrir).toBeUndefined();
    expect((await apontar(restrita!.href, "admin")).pode_abrir).toBe(true);
  });

  it("tela de módulo desligado na instalação: não abre; ligado, abre", async () => {
    const deModulo = DESTINOS.find((d) => d.modulo && !d.capacidade);
    expect(deModulo).toBeDefined();
    expect(await apontar(deModulo!.href, "admin")).toMatchObject({ pode_abrir: false, motivo: "recurso_desligado" });
    vi.mocked(modulosLigados).mockResolvedValue([deModulo!.modulo!]);
    expect((await apontar(deModulo!.href, "admin")).pode_abrir).toBe(true);
  });

  it("tela fora do plano: explica e aponta só a tela de 'fora do plano'", async () => {
    vi.mocked(telaForaDoPlano).mockResolvedValue(true);
    const r = await apontar("/app/inbox");
    expect(r).toMatchObject({ existe: true, pode_abrir: false, motivo: "fora_do_plano", abrir: "/app/fora-do-plano" });
    expect(telaForaDoPlano).toHaveBeenCalledWith(ORG, "/app/inbox");
  });
});

describe("metricas_*: os números da tela, sem conta refeita", () => {
  const comBanco = (resposta: { data: unknown; error: { message: string } | null }) => {
    const rpc = vi.fn(async () => resposta);
    return { rpc, ctx: { ...ctx("agent"), db: { rpc } as never } };
  };

  it("atendentes: chama a MESMA função do banco, com a empresa da sessão e sem filtro de dono, e devolve os números como vieram", async () => {
    const { rpc, ctx: c } = comBanco({
      data: {
        funnel: [{ stage_id: "e1", stage_name: "Novo", position: 1, count: 7 }],
        attendants: [
          { user_id: "u1", won: 3, lost: 1, conversations_handled: 20, avg_first_response_seconds: 90, median_first_response_seconds: null },
        ],
      },
      error: null,
    });
    const r = (await cap("metricas_atendentes").executar({ dias: 7 } as never, c)) as Record<string, unknown>;
    expect(rpc).toHaveBeenCalledWith("fn_attendant_metrics", expect.objectContaining({ p_org: ORG, p_owner: null }));
    expect(r.janela_em_dias).toBe(7);
    expect(r.funil).toEqual([{ etapa: "Novo", posicao: 1, negocios: 7 }]);
    expect(r.atendentes).toEqual([
      { user_id: "u1", ganhos: 3, perdidos: 1, conversas_atendidas: 20, primeira_resposta_media_s: 90, primeira_resposta_mediana_s: null },
    ]);
  });

  it("canais: 'não medido' continua null (nunca vira 0) e o que não respondeu aparece à parte", async () => {
    const { rpc, ctx: c } = comBanco({
      data: {
        channels: [
          { channel_session_id: "s1", channel_name: " ", channel: "whatsapp", is_archived: false, conversations_handled: 4, avg_first_response_seconds: null, sem_resposta: 4 },
        ],
      },
      error: null,
    });
    const r = (await cap("metricas_canais").executar({} as never, c)) as { janela_em_dias: number; canais: Record<string, unknown>[] };
    expect(rpc).toHaveBeenCalledWith("fn_channel_metrics", expect.objectContaining({ p_org: ORG, p_owner: null }));
    expect(r.janela_em_dias).toBe(30);
    expect(r.canais[0]).toMatchObject({ nome: null, primeira_resposta_media_s: null, conversas_sem_resposta: 4 });
  });

  it("erro do banco não vaza a mensagem crua", async () => {
    const { ctx: c } = comBanco({ data: null, error: { message: "permission denied for table x" } });
    await expect(cap("metricas_atendentes").executar({} as never, c)).rejects.toThrow("não consegui ler as métricas agora");
  });

  it("janela de mais de 90 dias é recusada pelo esquema", () => {
    expect(cap("metricas_canais").entrada.safeParse({ dias: 91 }).success).toBe(false);
    expect(cap("metricas_atendentes").entrada.safeParse({ dias: 0 }).success).toBe(false);
  });
});

describe("telas_apontar: o botão que o painel acende", () => {
  const apontar = (entrada: Record<string, unknown>, papel: PapelHumano = "admin") =>
    cap("telas_apontar").executar(entrada as never, ctx(papel)) as Promise<Record<string, unknown>>;

  it("devolve o botão só se ele estiver na lista fechada da tela, e lista os que podem ser mostrados", async () => {
    const r = await apontar({ href: "/app/contacts", botao: "importar csv" });
    expect(r.botao).toBe("Importar CSV");
    expect(r.botoes_da_tela).toEqual(["Novo contato", "Importar CSV"]);
  });

  it("botão inventado não vira anel: a resposta marca botao_desconhecido e não traz botao", async () => {
    const r = await apontar({ href: "/app/contacts", botao: "Apagar todos os contatos" });
    expect(r.botao).toBeUndefined();
    expect(r.botao_desconhecido).toBe(true);
    expect(r.pode_abrir).toBe(true);
  });

  it("botão de outra tela não é aceito nesta", async () => {
    const r = await apontar({ href: "/app/contacts", botao: "Novo funil" });
    expect(r.botao).toBeUndefined();
  });

  it("quem não pode abrir a tela não recebe botão nenhum", async () => {
    const r = await apontar({ href: "/app/ai/equipe-pronta", botao: "Instalar a equipe" }, "viewer");
    expect(r.pode_abrir).toBe(false);
    expect(r.botao).toBeUndefined();
    expect(r.botoes_da_tela).toBeUndefined();
  });
});

describe("configuracao_plano", () => {
  it("pergunta pelo plano com a organização do CONTEXTO e lista o que está fora", async () => {
    vi.mocked(telaForaDoPlano).mockImplementation(async (_org, destino) => destino === "/app/products");
    const r = (await cap("configuracao_plano").executar({} as never, ctx())) as {
      fora_do_plano: { tela: string }[];
      tudo_liberado: boolean;
    };
    expect(r.tudo_liberado).toBe(false);
    expect(r.fora_do_plano.map((f) => f.tela)).toEqual(["/app/products"]);
    for (const chamada of vi.mocked(telaForaDoPlano).mock.calls) expect(chamada[0]).toBe(ORG);
  });
});
