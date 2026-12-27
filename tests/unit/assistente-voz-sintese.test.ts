/**
 * A VOZ DO VIX (servidor): o resumo que se fala, a configuração e a chamada ao provedor.
 * Nenhuma chamada sai para a rede: o `fetch` é substituído e se mede o que ele recebeu.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ambiente = vi.hoisted(() => ({
  VIX_VOZ_CHAVE: "",
  VIX_VOZ_MODELO: "",
  VIX_VOZ_VOZ: "",
  VIX_VOZ_TETO_MENSAL: "",
}));
vi.mock("@/lib/env", () => ({ env: ambiente }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import {
  __limparGuardaParaTeste,
  audioGuardado,
  configuracaoDaVoz,
  falaGuardada,
  MAXIMO_DE_CARACTERES_FALADOS,
  PEDACO_MAXIMO,
  pedacosDaFala,
  sintetizar,
  sintetizarFala,
  textoParaFalar,
  TETO_MENSAL_PADRAO,
} from "@/lib/assistente/voz/sintese";

beforeEach(() => {
  ambiente.VIX_VOZ_CHAVE = "";
  ambiente.VIX_VOZ_MODELO = "";
  ambiente.VIX_VOZ_VOZ = "";
  ambiente.VIX_VOZ_TETO_MENSAL = "";
  __limparGuardaParaTeste();
});
afterEach(() => vi.unstubAllGlobals());

describe("configuracaoDaVoz", () => {
  it("sem chave a voz não está pronta (o Vix fala com a do navegador)", () => {
    expect(configuracaoDaVoz()).toEqual({ pronta: false });
    ambiente.VIX_VOZ_CHAVE = "   ";
    expect(configuracaoDaVoz()).toEqual({ pronta: false });
  });

  it("com chave, usa o padrão: tts-1, voz nova e 1500 falas por mês", () => {
    ambiente.VIX_VOZ_CHAVE = "chave-de-teste";
    expect(configuracaoDaVoz()).toEqual({ pronta: true, chave: "chave-de-teste", modelo: "tts-1", voz: "nova", tetoMensal: TETO_MENSAL_PADRAO });
  });

  it("modelo, voz e teto fora da lista caem no padrão em vez de derrubar o boot", () => {
    ambiente.VIX_VOZ_CHAVE = "k";
    ambiente.VIX_VOZ_MODELO = "gpt-4o-mini-tts";
    ambiente.VIX_VOZ_VOZ = "voz-que-nao-existe";
    ambiente.VIX_VOZ_TETO_MENSAL = "muito";
    expect(configuracaoDaVoz()).toMatchObject({ modelo: "tts-1", voz: "nova", tetoMensal: TETO_MENSAL_PADRAO });
  });

  it("aceita tts-1-hd, uma voz da lista e um teto numérico", () => {
    ambiente.VIX_VOZ_CHAVE = "k";
    ambiente.VIX_VOZ_MODELO = " TTS-1-HD ";
    ambiente.VIX_VOZ_VOZ = "Shimmer";
    ambiente.VIX_VOZ_TETO_MENSAL = "300";
    expect(configuracaoDaVoz()).toMatchObject({ modelo: "tts-1-hd", voz: "shimmer", tetoMensal: 300 });
  });
});

describe("textoParaFalar", () => {
  it("resposta curta é falada inteira", () => {
    expect(textoParaFalar("Claro! Abra a tela **Conexões** e clique em **Conectar novo WhatsApp**.")).toBe(
      "Claro! Abra a tela Conexões e clique em Conectar novo WhatsApp.",
    );
  });

  it("resposta longa é falada INTEIRA, sem mandar o resto para a tela (Lucas, 27/12)", () => {
    const frase = "Esta é uma frase de tamanho razoável para o teste de fala inteira.";
    const corpo = Array.from({ length: 40 }, () => frase).join(" ");
    const t = textoParaFalar(corpo)!;
    expect(t).toBe(corpo);
    expect(t).not.toMatch(/resto está na tela/i);
  });

  it("'1.000' e 'R$ 147,90' não quebram a frase e saem por extenso", () => {
    expect(textoParaFalar("Você tem mais de 1.000 contatos. O plano custa R$ 147,90 por mês.")).toMatch(
      /^Você tem mais de mil contatos\. O plano custa cento e quarenta e sete reais e noventa centavos por mês\.$/,
    );
  });

  it("milhar com vários grupos e decimais não são confundidos", () => {
    expect(textoParaFalar("São 12.500 leads.")).toBe("São doze mil e quinhentos leads.");
    expect(textoParaFalar("A taxa é de 1.5 por cento.")).toContain("1.5");
  });

  it("euros viram extenso, com centavos", () => {
    const t = textoParaFalar("O Start custa € 147,90 por mês e o Scale, 347,90 €.")!;
    expect(t).not.toContain("€");
    expect(t).toMatch(/cento e quarenta e sete euros e noventa centavos/);
    expect(t).toMatch(/trezentos e quarenta e sete euros e noventa centavos/);
  });

  it("não fala código, títulos nem marcadores", () => {
    const t = textoParaFalar("## Passo 1\n- Abra o menu\n- Clique em Salvar\n```js\nconsole.log(1)\n```")!;
    expect(t).not.toMatch(/[#`*]|console/);
    expect(t).toContain("Abra o menu.");
  });

  it("só um texto absurdo para no freio, sempre numa frase inteira e sem aviso", () => {
    const frase = "Frase do teste do freio de segurança da voz.";
    const t = textoParaFalar(Array.from({ length: 1000 }, () => frase).join(" "))!;
    expect(t.length).toBeLessThanOrEqual(MAXIMO_DE_CARACTERES_FALADOS);
    expect(t.endsWith(".")).toBe(true);
    expect(t).not.toMatch(/tela/);
  });

  it("texto vazio ou só de código não gera fala", () => {
    expect(textoParaFalar("")).toBeNull();
    expect(textoParaFalar("```\ncodigo\n```")).toBeNull();
  });
});

describe("pedacosDaFala", () => {
  it("texto curto vira um pedaço só", () => {
    expect(pedacosDaFala("Oi. Tudo bem?")).toEqual(["Oi. Tudo bem?"]);
  });

  it("texto longo é dividido em fim de frase, cada pedaço cabe no provedor, e juntos são o texto inteiro", () => {
    const frase = "Esta é uma frase de tamanho razoável para dividir em pedaços.";
    const texto = Array.from({ length: 200 }, () => frase).join(" ");
    const pedacos = pedacosDaFala(texto);
    expect(pedacos.length).toBeGreaterThan(1);
    for (const p of pedacos) {
      expect(p.length).toBeLessThanOrEqual(PEDACO_MAXIMO);
      expect(p.endsWith(".")).toBe(true);
    }
    expect(pedacos.join(" ")).toBe(texto);
  });

  it("uma frase maior que o pedaço é dividida na palavra, sem perder nada", () => {
    const longa = `${"palavra ".repeat(1200)}fim.`;
    const pedacos = pedacosDaFala(longa);
    expect(pedacos.length).toBeGreaterThan(1);
    for (const p of pedacos) expect(p.length).toBeLessThanOrEqual(PEDACO_MAXIMO);
    expect(pedacos.join(" ").replace(/\s+/g, " ")).toBe(longa.trim().replace(/\s+/g, " "));
  });
});

describe("sintetizar", () => {
  const pronta = { pronta: true as const, chave: "chave-secreta-de-teste", modelo: "tts-1" as const, voz: "nova" as const, tetoMensal: 10 };
  const mp3 = new Uint8Array(400).fill(7);

  it("chama o provedor com o modelo, a voz e o texto certos, e guarda o áudio", async () => {
    const fetchFalso = vi.fn(async (..._a: unknown[]) => new Response(mp3, { status: 200 }));
    vi.stubGlobal("fetch", fetchFalso);
    const audio = await sintetizar(pronta, "Oi, eu sou o Vix.");
    expect(audio?.length).toBe(400);
    const [url, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/audio/speech");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer chave-secreta-de-teste");
    expect(JSON.parse(init.body as string)).toEqual({ model: "tts-1", voice: "nova", input: "Oi, eu sou o Vix.", response_format: "mp3" });
    // A segunda vez, o mesmo texto vem do guardado: não há segunda cobrança.
    expect(audioGuardado(pronta, "Oi, eu sou o Vix.")?.length).toBe(400);
    expect(audioGuardado(pronta, "Outro texto.")).toBeNull();
  });

  it("recusa do provedor, áudio vazio e erro de rede viram null, sem estourar", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    expect(await sintetizar(pronta, "a")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array(3), { status: 200 })));
    expect(await sintetizar(pronta, "b")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect(await sintetizar(pronta, "c")).toBeNull();
  });
});

describe("sintetizarFala", () => {
  const pronta = { pronta: true as const, chave: "k", modelo: "tts-1" as const, voz: "nova" as const, tetoMensal: 10 };

  it("um áudio por pedaço, em ordem, colados; depois a fala inteira vem do guardado", async () => {
    let n = 0;
    const fetchFalso = vi.fn(async () => new Response(new Uint8Array(200).fill(++n), { status: 200 }));
    vi.stubGlobal("fetch", fetchFalso);
    const audio = await sintetizarFala(pronta, ["Primeiro pedaço.", "Segundo pedaço."]);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    expect(audio?.length).toBe(400);
    expect(audio?.[0]).toBe(1);
    expect(audio?.[399]).toBe(2);
    expect(falaGuardada(pronta, ["Primeiro pedaço.", "Segundo pedaço."])?.length).toBe(400);
    expect(falaGuardada(pronta, ["Primeiro pedaço.", "Outro."])).toBeNull();
  });

  it("se um pedaço falha, a fala inteira é null (o painel cai na voz do navegador)", async () => {
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => (++n === 2 ? new Response("{}", { status: 500 }) : new Response(new Uint8Array(200), { status: 200 }))));
    expect(await sintetizarFala(pronta, ["A.", "B."])).toBeNull();
  });
});
