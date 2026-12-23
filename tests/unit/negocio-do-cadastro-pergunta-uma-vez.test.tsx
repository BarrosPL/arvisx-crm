/**
 * "QUAL É O SEU NEGÓCIO?" SE PERGUNTA UMA VEZ SÓ.
 *
 * A pergunta existe no cadastro (opcional) e no primeiro passo dos Primeiros
 * passos (`/onboarding/modelo`). O que estes casos seguram, ponta a ponta:
 *
 *  - o cadastro ENVIA a escolha (antes era só visual) e o schema a aceita;
 *  - o passo do onboarding lê a resposta do `user_metadata`: segmento com modelo
 *    vai direto ao instalador; "outro" segue sem perguntar; sem resposta
 *    (Google, convite) vê a pergunta;
 *  - "Escolher outro tipo de negócio" no instalador mostra a lista (sem voltar
 *    em círculo para o instalador).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  signUp: vi.fn(),
  getUser: vi.fn(),
  redirect: vi.fn((destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  redirect: (d: string) => h.redirect(d),
}));
vi.mock("@/app/actions/auth/signUp", () => ({ signUp: (...a: unknown[]) => h.signUp(...a) }));
vi.mock("@/app/actions/onboarding/modelo", () => ({ pularModelo: vi.fn(), marcarModeloInstalado: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: () => h.getUser() } }),
}));

import { SignupForm } from "@/components/auth/SignupForm";
import { signupSchema } from "@/lib/auth/schemas";
import {
  CHAVE_NEGOCIO_DO_CADASTRO,
  PASSO_MODELO_ESCOLHER,
  atalhoDoPassoModelo,
  metadadosDoNegocio,
} from "@/lib/onboarding/negocio-do-cadastro";
import ModeloPage from "@/app/onboarding/modelo/page";
import { EscolherModelo, SeguirComoOutro } from "@/app/onboarding/modelo/_form";

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

async function preencherEEnviar() {
  await userEvent.type(screen.getByLabelText("Nome da empresa"), "Clínica Vitalis");
  await userEvent.type(screen.getByLabelText("Email"), "ana@clinica.test");
  await userEvent.type(screen.getByLabelText("Senha"), "Senha-Forte-2026!");
  await userEvent.type(screen.getByLabelText("Confirmar senha"), "Senha-Forte-2026!");
  await userEvent.click(screen.getByLabelText(/Li e aceito os/));
  await userEvent.click(screen.getByRole("button", { name: /Criar conta/ }));
  await waitFor(() => expect(h.signUp).toHaveBeenCalledTimes(1));
  return h.signUp.mock.calls[0]?.[0] as Record<string, unknown>;
}

describe("o cadastro envia a resposta", () => {
  it("a escolha marcada vai no envio", async () => {
    h.signUp.mockResolvedValue({ ok: true, sessao_ativa: false });
    render(<SignupForm />);
    await userEvent.click(screen.getByRole("radio", { name: "Clínica de estética" }));
    const entrada = await preencherEEnviar();
    expect(entrada.negocio).toBe("estetica");
  });

  it("sem resposta, o envio não leva o campo (continua opcional)", async () => {
    h.signUp.mockResolvedValue({ ok: true, sessao_ativa: false });
    render(<SignupForm />);
    const entrada = await preencherEEnviar();
    expect("negocio" in entrada).toBe(false);
  });
});

describe("o schema e o user_metadata", () => {
  const base = {
    org_name: "Clínica Vitalis",
    email: "ana@clinica.test",
    password: "Senha-Forte-2026!",
    password_confirm: "Senha-Forte-2026!",
    aceite_termos: true as const,
  };

  it("aceita os segmentos e 'outro', e o campo é opcional", () => {
    for (const negocio of ["imigracao", "estetica", "imobiliaria", "advocacia", "outro"]) {
      expect(signupSchema.safeParse({ ...base, negocio }).success, negocio).toBe(true);
    }
    expect(signupSchema.safeParse(base).success).toBe(true);
  });

  it("recusa valor fora da lista", () => {
    expect(signupSchema.safeParse({ ...base, negocio: "padaria" }).success).toBe(false);
  });

  it("grava na chave que o passo lê; sem resposta, não grava nada", () => {
    expect(metadadosDoNegocio("advocacia")).toEqual({ [CHAVE_NEGOCIO_DO_CADASTRO]: "advocacia" });
    expect(metadadosDoNegocio(undefined)).toEqual({});
    expect(metadadosDoNegocio("padaria")).toEqual({});
  });
});

describe("o passo do onboarding não pergunta de novo", () => {
  const meta = (negocio?: string) => (negocio ? { [CHAVE_NEGOCIO_DO_CADASTRO]: negocio, org_name: "X" } : { org_name: "X" });

  it("a regra: segmento instala, 'outro' segue, sem resposta pergunta, 'escolher' pergunta", () => {
    expect(atalhoDoPassoModelo(meta("imobiliaria"))).toEqual({
      tipo: "instalar",
      ramo: "imobiliaria",
      destino: "/onboarding/modelo/imobiliaria",
    });
    expect(atalhoDoPassoModelo(meta("outro"))).toEqual({ tipo: "outro" });
    expect(atalhoDoPassoModelo(meta())).toEqual({ tipo: "perguntar" });
    expect(atalhoDoPassoModelo(undefined)).toEqual({ tipo: "perguntar" });
    expect(atalhoDoPassoModelo({ [CHAVE_NEGOCIO_DO_CADASTRO]: "padaria" })).toEqual({ tipo: "perguntar" });
    expect(atalhoDoPassoModelo(meta("imobiliaria"), { escolher: true })).toEqual({ tipo: "perguntar" });
  });

  it("respondeu um segmento no cadastro: a página abre o instalador dele", async () => {
    h.getUser.mockResolvedValue({ data: { user: { user_metadata: meta("imigracao") } } });
    await expect(ModeloPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "REDIRECT:/onboarding/modelo/imigracao",
    );
  });

  it("respondeu 'outro': a página segue sem mostrar a pergunta", async () => {
    h.getUser.mockResolvedValue({ data: { user: { user_metadata: meta("outro") } } });
    const el = await ModeloPage({ searchParams: Promise.resolve({}) });
    expect(isValidElement(el) && el.type).toBe(SeguirComoOutro);
    expect(h.redirect).not.toHaveBeenCalled();
  });

  it("não respondeu (Google, convite): a página faz a pergunta", async () => {
    h.getUser.mockResolvedValue({ data: { user: { user_metadata: { full_name: "Ana" } } } });
    const el = await ModeloPage({ searchParams: Promise.resolve({}) });
    expect(isValidElement(el) && el.type).toBe(EscolherModelo);
  });

  it("pediu para trocar no instalador: a lista aparece mesmo com resposta do cadastro", async () => {
    h.getUser.mockResolvedValue({ data: { user: { user_metadata: meta("estetica") } } });
    const el = await ModeloPage({ searchParams: Promise.resolve({ escolher: "1" }) });
    expect(isValidElement(el) && el.type).toBe(EscolherModelo);
    expect(PASSO_MODELO_ESCOLHER).toBe("/onboarding/modelo?escolher=1");
  });
});
