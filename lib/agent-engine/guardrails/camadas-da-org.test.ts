/**
 * O PADRÃO DO AMBIENTE que as telas dizem é o que o worker faz.
 *
 * A tela de Segurança (e o cartão do Jev, que depende da camada anti-manipulação)
 * rodam no servidor web; quem roda a camada é o worker, a partir de
 * `turnKnobsFromEnv`. Os dois lados eram escritos à mão, e discordavam: a tela
 * dizia "Desligada" sem `JAILBREAK_CLASSIFIER_MODEL`, e o worker rodava a
 * camada — o knob existe sempre. Aqui os dois são comparados, sem número fixo.
 */
import { describe, expect, it } from "vitest";

import { loadEnv, type Env } from "../env";
import { turnKnobsFromEnv } from "../agent/turn-knobs";
import { carregarComportamento, esquecerComportamento } from "../../instalacao/comportamento";

import { camadaLigada, camadasEfetivas, escolhaDasLinhas, padraoDasCamadasNoAmbiente } from "./camadas-da-org";

/** Como o turno decide a camada sem escolha da organização (`inbound-turn.ts`). */
const oWorkerRodaAManipulacao = (env: Partial<Env>) =>
  camadaLigada(null, turnKnobsFromEnv(env as Env).jailbreak !== undefined);

/** O mínimo para o `loadEnv` do worker aceitar o ambiente. */
const OBRIGATORIAS: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  SUPABASE_DB_URL: "postgresql://u:p@localhost:5432/db",
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-key",
};

/**
 * A promessa semântica sem escolha da organização, como o worker decide: o `.env`
 * passa pelo `loadEnv` DE VERDADE (vazio = ausente; ausente = `true`) e o knob lê a
 * escolha da instalação antes (`inbound-turn.ts`, `camadaLigada(null, knob)`).
 */
const oWorkerRodaAPromessa = (bruto: Record<string, string | undefined>) =>
  camadaLigada(null, turnKnobsFromEnv(loadEnv({ ...OBRIGATORIAS, ...bruto })).promiseSemantic?.enabled === true);

describe("padrão das camadas fora do worker", () => {
  it.each([
    ["sem JAILBREAK_CLASSIFIER_MODEL", {}],
    ["com JAILBREAK_CLASSIFIER_MODEL", { JAILBREAK_CLASSIFIER_MODEL: "anthropic/claude-haiku-4-5" }],
  ])("a manipulação, %s: a tela diz o que o worker faz", (_caso, env) => {
    expect(padraoDasCamadasNoAmbiente(env).jailbreak).toBe(oWorkerRodaAManipulacao(env));
  });

  it("a escolha da organização vence o padrão, e camada desconhecida é ignorada", () => {
    const linhas = [
      { layer: "jailbreak", enabled: false },
      { layer: "camada_de_uma_versao_futura", enabled: true },
    ];
    expect(escolhaDasLinhas(linhas)).toEqual({
      promessa_semantica: null,
      jailbreak: false,
      afirmacao_clinica: null,
    });
    expect(
      camadasEfetivas(linhas, { promessa_semantica: true, jailbreak: true, afirmacao_clinica: false }),
    ).toEqual({
      promessa_semantica: true,
      jailbreak: false,
      afirmacao_clinica: false,
    });
    expect(
      camadasEfetivas([], { promessa_semantica: false, jailbreak: true, afirmacao_clinica: false }),
    ).toEqual({
      promessa_semantica: false,
      jailbreak: true,
      afirmacao_clinica: false,
    });
  });

  // Teste da conta modelo (24/12/2026): a tela do agente dizia "Desligada — vem da
  // configuração do servidor" e o traço mostrava `semantic_promise` barrando de 1 a 5
  // rascunhos por turno. Com a variável vazia, o worker liga a camada (zod `default('true')`,
  // `loadEnv` trata vazio como ausente) e a tela lia `=== 'true'`. A tela tem de dizer o
  // que o worker faz — inclusive a escolha salva pela instalação, que o worker lê antes.
  it.each([
    ["sem a variável", {}],
    ["com a variável vazia (o .env.example)", { PROMISE_SEMANTIC_ENABLED: "" }],
    ["com true", { PROMISE_SEMANTIC_ENABLED: "true" }],
    ["com false", { PROMISE_SEMANTIC_ENABLED: "false" }],
  ])("a promessa semântica, %s: a tela diz o que o worker faz", (_caso, bruto) => {
    esquecerComportamento();
    expect(padraoDasCamadasNoAmbiente(bruto).promessa_semantica).toBe(oWorkerRodaAPromessa(bruto));
  });

  it.each([true, false])(
    "a promessa semântica: a escolha da instalação (%s) vence o .env, na tela e no worker",
    async (daInstalacao) => {
      esquecerComportamento();
      await carregarComportamento(async () => ({ promessa_semantica: daInstalacao }), {
        orcamento_de_ia: "on",
        exigir_assinatura_no_webhook: false,
        divulgacao_de_pagamento: "inject",
        promessa_semantica: !daInstalacao,
      });
      for (const bruto of [{}, { PROMISE_SEMANTIC_ENABLED: "false" }, { PROMISE_SEMANTIC_ENABLED: "true" }]) {
        expect(oWorkerRodaAPromessa(bruto)).toBe(daInstalacao);
        expect(padraoDasCamadasNoAmbiente(bruto).promessa_semantica).toBe(daInstalacao);
      }
      esquecerComportamento();
    },
  );

  it("a afirmação clínica nasce desligada e sem variável de ambiente: só a organização liga", () => {
    // Nenhuma variável liga a camada — nem uma que pareça ser dela.
    expect(padraoDasCamadasNoAmbiente({ PROMISE_SEMANTIC_ENABLED: "true" }).afirmacao_clinica).toBe(false);
    expect(camadasEfetivas([{ layer: "afirmacao_clinica", enabled: true }]).afirmacao_clinica).toBe(true);
  });
});
