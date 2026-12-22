import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { AuditoriaDoCandidato, type PreviaDaAbordagem } from "./_auditoria-site";
import type { CampaignConfig, Prospect } from "@/lib/prospecting/schema";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));

const CONFIG = {
  agent_id: "11111111-1111-4111-8111-111111111111",
  channel_session_id: "22222222-2222-4222-8222-222222222222",
  pipeline_id: "33333333-3333-4333-8333-333333333333",
  stage_id: "44444444-4444-4444-8444-444444444444",
  qualified_stage_id: "55555555-5555-4555-8555-555555555555",
  instruction: "Apresente a empresa com cordialidade.",
  qualification: "Há uma necessidade identificada.",
  daily_limit: 10,
  interval_minutes: 15,
  legal_basis_ref: "LIA cadastrada pela organização",
} as CampaignConfig;

function candidato(site: Prospect["site"]): Prospect {
  return {
    key: "k",
    name: "Clínica Vitta",
    phone: "+5511999990000",
    website: "https://vitta.test/",
    category: "Estética",
    address: "Rua X",
    maps_url: "https://maps.google.com/?q=vitta",
    rating: 5.0,
    reviews: 120,
    emails: [],
    socials: [],
    site,
  };
}

const SITE_OK: NonNullable<Prospect["site"]> = {
  ver: 1,
  classe: "site-ok",
  problemas: [],
  checklist: {
    tem: ["whatsapp", "tel", "mailto", "social", "endereco", "mapa", "fotos", "titulo", "description", "favicon"],
    falta: [],
  },
  final_url: "https://vitta.test/",
  http_status: 200,
  tempo_ms: 300,
  conteudo_resumo: null,
  pagespeed: null,
  verificado_em: "2026-10-10T12:00:00.000Z",
  provisorio: false,
  tentativas: 0,
};

function props(data: Prospect) {
  return {
    candidateId: "cand-1",
    data,
    ofertas: ["site"] as Array<"site">,
    nicho: "clínica",
    status: "new",
    disabled: false,
    config: CONFIG,
    podeAprovar: true,
    onAprovar: vi.fn(async () => true),
    // Campanha com agente: o caso comum. O caso sem agente é testado à parte.
    temAgente: true,
    onReanalisar: vi.fn(async () => undefined),
    onPrevia: vi.fn(async () => null),
  };
}

beforeAll(() => {
  // jsdom não implementa `scrollIntoView`; o A1 depende dele para trazer a
  // prévia para a área visível da janela.
  Element.prototype.scrollIntoView = vi.fn();
});

/** O botão da linha (protótipo: "Score N", ou "A verificar" sem veredito) abre a gaveta. */
const BOTAO = /^(Score \d+|A verificar)$/;

describe("AuditoriaDoCandidato: botão Score na linha, detalhes na gaveta", () => {
  it("sem veredito do site, a linha diz 'A verificar' e não inventa score", () => {
    render(<AuditoriaDoCandidato {...props(candidato(null))} />);
    expect(screen.getByRole("button", { name: "A verificar" })).toBeVisible();
    expect(screen.queryByText(/Score/)).toBeNull();
  });

  it("com site, a linha mostra só o botão 'Score N'; o resto mora na gaveta", () => {
    render(<AuditoriaDoCandidato {...props(candidato({ ...SITE_OK }))} />);
    // site-ok + nota 5.0 + 120 avaliações = 40 + 30 + 10 = 80.
    expect(screen.getByRole("button", { name: "Score 80" })).toBeVisible();
    // Estratégia e objeções moram na gaveta, não na linha.
    expect(screen.queryByText("Estratégia de abordagem")).toBeNull();
    expect(screen.queryByRole("button", { name: "Reanalisar site" })).toBeNull();
  });

  it("abrir a gaveta mostra o total + ações, e a prévia renderiza a mensagem", async () => {
    const onPrevia = vi.fn(async () => ({
      mensagem: "Olá!",
      estrategia: null,
      score: null,
    }));
    render(<AuditoriaDoCandidato {...props(candidato({ ...SITE_OK }))} onPrevia={onPrevia} />);
    fireEvent.click(screen.getByRole("button", { name: BOTAO }));
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(screen.getByRole("button", { name: "Reanalisar site" })).toBeVisible();
    expect(screen.getByText("Completude do site: 100% (10/10)")).toBeVisible();
    expect(screen.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href", "https://maps.google.com/?q=vitta");
    fireEvent.click(screen.getByRole("button", { name: "Prévia da abordagem" }));
    await waitFor(() => expect(screen.getByText("Olá!")).toBeVisible());
    expect(onPrevia).toHaveBeenCalledWith("cand-1");
    fireEvent.click(screen.getByRole("button", { name: "Aprovar prévia" }));
    expect(await screen.findByText("Prévia aprovada por uma pessoa")).toBeVisible();
  });

  it("motivo igual ao veredito não repete no resumo da gaveta", async () => {
    const semSite = {
      ver: 1,
      classe: "sem-site",
      problemas: [],
      checklist: { tem: [], falta: ["whatsapp", "tel"] },
      final_url: null,
      http_status: null,
      tempo_ms: 0,
      conteudo_resumo: null,
      pagespeed: null,
      verificado_em: "2026-10-10T12:00:00.000Z",
      provisorio: false,
      tentativas: 0,
    } as NonNullable<Prospect["site"]>;
    render(<AuditoriaDoCandidato {...props(candidato(semSite))} />);
    fireEvent.click(screen.getByRole("button", { name: BOTAO }));
    const resumo = await screen.findByTestId("resumo-da-auditoria");
    const ocorrencias = resumo.textContent?.match(/sem site próprio/gi) ?? [];
    expect(ocorrencias).toHaveLength(1);
  });

  const PREVIA: PreviaDaAbordagem = {
    mensagem: "Olá, vi o site de vocês.",
    estrategia: null,
    score: null,
  };

  it("A1: a prévia pede rolagem para o próprio texto, com block=nearest", async () => {
    const rolagem = vi.mocked(Element.prototype.scrollIntoView);
    rolagem.mockClear();
    const onPrevia = vi.fn(async () => PREVIA);
    render(<AuditoriaDoCandidato {...props(candidato({ ...SITE_OK }))} onPrevia={onPrevia} />);
    fireEvent.click(screen.getByRole("button", { name: BOTAO }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Prévia da abordagem" }));
    await screen.findByText(PREVIA.mensagem);
    // A rolagem mora num `useEffect`, que roda DEPOIS do commit que pôs o texto
    // na tela: o `findByText` pode resolver antes dele, e sob CPU disputada
    // resolvia (verify-parte (1), run 39805397729). Esperar a rolagem, não o texto.
    await waitFor(() => {
      const rolado = rolagem.mock.contexts.find(
        (alvo) => alvo instanceof Element && alvo.textContent?.includes(PREVIA.mensagem),
      );
      expect(rolado, "o elemento rolado precisa ser o que contém o texto da prévia").toBeTruthy();
    });
    expect(
      rolagem.mock.calls.some(
        ([opcoes]) =>
          typeof opcoes === "object" && opcoes !== null && opcoes.block === "nearest",
      ),
    ).toBe(true);
  });

  it("A2: falha da prévia aparece na janela e não sobe para o aviso geral", async () => {
    const onPrevia = vi.fn(async () => {
      throw new Error("A IA não respondeu a tempo.");
    });
    render(<AuditoriaDoCandidato {...props(candidato({ ...SITE_OK }))} onPrevia={onPrevia} />);
    fireEvent.click(screen.getByRole("button", { name: BOTAO }));
    const modal = await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Prévia da abordagem" }));
    const alerta = await within(modal).findByRole("alert");
    expect(alerta).toHaveTextContent("A IA não respondeu a tempo.");
    // Um único alerta: o da janela. Nada vaza para o aviso geral da página.
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("A3: sem agente na campanha, a prévia fica desabilitada com a explicação ao lado", async () => {
    render(
      <AuditoriaDoCandidato
        {...props(candidato({ ...SITE_OK }))}
        temAgente={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: BOTAO }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("button", { name: "Prévia da abordagem" })).toBeDisabled();
    expect(screen.getByText("Escolha o agente na etapa 2 para ver a prévia.")).toBeVisible();
  });

  it("A3: com agente, a prévia fica habilitada e a frase não aparece", async () => {
    render(<AuditoriaDoCandidato {...props(candidato({ ...SITE_OK }))} temAgente />);
    fireEvent.click(screen.getByRole("button", { name: BOTAO }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("button", { name: "Prévia da abordagem" })).toBeEnabled();
    expect(screen.queryByText("Escolha o agente na etapa 2 para ver a prévia.")).toBeNull();
  });
});
