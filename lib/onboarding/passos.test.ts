/**
 * O wizard não pode culpar a pessoa por uma tela que nunca lhe ofereceu.
 *
 * Em 100% das instalações pelo kit a integração de loja vem desligada. Mesmo
 * assim o indicador mostrava o passo "Loja", ele aparecia CONCLUÍDO enquanto a
 * pessoa estava no passo seguinte, e a tela final listava "Loja Nuvemshop
 * (pulado)". Três listas independentes discordando entre si.
 */
import { describe, expect, it } from "vitest";

import {
  PASSOS,
  passosVisiveis,
  proximoPasso,
  resumoDoOnboarding,
  rotuloDoPasso,
  type ContextoDoPasso,
} from "@/lib/onboarding/passos";
import type { OnboardingState } from "@/lib/schemas/onboarding";

// `iaNoPlano: true` é o roteiro de sempre (Standard, Premium, empresa isenta e
// leitura em falha). O plano sem IA tem o seu bloco no fim do arquivo.
const SEM_LOJA: ContextoDoPasso = { lojaLigada: false, iaNoPlano: true };
const COM_LOJA: ContextoDoPasso = { lojaLigada: true, iaNoPlano: true };
const SEM_IA: ContextoDoPasso = { lojaLigada: false, iaNoPlano: false };
const SEM_IA_COM_LOJA: ContextoDoPasso = { lojaLigada: true, iaNoPlano: false };

const VAZIO: OnboardingState = {};

describe("passos visíveis", () => {
  it("instalação pelo kit não vê passo de loja em lugar nenhum", () => {
    const segmentos = passosVisiveis(SEM_LOJA).map((p) => p.segmento);
    expect(segmentos).not.toContain("connect-nuvemshop");
  });

  it("quem liga a integração vê o passo (a regra não é 'esconder sempre')", () => {
    const segmentos = passosVisiveis(COM_LOJA).map((p) => p.segmento);
    expect(segmentos).toContain("connect-nuvemshop");
  });

  it("a ordem é a mesma nos dois casos, menos o passo que não existe", () => {
    expect(passosVisiveis(SEM_LOJA).map((p) => p.segmento)).toEqual([
      "modelo",
      "welcome",
      "connect-whatsapp",
      "setup-ai",
      // O quadro de clientes vem DEPOIS de treinar: a sugestão sai da chave que
      // a pessoa acabou de confirmar funcionando, e é o mesmo modelo que vai
      // atender. Pedi-lo antes obrigaria a montá-lo no escuro.
      "funil",
      // Ver o funcionário atender vem DEPOIS de treiná-lo e ANTES de chamar o
      // time: é a prova de que ele funciona, e ela precisa acontecer enquanto a
      // pessoa ainda está no wizard.
      "testar",
      "invite-team",
    ]);
  });
});

describe("próximo passo", () => {
  it("começa no primeiro", () => {
    expect(proximoPasso(VAZIO, SEM_LOJA)?.segmento).toBe("modelo");
  });

  it("o modelo pronto escolhido ou pulado leva às boas-vindas", () => {
    expect(proximoPasso({ modelo: { ramo: "imigracao", instalado: true } }, SEM_LOJA)?.segmento).toBe("welcome");
    expect(proximoPasso({ modelo: { skipped: true } }, SEM_LOJA)?.segmento).toBe("welcome");
  });

  it("quem passou das boas-vindas antes de o passo do modelo existir não volta a ele", () => {
    const s: OnboardingState = { welcome: { accepted_at: "x", timezone: "America/Sao_Paulo", display_name: "N" } };
    expect(proximoPasso(s, SEM_LOJA)?.segmento).toBe("connect-whatsapp");
  });

  it("pula o passo que não existe, em vez de travar nele", () => {
    // O defeito equivalente do lado do roteador: parar num passo que a
    // instalação não oferece deixaria a pessoa presa sem entender por quê.
    const s: OnboardingState = {
      welcome: { accepted_at: "x", timezone: "America/Sao_Paulo", display_name: "N" },
      whatsapp: { status: "WORKING" },
    };
    expect(proximoPasso(s, SEM_LOJA)?.segmento).toBe("setup-ai");
    expect(proximoPasso(s, COM_LOJA)?.segmento).toBe("connect-nuvemshop");
  });

  it("passo PULADO conta como resolvido — senão o wizard entra em laço", () => {
    const s: OnboardingState = {
      welcome: { accepted_at: "x", timezone: "America/Sao_Paulo", display_name: "N" },
      whatsapp: { status: "skipped", skipped: true },
    };
    expect(proximoPasso(s, SEM_LOJA)?.segmento).toBe("setup-ai");
  });

  it("tudo resolvido = não falta nenhum", () => {
    const s: OnboardingState = {
      welcome: { accepted_at: "x", timezone: "America/Sao_Paulo", display_name: "N" },
      whatsapp: { status: "WORKING" },
      ai: { agent_id: "a", prompt_template: "p" },
      funil: { pipeline_id: "f", origem: "ia", etapas: 6 },
      teste: { respondeu: true },
      team: { invites_sent: 0, skipped: true },
    };
    expect(proximoPasso(s, SEM_LOJA)).toBeNull();
  });
});

describe("resumo final", () => {
  it("o modelo pronto só aparece no resumo quando foi instalado (pular não é pendência)", () => {
    expect(resumoDoOnboarding({ modelo: { skipped: true } }, SEM_LOJA).map((i) => i.segmento)).not.toContain("modelo");
    expect(resumoDoOnboarding({ modelo: { ramo: "imigracao", instalado: true } }, SEM_LOJA)[0]).toMatchObject({
      segmento: "modelo",
      feito: true,
      pulado: false,
    });
  });

  it("NÃO lista o passo que a instalação nunca ofereceu", () => {
    // O defeito original: a tela final acusava "Loja Nuvemshop (pulado)".
    const resumo = resumoDoOnboarding(VAZIO, SEM_LOJA);
    expect(resumo.map((i) => i.segmento)).not.toContain("connect-nuvemshop");
  });

  it("distingue feito de pulado — pular é escolha, não falha", () => {
    const s: OnboardingState = {
      welcome: { accepted_at: "x", timezone: "America/Sao_Paulo", display_name: "N" },
      whatsapp: { status: "skipped", skipped: true },
    };
    const resumo = resumoDoOnboarding(s, SEM_LOJA);
    const porSegmento = new Map(resumo.map((i) => [i.segmento, i]));
    expect(porSegmento.get("welcome")).toMatchObject({ feito: true, pulado: false });
    expect(porSegmento.get("connect-whatsapp")).toMatchObject({ feito: false, pulado: true });
    // O que nem chegou a ser oferecido não é "pulado": é pendente.
    expect(porSegmento.get("setup-ai")).toMatchObject({ feito: false, pulado: false });
  });

  it("os rótulos nomeiam PEÇAS do funcionário, não telas do sistema", () => {
    // A moldura do redesenho. Um passo chamado "IA" não diz o que vai
    // acontecer ali; "Treinar" diz.
    const rotulos = resumoDoOnboarding(VAZIO, SEM_LOJA).map((i) => i.rotulo);
    expect(rotulos).toContain("O telefone dele");
    expect(rotulos).toContain("Treinar");
    expect(rotulos).not.toContain("IA");
  });
});

/**
 * ONBOARDING DE ACORDO COM O PLANO (ArvisX).
 *
 * O roteiro era o mesmo para todos os planos e é inteiro sobre montar um
 * "funcionário" de IA. No Essencial, que não tem IA, a pessoa colava uma chave e
 * criava um agente que o motor nunca roda, e o ensaio respondia 403.
 */
describe("plano sem agentes de IA", () => {
  const BOAS_VINDAS: OnboardingState["welcome"] = {
    accepted_at: "x",
    timezone: "America/Sao_Paulo",
    display_name: "N",
  };

  it("⭐ os passos de IA não existem: nem treinar, nem ver ele atender", () => {
    expect(passosVisiveis(SEM_IA).map((p) => p.segmento)).toEqual([
      "modelo",
      "welcome",
      "connect-whatsapp",
      "funil",
      "invite-team",
    ]);
    // A loja é decisão da INSTALAÇÃO, e continua valendo no plano sem IA.
    expect(passosVisiveis(SEM_IA_COM_LOJA).map((p) => p.segmento)).toEqual([
      "modelo",
      "welcome",
      "connect-whatsapp",
      "connect-nuvemshop",
      "funil",
      "invite-team",
    ]);
  });

  it("controle: com IA no plano a lista é a de sempre, com os oito passos na ordem", () => {
    expect(passosVisiveis(COM_LOJA).map((p) => p.segmento)).toEqual(PASSOS.map((p) => p.segmento));
    expect(passosVisiveis(COM_LOJA).map((p) => p.segmento)).toEqual([
      "modelo",
      "welcome",
      "connect-whatsapp",
      "connect-nuvemshop",
      "setup-ai",
      "funil",
      "testar",
      "invite-team",
    ]);
  });

  it("⭐ o roteador pula os passos de IA em vez de travar neles", () => {
    const s: OnboardingState = { welcome: BOAS_VINDAS, whatsapp: { status: "WORKING" } };
    expect(proximoPasso(s, SEM_IA)?.segmento).toBe("funil");
    expect(proximoPasso(s, SEM_LOJA)?.segmento).toBe("setup-ai");

    const comFunil: OnboardingState = { ...s, funil: { pipeline_id: "f", origem: "pacote", etapas: 6 } };
    expect(proximoPasso(comFunil, SEM_IA)?.segmento).toBe("invite-team");
    expect(proximoPasso(comFunil, SEM_LOJA)?.segmento).toBe("setup-ai");
  });

  it("⭐ termina sem `ai` nem `teste` no estado; com IA os mesmos dados ainda devem o passo de treinar", () => {
    const s: OnboardingState = {
      welcome: BOAS_VINDAS,
      whatsapp: { status: "WORKING" },
      funil: { pipeline_id: "f", origem: "pacote", etapas: 6 },
      team: { invites_sent: 0, skipped: true },
    };
    expect(proximoPasso(s, SEM_IA)).toBeNull();
    expect(proximoPasso(s, SEM_LOJA)?.segmento).toBe("setup-ai");
  });

  it("o resumo não lista (nem cobra) os passos de IA, e os rótulos falam da empresa", () => {
    const resumo = resumoDoOnboarding({}, SEM_IA);
    expect(resumo.map((i) => i.segmento)).toEqual(["welcome", "connect-whatsapp", "funil", "invite-team"]);
    expect(resumo.map((i) => i.rotulo)).toEqual(["Seu negócio", "Seu WhatsApp", "Seu funil", "Sua equipe"]);
    expect(resumo.map((i) => i.rotulo).join(" ")).not.toMatch(/(d?ele)|funcion|Treinar/i);
  });

  it("controle: com IA os rótulos são os de sempre", () => {
    expect(resumoDoOnboarding({}, SEM_LOJA).map((i) => i.rotulo)).toEqual([
      "Seu negócio",
      "O telefone dele",
      "Treinar",
      "Onde ele organiza",
      "Ver ele atender",
      "Quem trabalha com ele",
    ]);
    for (const p of PASSOS) expect(rotuloDoPasso(p, COM_LOJA), p.segmento).toBe(p.rotulo);
  });
});
