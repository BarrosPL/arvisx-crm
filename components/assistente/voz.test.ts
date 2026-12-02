import { afterEach, describe, expect, it, vi } from "vitest";

import { dividirEmFrases, escolherVoz, falarComVozNatural, idiomaDaFala, pararDeFalar, textoParaFalar } from "./voz";

const voz = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice;

describe("escolherVoz", () => {
  it("prefere a voz neural do português do Brasil à voz comum do sistema", () => {
    const escolhida = escolherVoz(
      [
        voz("Microsoft Maria Desktop", "pt-BR"),
        voz("Microsoft Francisca Online (Natural) - Portuguese (Brazil)", "pt-BR", false),
        voz("Samantha", "en-US"),
      ],
      "pt-BR",
    );
    expect(escolhida?.name).toContain("Francisca");
  });

  it("português de Portugal só entra se não houver do Brasil", () => {
    expect(escolherVoz([voz("Joana", "pt-PT"), voz("Luciana", "pt-BR")], "pt-BR")?.name).toBe("Luciana");
    expect(escolherVoz([voz("Joana", "pt-PT")], "pt-BR")?.name).toBe("Joana");
  });

  it("sem voz do idioma, devolve null (o navegador usa a dele)", () => {
    expect(escolherVoz([voz("Samantha", "en-US")], "pt-BR")).toBeNull();
    expect(escolherVoz([], "pt-BR")).toBeNull();
  });
});

describe("textoParaFalar", () => {
  it("tira markdown, emoji, link e símbolos que a voz leria em voz alta", () => {
    const falado = textoParaFalar("**Passo 1:** clique em `Canais` 😀\n- depois em [Conectar](https://x.com/app/a)\nVeja https://x.com");
    expect(falado).not.toMatch(/[*`\[\]]|https?:|😀/);
    expect(falado).toContain("Passo 1: clique em Canais");
    expect(falado).toContain("depois em Conectar");
  });

  it("não lê bloco de código", () => {
    expect(textoParaFalar("Veja:\n```\nselect 1\n```\nPronto.")).not.toContain("select");
  });
});

describe("dividirEmFrases", () => {
  it("separa por frase e quebra a frase longa demais", () => {
    expect(dividirEmFrases("Oi. Tudo bem? Sim!")).toEqual(["Oi.", "Tudo bem?", "Sim!"]);
    const longa = "a".repeat(500);
    expect(dividirEmFrases(longa, 220).every((f) => f.length <= 220)).toBe(true);
  });
});

describe("idiomaDaFala", () => {
  it("segue o idioma da interface; sem informação, português do Brasil", () => {
    expect(idiomaDaFala("en")).toBe("en-US");
    expect(idiomaDaFala("es-MX")).toBe("es-ES");
    expect(idiomaDaFala("pt-BR")).toBe("pt-BR");
    expect(idiomaDaFala("")).toBe("pt-BR");
    expect(idiomaDaFala(null)).toBe("pt-BR");
  });
});

describe("falarComVozNatural", () => {
  afterEach(() => vi.unstubAllGlobals());

  const audioMp3 = () => new Response(new Uint8Array(300), { status: 200, headers: { "content-type": "audio/mpeg" } });
  const rodar = async (resposta: () => Promise<Response>) => {
    vi.stubGlobal("fetch", vi.fn(resposta));
    const aoTerminar = vi.fn();
    const alternativa = vi.fn();
    await falarComVozNatural({ turn_id: "t" }, { "content-type": "application/json" }, aoTerminar, alternativa);
    return { aoTerminar, alternativa };
  };

  it("manda só QUAL fala quer (nunca o texto) e toca o áudio recebido", async () => {
    const tocou = vi.fn(async () => undefined);
    class AudioFalso {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = tocou;
      pause = vi.fn();
    }
    vi.stubGlobal("Audio", AudioFalso);
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() });
    const fetchFalso = vi.fn(async (..._a: unknown[]) => audioMp3());
    vi.stubGlobal("fetch", fetchFalso);
    const alternativa = vi.fn();
    await falarComVozNatural({ saudacao: true }, {}, vi.fn(), alternativa);
    expect(tocou).toHaveBeenCalledOnce();
    expect(alternativa).not.toHaveBeenCalled();
    const [url, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/assistente/voz");
    expect(JSON.parse(init.body as string)).toEqual({ saudacao: true });
    pararDeFalar();
  });

  it("⭐ recusa do servidor (503 sem chave, 429 teto, 502 provedor) cai na voz do navegador", async () => {
    for (const status of [503, 429, 502, 404]) {
      const { alternativa, aoTerminar } = await rodar(async () => new Response("{}", { status }));
      expect(alternativa).toHaveBeenCalledOnce();
      expect(aoTerminar).not.toHaveBeenCalled();
    }
  });

  it("204 (nada a falar), resposta que não é áudio e erro de rede também caem na do navegador", async () => {
    expect((await rodar(async () => new Response(null, { status: 204 }))).alternativa).toHaveBeenCalledOnce();
    expect((await rodar(async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }))).alternativa).toHaveBeenCalledOnce();
    expect((await rodar(async () => Promise.reject(new TypeError("fetch failed")))).alternativa).toHaveBeenCalledOnce();
  });

  it("o navegador não deixar tocar (autoplay) também cai na voz do navegador", async () => {
    class AudioQueNaoToca {
      onended = null;
      onerror = null;
      play = async () => Promise.reject(new DOMException("blocked", "NotAllowedError"));
      pause = vi.fn();
    }
    vi.stubGlobal("Audio", AudioQueNaoToca);
    vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() });
    const { alternativa } = await rodar(async () => audioMp3());
    expect(alternativa).toHaveBeenCalledOnce();
  });

  it("⭐ parar no meio do pedido: nada toca e a alternativa NÃO fala por cima", async () => {
    let liberar: (r: Response) => void = () => undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((res) => (liberar = res))));
    const alternativa = vi.fn();
    const pendente = falarComVozNatural({ turn_id: "t" }, {}, vi.fn(), alternativa);
    pararDeFalar();
    liberar(audioMp3());
    await pendente;
    expect(alternativa).not.toHaveBeenCalled();
  });
});
