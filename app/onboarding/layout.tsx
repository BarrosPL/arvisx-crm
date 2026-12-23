import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { exigirProvaDeMfa, requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { loadOnboardingState } from "@/app/actions/onboarding/_shared";
import { Stepper } from "./_components/Stepper";
import { PassosDoOnboarding, SoNosPassos } from "./_components/Voltar";
import { OutrasOrganizacoes } from "./_components/OutrasOrganizacoes";
import { SkipToEnd } from "./_components/SkipToEnd";
import { LogotipoDoProduto } from "@/components/branding/MarcaDoProduto";
import { BotaoDoTema } from "@/components/cobranca/BotaoDoTema";
import { traduzir } from "@/lib/i18n/dicionario";
import { marcaEhADoProduto } from "@/lib/branding";
import { marcaDaInstalacao } from "@/lib/branding/instalacao";
import { ICONE_DESENHADO, iconeDaAba } from "@/lib/branding/icone";
import { marcaDaSaida } from "@/lib/branding/saida";
import { baseDoStorage } from "@/lib/branding/logo";
import { passosVisiveis, rotuloDoPasso } from "@/lib/onboarding/passos";
import { contextoDoOnboarding } from "@/lib/onboarding/contexto";
import { destinoForaDoWizard, onboardingGuiadoLigado } from "@/lib/onboarding/guia";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  // Acompanhamento observa a organização incompleta no shell com saída explícita.
  if (user.support) redirect("/app/inbox");
  // Sem organização o onboarding não tem o que mostrar — mas mandar para
  // `/login` fechava o círculo: quem entrasse de novo voltaria para cá. A saída
  // é a tela que CRIA a organização que falta.
  if (!activeOrg) redirect("/get-started");

  const { state, onboardedAt } = await loadOnboardingState(activeOrg.orgId);
  if (onboardedAt) redirect("/app/inbox");
  // A mesma regra de sessão do layout de `/app`: quem tem fator prova antes do
  // wizard. Depois dos redirects, para só quem vai VER o wizard pagar a leitura.
  await exigirProvaDeMfa();

  // Os passos que ESTA instalação oferece, com o que já foi resolvido. O
  // indicador não decide mais nada sozinho — ele desenha o que recebe.
  const contexto = await contextoDoOnboarding(activeOrg.orgId);

  // Roteiro guiado (`ONBOARDING_GUIADO=on`): depois das boas-vindas NENHUMA
  // página do wizard é desenhada — nem a casca. Quem chega aqui (voltar do
  // navegador, aba antiga, link salvo, o botão "Continuar" dos formulários) é
  // devolvido ao CRM antes de qualquer tela. O caminho vem do `proxy.ts`
  // (`x-pathname`); sem ele, vale a regra do roteador.
  if (onboardingGuiadoLigado()) {
    const caminho = (await headers()).get("x-pathname") ?? "/onboarding";
    const destino = destinoForaDoWizard(caminho, state, contexto);
    if (destino) redirect(destino);
  }
  const passos = passosVisiveis(contexto).map((p) => ({
    segmento: p.segmento,
    rotulo: rotuloDoPasso(p, contexto),
    cumprido: p.cumprido(state),
  }));

  const isDev = process.env.NODE_ENV !== "production";
  // A barra do protótipo (`.pub__top`) mostra o logotipo do produto (22px).
  // Com marca própria vale o ícone da aba + o nome escrito. `iconeDaAba` é a mesma resolução
  // de `app/icon.tsx` — arquivo subido em Marca › ícone da aba, com fallback
  // para o ladrilho desenhado quando não há upload.
  //
  // Sem ícone subido e sem marca própria, o `/icon` desenharia o símbolo do
  // produto num PNG sempre claro. Aí vale o SVG inline, que acompanha o tema:
  // a marca padrão não muda de cara. A condição é a MESMA de `app/icon.tsx`
  // (`marcaDaSaida(null)`, banco acima do `.env`). Nenhuma das duas lança.
  const linhaDaMarca = await marcaDaInstalacao();
  const iconeUrl = iconeDaAba(linhaDaMarca?.favicon_path, baseDoStorage());
  const marcaDoIcone = await marcaDaSaida(null);
  const simboloDoProduto =
    iconeUrl === ICONE_DESENHADO &&
    marcaEhADoProduto({ name: marcaDoIcone.nome, logoUrl: marcaDoIcone.logoUrl });

  return (
    <IdiomaProvider locale={user.idioma}>
      {/* `#/onboarding` do protótipo (`.pub`): barra com a marca e, à direita,
          "Ir para outra organização", "Pular tudo (DEV)" e o tema; embaixo a
          caixa larga com o nome da empresa, as etapas e o passo. */}
      <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-background">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3.5">
          {/* O nome da organização está na caixa — a marca aqui é só assinatura. */}
          {simboloDoProduto ? (
            <LogotipoDoProduto nome={marcaDoIcone.nome} className="h-[22px] w-auto" />
          ) : (
            <span className="flex items-center gap-2">
              {/* <img> em vez de next/image de propósito, mesmo motivo de
                  `components/shell/Sidebar.tsx`: a URL vem de quem hospeda (banco),
                  fora da allowlist de domínios fechada no build da imagem pré-buildada. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={iconeUrl}
                alt=""
                aria-hidden
                decoding="async"
                className="h-[22px] w-[22px] rounded-sm object-contain"
              />
              <span className="font-display text-base font-semibold">{marcaDoIcone.nome}</span>
            </span>
          )}
          <div className="flex items-center gap-1">
            {/*
              A SAÍDA, para quem tem outra organização. Ver o cabeçalho de
              `OutrasOrganizacoes`: sem ela, trocar de organização pelo seletor
              do topo levava a um wizard sem porta de volta — o layout de `/app`
              sai da árvore e leva o `TenantSwitcher` junto.
            */}
            <OutrasOrganizacoes
              outras={user.organizations
                .filter((o) => o.organization_id !== activeOrg.orgId)
                .map((o) => ({ id: o.organization_id, nome: o.organization_name }))}
            />
            {isDev ? <SkipToEnd /> : null}
            <BotaoDoTema rotulo={traduzir("Alternar tema", user.idioma)} />
          </div>
        </header>
        <main id="main" className="grid place-items-center px-4 py-6">
          <div className="grid w-full max-w-[880px] gap-4 [&>*]:min-w-0">
            <SoNosPassos>
              <p data-testid="onboarding-nome-da-organizacao" className="text-[13px] font-semibold text-text-muted">
                {activeOrg.name}
              </p>
              <Stepper passos={passos} />
            </SoNosPassos>
            <PassosDoOnboarding segmentos={passos.map((p) => p.segmento)}>{children}</PassosDoOnboarding>
          </div>
        </main>
      </div>
    </IdiomaProvider>
  );
}
