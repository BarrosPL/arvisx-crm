/**
 * A mensagem que SAIU vira gatilho (`message.sent`, `message.outbound`) — e não
 * entra em laço.
 *
 * O defeito medido em produção: a regra "Pedro — mensagem enviada" estava
 * ativa e nunca rodou. Os dois tipos não estavam em
 * `ENTIDADE_ESPERADA_POR_GATILHO` (o motor não os assinava) e estavam na lista
 * de REGISTRO do banco (`fn_event_log_e_registro`), que faz a linha nascer
 * `done` — o dreno nunca a lia. Os dois lados são cobrados aqui:
 *
 *   1. o motor assina os dois tipos, com a entidade `message`;
 *   2. a ÚLTIMA definição de `fn_event_log_e_registro` (migration 9848) e o
 *      baseline não têm mais os dois tipos, e o deploy aplica a 9848;
 *   3. a regra "mensagem enviada → enviar mensagem" é recusada (laço): a linha
 *      que a ação grava emitiria o próprio gatilho, e o evento do banco nasce
 *      sem a marca de anti-laço do motor. `call_webhook` (o caso do agente
 *      externo) passa.
 *
 * SABOTAGEM: tirar `"message.sent"` do mapa derruba o caso 1; devolver
 * `'message.outbound'` à lista da 9848 derruba o caso 2; tirar
 * `send_whatsapp_message` de `ACOES_QUE_ENVIAM_MENSAGEM` derruba o caso 3.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { automationRulesHandler } from "@/lib/automation/engine.handler";
import {
  ACOES_QUE_ENVIAM_MENSAGEM,
  ENTIDADE_ESPERADA_POR_GATILHO,
  GATILHOS_DA_MENSAGEM_ENVIADA,
  MENSAGEM_DO_LACO_DE_LEAD,
  MENSAGEM_DO_LACO_DE_MENSAGEM,
  TRIGGER_EVENTS,
  acoesQueFechamLaco,
  createAutomationRuleSchema,
  mensagemDoLaco,
} from "@/lib/schemas/webhooks";

const RAIZ = join(__dirname, "..", "..");
const UUID = "11111111-1111-4111-8111-111111111111";

function listaDeRegistro(sql: string): string[] {
  const m = /create or replace function public\.fn_event_log_e_registro[\s\S]*?array\[([\s\S]*?)\]::text\[\]/.exec(sql);
  if (!m?.[1]) return [];
  return [...m[1].replace(/--[^\n]*/g, "").matchAll(/'([^']+)'/g)].map((x) => x[1] ?? "");
}

describe("a mensagem enviada é gatilho de automação", () => {
  it("o motor assina message.sent e message.outbound, com a entidade da mensagem", () => {
    for (const gatilho of GATILHOS_DA_MENSAGEM_ENVIADA) {
      expect(ENTIDADE_ESPERADA_POR_GATILHO[gatilho], gatilho).toBe("message");
      expect(TRIGGER_EVENTS, gatilho).toContain(gatilho);
      expect(automationRulesHandler.events, gatilho).toContain(gatilho);
    }
  });

  it("a última definição da lista de registro (9848) e o baseline não fecham mais os dois tipos", () => {
    const dir = join(RAIZ, "supabase", "migrations");
    const comDefinicao = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .filter((f) => listaDeRegistro(readFileSync(join(dir, f), "utf8")).length > 0);
    const ultima = comDefinicao[comDefinicao.length - 1] ?? "";
    expect(ultima).toBe("20261215210000_9848_mensagem_enviada_vira_gatilho.sql");

    const daMigration = listaDeRegistro(readFileSync(join(dir, ultima), "utf8"));
    const doBaseline = listaDeRegistro(readFileSync(join(RAIZ, "supabase", "baseline.sql"), "utf8"));
    for (const lista of [daMigration, doBaseline]) {
      expect(lista).not.toContain("message.sent");
      expect(lista).not.toContain("message.outbound");
      // `message.sending` continua registro: não é gatilho.
      expect(lista).toContain("message.sending");
    }
    expect(doBaseline).toEqual(daMigration);

    const doDeploy = readFileSync(join(RAIZ, "deploy", "arvisx", "crm", "migracoes-pos-baseline.txt"), "utf8");
    expect(doDeploy).toContain(ultima);
  });
});

describe("a mensagem enviada não responde a si mesma", () => {
  it("toda ação que grava mensagem de saída fecha laço nos dois gatilhos", () => {
    for (const gatilho of GATILHOS_DA_MENSAGEM_ENVIADA) {
      for (const tipo of ACOES_QUE_ENVIAM_MENSAGEM) {
        expect(acoesQueFechamLaco(gatilho, [{ type: tipo }]), `${gatilho} → ${tipo}`).toEqual([tipo]);
      }
      // O agente externo (webhook) e o aviso à equipe não gravam linha em `messages`.
      expect(acoesQueFechamLaco(gatilho, [{ type: "call_webhook" }, { type: "notify_team" }])).toEqual([]);
      // Fora destes gatilhos, enviar mensagem continua livre.
      expect(acoesQueFechamLaco("message.received", [{ type: "send_whatsapp_message" }])).toEqual([]);
    }
  });

  it("o envio escondido dentro de ai_decide também é visto", () => {
    const decide = {
      type: "ai_decide",
      config: { opcoes: [{ acao: { type: "send_ai_message" } }, { acao: { type: "add_tag" } }] },
    };
    expect(acoesQueFechamLaco("message.outbound", [decide])).toEqual(["send_ai_message"]);
  });

  it("a porta recusa a regra com o texto da mensagem, e aceita o webhook", () => {
    const recusada = createAutomationRuleSchema.safeParse({
      name: "Eco",
      trigger_event: "message.sent",
      conditions: [],
      actions: [{ type: "send_whatsapp_message", config: { channel_session_id: UUID, template: "Oi!" } }],
    });
    expect(recusada.success).toBe(false);
    expect(recusada.error?.issues.map((i) => i.message)).toContain(MENSAGEM_DO_LACO_DE_MENSAGEM);

    const aceita = createAutomationRuleSchema.safeParse({
      name: "Agente externo acompanha o que saiu",
      trigger_event: "message.outbound",
      conditions: [{ field: "event.channel_session_id", op: "eq", value: UUID }],
      actions: [{ type: "call_webhook", config: { url: "https://example.com/hook" } }],
    });
    expect(aceita.success, JSON.stringify(aceita.error?.issues)).toBe(true);
  });

  it("cada gatilho mostra o texto do próprio laço", () => {
    expect(mensagemDoLaco("message.sent")).toBe(MENSAGEM_DO_LACO_DE_MENSAGEM);
    expect(mensagemDoLaco("message.outbound")).toBe(MENSAGEM_DO_LACO_DE_MENSAGEM);
    expect(mensagemDoLaco("lead.won")).toBe(MENSAGEM_DO_LACO_DE_LEAD);
    expect(mensagemDoLaco(undefined)).toBe(MENSAGEM_DO_LACO_DE_LEAD);
  });
});
