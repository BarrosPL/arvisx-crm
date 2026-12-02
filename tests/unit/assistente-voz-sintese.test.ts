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
  resumoParaFalar,
  sintetizar,
  TETO_ABSOLUTO_DO_TEXTO,
  TETO_MENSAL_PADRAO,
} from "@/lib/assistente/voz/sintese";

const AVISO = "O resto está na tela.";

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

describe("resumoParaFalar", () => {
  it("resposta curta é falada inteira, sem o aviso do fim", () => {
    const r = resumoParaFalar("Claro! Abra a tela **Conexões** e clique em **Conectar novo WhatsApp**.", AVISO);
    expect(r).toEqual({ texto: "Claro! Abra a tela Conexões e clique em Conectar novo WhatsApp.", cortado: false });
  });

  it("resposta longa fala as primeiras frases INTEIRAS e manda o resto para a tela", () => {
    const frase = "Esta é uma frase de tamanho razoável para o teste de corte.";
    const r = resumoParaFalar(Array.from({ length: 20 }, () => frase).join(" "), AVISO)!;
    expect(r.cortado).toBe(true);
    expect(r.texto.endsWith(AVISO)).toBe(true);
    expect(r.texto.length).toBeLessThanOrEqual(TETO_ABSOLUTO_DO_TEXTO);
    // Nunca termina no meio de uma frase: tirando o aviso, cada pedaço acaba em ponto.
    expect(r.texto.slice(0, -AVISO.length).trim().endsWith(".")).toBe(true);
  });

  it("'1.000' e 'R$ 147,90' não quebram a frase e saem por extenso", () => {
    const r = resumoParaFalar("Você tem mais de 1.000 contatos. O plano custa R$ 147,90 por mês.", AVISO)!;
    expect(r.cortado).toBe(false);
    expect(r.texto).toMatch(/^Você tem mais de mil contatos\. O plano custa cento e quarenta e sete reais e noventa centavos por mês\.$/);
  });

  it("milhar com vários grupos e decimais não são confundidos", () => {
    expect(resumoParaFalar("São 12.500 leads.", AVISO)!.texto).toBe("São doze mil e quinhentos leads.");
    expect(resumoParaFalar("A taxa é de 1.5 por cento.", AVISO)!.texto).toContain("1.5");
  });

  it("euros viram extenso, com centavos", () => {
    const r = resumoParaFalar("O Start custa € 147,90 por mês e o Scale, 347,90 €.", AVISO)!;
    expect(r.texto).not.toContain("€");
    expect(r.texto).toMatch(/cento e quarenta e sete euros e noventa centavos/);
    expect(r.texto).toMatch(/trezentos e quarenta e sete euros e noventa centavos/);
  });

  it("não fala código, títulos nem marcadores", () => {
    const r = resumoParaFalar("## Passo 1\n- Abra o menu\n- Clique em Salvar\n```js\nconsole.log(1)\n```", AVISO)!;
    expect(r.texto).not.toMatch(/[#`*]|console/);
    expect(r.texto).toContain("Abra o menu.");
  });

  it("uma primeira frase maior que o limite é cortada na palavra, com o aviso", () => {
    const longa = `${"palavra ".repeat(120)}fim.`;
    const r = resumoParaFalar(longa, AVISO)!;
    expect(r.cortado).toBe(true);
    expect(r.texto.length).toBeLessThanOrEqual(TETO_ABSOLUTO_DO_TEXTO);
    expect(r.texto.endsWith(AVISO)).toBe(true);
  });

  it("texto vazio ou só de código não gera fala", () => {
    expect(resumoParaFalar("", AVISO)).toBeNull();
    expect(resumoParaFalar("```\ncodigo\n```", AVISO)).toBeNull();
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
