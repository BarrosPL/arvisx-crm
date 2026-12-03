import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { acharBotaoPeloTexto, acharItemDoMenu, estaNaTela } from "./destaque";

beforeEach(() => {
  // jsdom não calcula layout: sem caixa, tudo pareceria escondido.
  Element.prototype.getClientRects = function () {
    return [{ x: 0, y: 0, width: 100, height: 30 }] as unknown as DOMRectList;
  };
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("achar na tela o que o Vix vai mostrar", () => {
  it("acha o botão pelo texto, sem acento nem caixa, e ignora desabilitado", () => {
    document.body.innerHTML = `
      <button disabled>Novo funil</button>
      <button>Importar CSV</button>
      <button>Nova resposta rápida</button>`;
    expect(acharBotaoPeloTexto(document, "importar csv")?.textContent).toBe("Importar CSV");
    expect(acharBotaoPeloTexto(document, "Nova resposta rapida")?.textContent).toBe("Nova resposta rápida");
    expect(acharBotaoPeloTexto(document, "Novo funil")).toBeNull();
    expect(acharBotaoPeloTexto(document, "")).toBeNull();
  });

  it("nunca acha botão dentro do próprio painel do Vix", () => {
    document.body.innerHTML = `
      <aside data-testid="vix-painel"><button>Criar novo</button></aside>
      <main><button>Criar novo</button></main>`;
    const achado = acharBotaoPeloTexto(document, "Criar novo");
    expect(achado?.closest("main")).not.toBeNull();
    document.body.innerHTML = `<aside data-testid="vix-painel"><button>Criar novo</button></aside>`;
    expect(acharBotaoPeloTexto(document, "Criar novo")).toBeNull();
  });

  it("não acha botão escondido por aria-hidden ou hidden", () => {
    document.body.innerHTML = `<div hidden><button>Criar novo</button></div><div aria-hidden="true"><a href="/x">Criar novo</a></div>`;
    expect(acharBotaoPeloTexto(document, "Criar novo")).toBeNull();
  });

  it("acha o item do menu só se estiver numa navegação lateral, e recusa endereço estranho", () => {
    document.body.innerHTML = `
      <main><a href="/app/ai/agents">solto na página</a></main>
      <nav><a href="/app/connections">Conexões</a></nav>`;
    expect(acharItemDoMenu(document, "/app/connections")?.textContent).toBe("Conexões");
    expect(acharItemDoMenu(document, "/app/ai/agents")).toBeNull();
    expect(acharItemDoMenu(document, '/app/x"] , body [data-x="')).toBeNull();
    expect(acharItemDoMenu(document, "https://evil.example/app")).toBeNull();
  });

  it("estaNaTela vale para a tela e para o que há dentro dela, não para uma irmã de prefixo igual", () => {
    expect(estaNaTela("/app/contacts", "/app/contacts")).toBe(true);
    expect(estaNaTela("/app/contacts/123", "/app/contacts")).toBe(true);
    expect(estaNaTela("/app/contacts-novos", "/app/contacts")).toBe(false);
    expect(estaNaTela(null, "/app/contacts")).toBe(false);
  });
});
