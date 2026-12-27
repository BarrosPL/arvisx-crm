/**
 * A LINHA QUE O VIX NÃO CRUZA: nada cujo efeito chegue ao cliente final.
 *
 * Decisão do dono (21/12/2026). Mede a trava em código (`lib/assistente/cliente-final.ts`,
 * aplicada no executor), a cerca sobre o catálogo inteiro e o prompt. As exceções são
 * LIGAR quem fala com o cliente, só com cartão reforçado (nível `sensivel`):
 * `agente_publicar` (21/12/2026) e, por DECISÃO DO DONO DE 25/12/2026 (Fase 1 do Vix,
 * item 5), `agente_voltar_versao`, `equipe_ativar_para_todos` e `automacao_ligar`.
 * Antes desta decisão este teste tratava as três como proibidas; o que segue proibido
 * sem exceção é MANDAR: mensagem, agendamento e proposta ao cliente final.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})), isServiceRoleConfigured: () => true }));

const { CATALOGO } = await import("@/lib/assistente/capacidades");
const {
  FERRAMENTAS_QUE_ALCANCAM_O_CLIENTE_FINAL,
  alcancaClienteFinal,
  recusadaPorAlcancarClienteFinal,
  rotaAlcancaClienteFinal,
} = await import("@/lib/assistente/cliente-final");
const { capacidadesOferecidas, proporEscrita } = await import("@/lib/assistente/executor");
const { FERRAMENTAS_MCP_FORA_DO_VIX } = await import("@/lib/assistente/proibidas");
const { montarPrompt } = await import("@/lib/assistente/prompt");
const { capacidade } = await import("@/lib/assistente/tipos");
import type { DependenciasDoExecutor } from "@/lib/assistente/executor";
import type { Capacidade, ContextoDoAssistente } from "@/lib/assistente/tipos";

const preparar = vi.fn(async () => ({ resumo: "x", itens: [{ id: "1", rotulo: "x" }] }));
const executar = vi.fn(async () => ({ feito: true }));

const base = {
  descricao: "capacidade de teste para a régua do cliente final",
  nivel: "escrever" as const,
  papelMinimo: "agent" as const,
  entrada: z.object({}),
  temInverso: false as const,
  teste: "x",
  origem: { tipo: "tela" as const, handler: "x" },
  preparar,
  executar,
};

const marcarHorario = capacidade({ ...base, nome: "teste_marcar", rotaDaTela: { caminho: "/api/v1/agenda/agendamentos", metodo: "POST" } });
const mandarMensagem = capacidade({ ...base, nome: "teste_mandar", rotaDaTela: { caminho: "/api/v1/conversations/abc/messages", metodo: "POST" } });
const declaraSemSerExcecao = capacidade({ ...base, nome: "teste_liga", rotaDaTela: null, alcanceNoClienteFinal: "liga_agente" });
const publicarSemReforco = capacidade({ ...base, nome: "agente_publicar", rotaDaTela: null, alcanceNoClienteFinal: "liga_agente" });
const configurarTipo = capacidade({ ...base, nome: "teste_tipo", rotaDaTela: { caminho: "/api/v1/agenda/tipos", metodo: "POST" } });

const ctx: ContextoDoAssistente = {
  orgId: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  papel: "admin",
  idioma: "pt-BR",
  requestId: "r",
  db: {} as never,
};

function deps(catalogo: Capacidade[]): DependenciasDoExecutor {
  return {
    catalogo,
    foraDoPlano: async () => false,
    modulosLigados: [],
    capacidadesDaEmpresa: [],
    escritasLigadas: true,
    limiteDeLote: 5,
    auditar: () => undefined,
    gravarCartao: async () => "cartao",
  };
}

beforeEach(() => vi.clearAllMocks());

describe("a régua", () => {
  it.each([
    ["/api/v1/agenda/agendamentos", "POST"],
    ["/api/v1/agenda/agendamentos/abc", "PATCH"],
    ["/api/v1/agenda/agendamentos/abc", "DELETE"],
    ["/api/v1/messages", "POST"],
    ["/api/v1/conversations/abc/messages", "POST"],
    ["/api/v1/conversations/abc/reactivate-bot", "POST"],
    ["/api/v1/proposals/abc/send", "POST"],
    ["/api/v1/campaigns", "POST"],
    ["/api/v1/campaigns/abc/disparar", "POST"],
    ["/api/v1/cadencias/abc/inscricoes", "POST"],
    ["/api/v1/ai/followups/enrollments", "POST"],
    ["/api/v1/ai/followup-flows/abc/publish", "POST"],
    ["/api/v1/automation-rules/runs/abc/resend", "POST"],
    ["/api/v1/social-comments/sugestoes/abc/aprovar", "POST"],
    ["/api/v1/ai/agents/abc/publish", "POST"],
  ])("%s %s alcança o cliente final", (caminho, metodo) => {
    expect(rotaAlcancaClienteFinal(caminho, metodo)).toBe(true);
  });

  it.each([
    ["/api/v1/agenda/agendamentos", "GET"],
    ["/api/v1/agenda/tipos", "POST"],
    ["/api/v1/agenda/configuracao", "PATCH"],
    ["/api/v1/pipelines", "POST"],
    ["/api/v1/message-templates", "POST"],
    ["/api/v1/tags/vocabulario", "POST"],
    ["/api/v1/ai/agents", "POST"],
  ])("%s %s é configuração interna", (caminho, metodo) => {
    expect(rotaAlcancaClienteFinal(caminho, metodo)).toBe(false);
  });

  it("toda ferramenta MCP que envia está na lista (inclusive as que já eram proibidas)", () => {
    for (const n of ["crm_send_whatsapp_message", "crm_start_conversation_and_send", "crm_send_proposal", "crm_reply_comment"]) {
      expect(FERRAMENTAS_MCP_FORA_DO_VIX as readonly string[]).toContain(n);
      expect(FERRAMENTAS_QUE_ALCANCAM_O_CLIENTE_FINAL as readonly string[]).toContain(n);
    }
    for (const n of ["crm_book_appointment", "crm_reschedule_appointment", "crm_cancel_appointment", "crm_schedule_followup"]) {
      expect(FERRAMENTAS_QUE_ALCANCAM_O_CLIENTE_FINAL as readonly string[]).toContain(n);
    }
  });

  it("a exceção vale só pelo nome E com cartão reforçado", () => {
    expect(recusadaPorAlcancarClienteFinal(declaraSemSerExcecao)).toBe(true);
    expect(recusadaPorAlcancarClienteFinal(publicarSemReforco)).toBe(true);
    expect(recusadaPorAlcancarClienteFinal({ ...publicarSemReforco, nivel: "sensivel" })).toBe(false);
    expect(recusadaPorAlcancarClienteFinal(configurarTipo)).toBe(false);
  });

  it("decisão do dono de 25/12/2026: ligar automação, ativar a equipe e voltar versão passam SÓ reforçados e com o alcance certo", () => {
    const ligar = capacidade({ ...base, nome: "automacao_ligar", rotaDaTela: null, alcanceNoClienteFinal: "liga_automacao" });
    expect(recusadaPorAlcancarClienteFinal(ligar)).toBe(true);
    expect(recusadaPorAlcancarClienteFinal({ ...ligar, nivel: "sensivel" })).toBe(false);
    // O alcance errado não libera: automação declarando que liga agente.
    expect(recusadaPorAlcancarClienteFinal({ ...ligar, nivel: "sensivel", alcanceNoClienteFinal: "liga_agente" })).toBe(true);
    for (const nome of ["equipe_ativar_para_todos", "agente_voltar_versao"]) {
      const c = capacidade({ ...base, nome, nivel: "sensivel", rotaDaTela: null, alcanceNoClienteFinal: "liga_agente" });
      expect(recusadaPorAlcancarClienteFinal(c), nome).toBe(false);
    }
    // Mandar continua proibido mesmo reforçado.
    expect(recusadaPorAlcancarClienteFinal({ ...marcarHorario, nivel: "sensivel" })).toBe(true);
    expect(recusadaPorAlcancarClienteFinal({ ...mandarMensagem, nivel: "sensivel" })).toBe(true);
  });
});

describe("a cerca sobre o catálogo", () => {
  it("nenhuma capacidade do catálogo alcança o cliente final, fora as que LIGAM (decisão de 25/12/2026) com cartão reforçado", () => {
    const LIGAM = ["agente_publicar", "agente_voltar_versao", "equipe_ativar_para_todos", "automacao_ligar"];
    const alcancam = CATALOGO.filter((c) => alcancaClienteFinal(c));
    expect(alcancam.map((c) => c.nome).sort()).toEqual([...LIGAM].sort());
    for (const c of alcancam) {
      expect(LIGAM, `${c.nome} alcança o cliente final`).toContain(c.nome);
      expect(c.nivel, `${c.nome}: ligar exige a palavra digitada`).toBe("sensivel");
    }
    expect(CATALOGO.filter((c) => recusadaPorAlcancarClienteFinal(c)).map((c) => c.nome)).toEqual([]);
  });
});

describe("o executor recusa antes de qualquer efeito", () => {
  it.each([
    ["marcar horário", marcarHorario],
    ["mandar mensagem", mandarMensagem],
    ["declarar alcance sem ser a exceção", declaraSemSerExcecao],
    ["publicar sem cartão reforçado", publicarSemReforco],
  ])("%s: recusa com motivo próprio, sem montar cartão", async (_n, cap) => {
    const r = await proporEscrita(cap.nome, {}, "conversa", ctx, deps([cap]));
    expect(r).toEqual({ ok: false, motivo: "alcanca_cliente_final" });
    expect(preparar).not.toHaveBeenCalled();
    expect(executar).not.toHaveBeenCalled();
  });

  it("e nem oferece a ferramenta ao modelo", async () => {
    const oferecidas = await capacidadesOferecidas(ctx, deps([marcarHorario, mandarMensagem, configurarTipo]), "consultor");
    expect(oferecidas.map((c) => c.nome)).toEqual(["teste_tipo"]);
  });

  it("configuração interna segue para o cartão (controle positivo)", async () => {
    const r = await proporEscrita("teste_tipo", {}, "conversa", ctx, deps([configurarTipo]));
    expect(r.ok).toBe(true);
  });
});

describe("o prompt", () => {
  const dados = { papel: "admin" as const, idioma: "pt-BR" as never, nomeDoUsuario: null, telaAtual: null };

  it("ensina a linha e o caminho no lugar, mesmo para quem só consulta", () => {
    const p = montarPrompt({ ...dados, podePropor: false });
    expect(p).toMatch(/A LINHA QUE VOCÊ NÃO CRUZA/);
    expect(p).toMatch(/NUNCA faz nada cujo efeito chegue ao cliente final/);
    expect(p).toMatch(/agente de IA do plano/);
    expect(p).not.toMatch(/ÚNICA exceção/);
  });

  it("a exceção da publicação só aparece para quem pode propor", () => {
    expect(montarPrompt({ ...dados, podePropor: true })).toMatch(/Publicar um agente de IA é a ÚNICA exceção/);
  });
});
