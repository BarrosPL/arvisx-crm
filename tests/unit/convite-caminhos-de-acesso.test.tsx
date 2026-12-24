import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { signInviteToken } from "@/lib/auth/invite-token";

const visitante = vi.hoisted(() => ({ idioma: "pt-BR" as "pt-BR" | "es" }));
beforeEach(() => {
  visitante.idioma = "pt-BR";
});

vi.mock("@/lib/branding/saida", () => ({
  marcaDaSaida: async () => ({ nome: "Marca sintética" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}));
vi.mock("@/lib/auth/rate-limit", () => ({
  authRateLimited: async () => false,
  AUTH_LIMITS: { invite_accept: {} },
}));
vi.mock("@/lib/i18n/idiomaAnonimo", () => ({ idiomaDoVisitante: async () => visitante.idioma }));
vi.mock("@/lib/auth/politica-de-cadastro", () => ({ modoDeCadastro: async () => "aberto" }));
vi.mock("@/components/auth/LoginForm", () => ({
  LoginForm: ({ email, next }: { email?: string; next?: string }) => (
    <input data-next={next} defaultValue={email} />
  ),
}));
vi.mock("@/components/auth/SignupForm", () => ({ SignupForm: () => null }));
vi.mock("@/components/auth/EntrarComGoogle", () => ({ EntrarComGoogle: () => null }));
vi.mock("@/app/team/accept-invite/[token]/AcceptInviteForm", () => ({
  AcceptInviteForm: () => null,
}));

const token = signInviteToken({
  invite_id: "e9f1fd0c-8d64-4d33-b7e2-793856166df2",
  organization_id: "9093db4b-9d09-4a65-8f76-caf4c0b09a13",
  email: "pessoa@example.test",
  role: "agent",
  exp: Math.floor(Date.now() / 1000) + 3600,
});
const destino = `/team/accept-invite/${token}`;

describe("convite acompanha os dois caminhos", () => {
  it("destaca criar conta e preserva o token nas duas opções", async () => {
    const Page = (await import("@/app/team/accept-invite/[token]/page")).default;
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ token }) }));
    const doc = new DOMParser().parseFromString(html, "text/html");
    const links = doc.querySelectorAll("a");
    expect(links[0]?.textContent).toBe("Criar minha conta");
    // O destaque é o do botão primário do produto (`Button`, variante primary =
    // token `cta`). Até 23/12/2026 o link pintava `bg-primary` à mão; a tela D
    // usa o `Button`, e a prova continua a mesma: "Criar minha conta" é o destacado.
    expect(links[0]?.className).toContain("bg-cta");
    expect(links[1]?.className).not.toContain("bg-cta");
    expect(links[0]?.getAttribute("href")).toBe(`/signup?invite=${encodeURIComponent(token)}`);
    expect(links[1]?.textContent).toBe("Já tenho conta? Entrar");
    expect(links[1]?.getAttribute("href")).toBe(`/login?next=${encodeURIComponent(destino)}`);
    expect(html).toContain("pessoa@example.test");
  });
  it("login preenche só e-mail de convite válido e não oferece cadastro", async () => {
    const Page = (await import("@/app/(public)/login/page")).default;
    const html = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ next: destino }) }),
    );
    expect(html).toContain('value="pessoa@example.test"');
    // O login não leva mais a /signup (cadastro só pelo link de convite da
    // página accept-invite); o convite segue vivo no campo de e-mail.
    expect(html).not.toContain("/signup");
    const invalido = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ next: destino + "x" }) }),
    );
    expect(invalido).not.toContain('value="pessoa@example.test"');
    const semConvite = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
    expect(semConvite).not.toContain('value="pessoa@example.test"');
    expect(semConvite).not.toContain("/signup");
    const vencido = signInviteToken({
      invite_id: "e9f1fd0c-8d64-4d33-b7e2-793856166df2",
      organization_id: "9093db4b-9d09-4a65-8f76-caf4c0b09a13",
      email: "pessoa@example.test",
      role: "agent",
      exp: 1,
    });
    const expirado = renderToStaticMarkup(
      await Page({
        searchParams: Promise.resolve({ next: `/team/accept-invite/${vencido}` }),
      }),
    );
    expect(expirado).not.toContain('value="pessoa@example.test"');
    expect(expirado).not.toContain("/signup");
  });
  it("cadastro conserva convite quando a pessoa decide entrar", async () => {
    const Page = (await import("@/app/(public)/signup/page")).default;
    const html = renderToStaticMarkup(
      await Page({ searchParams: Promise.resolve({ invite: token }) }),
    );
    expect(html).toContain(`/login?next=${encodeURIComponent(destino)}`);
  });
  it("os dois caminhos do convite estão traduzidos para quem chega em espanhol", async () => {
    visitante.idioma = "es";
    const Page = (await import("@/app/team/accept-invite/[token]/page")).default;
    const doc = new DOMParser().parseFromString(
      renderToStaticMarkup(await Page({ params: Promise.resolve({ token }) })),
      "text/html",
    );
    expect(doc.querySelectorAll("a")[0]?.textContent).toBe("Crear mi cuenta");
    expect(doc.querySelectorAll("a")[1]?.textContent).toBe("¿Ya tienes cuenta? Iniciar sesión");
    expect(doc.body.textContent).toContain("Usa el correo");
    expect(doc.body.textContent).toContain("para unirte al equipo que te invitó");
  });
});
