"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { useT } from "@/hooks/i18n/useT";

import { Button } from "@/components/ui/button";
import { PedidoDeEstrela } from "@/components/branding/PedidoDeEstrela";
import { finishOnboarding } from "@/app/actions/onboarding/finishOnboarding";
import type { ItemDoResumo } from "@/lib/onboarding/passos";
import type { PecaDoSistema } from "@/lib/onboarding/o-que-mais-existe";
import { CaretRight, Check, X } from "@/lib/ui/icons";
import { NAV_DESTINATIONS } from "@/lib/navigation/registry";

// O ícone de cada peça é o mesmo do menu — o registro é a fonte.
const ICONE_POR_HREF = new Map(NAV_DESTINATIONS.map((d) => [d.href as string, d.icon]));

export function DoneClient({
  itens,
  pecas,
  noAr,
  iaNoPlano = true,
  mostrarBlueprint = false,
  enderecoDaEstrela = null,
}: {
  itens: ItemDoResumo[];
  pecas: PecaDoSistema[];
  /**
   * Existe ao menos um agente PUBLICADO nesta organização (não-arquivado, com
   * `published_version_id`)? É a página que lê o banco e passa — este componente
   * é cliente e não tem como perguntar sem um fetch que faria a tela piscar.
   */
  noAr: boolean;
  /**
   * O plano da empresa inclui os agentes de IA? No plano sem IA (quando o
   * cadastro do plano tira as telas de IA) o roteiro não montou funcionário nenhum, então a tela fala da
   * empresa — e `noAr` não decide nada, porque não há agente para publicar.
   */
  iaNoPlano?: boolean;
  /**
   * O passo OPCIONAL de configuração pronta (#1941) ainda está disponível?
   * Ausente/false não muda nada para quem não usa: o wizard termina igual.
   */
  mostrarBlueprint?: boolean;
  /**
   * Preenchido só quando a página decidiu que o pedido de estrela pode
   * aparecer (dono da instalação, marca do produto, atendente no ar).
   */
  enderecoDaEstrela?: string | null;
}) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const pendentes = itens.filter((i) => !i.feito);
  /**
   * O passo da IA ficou de fora (pulado ou nunca feito)? Sem ele não há
   * atendente treinado, e a frase antiga dizia "já está de pé" do mesmo jeito.
   */
  const semIa = itens.some((i) => i.segmento === "setup-ai" && !i.feito);

  /**
   * A CONCORDÂNCIA COM A REALIDADE.
   *
   * O fim do wizard era uma frase fixa: "Tudo pronto! Seu funcionário já está
   * de pé" — dita também para quem pulou o passo da IA e para quem ficou com o
   * atendente em rascunho. O wizard prometia o que não tinha entregue, e a
   * pessoa só descobria isso no primeiro cliente que ninguém respondeu.
   *
   * O que decide é o BANCO (`noAr`), não a contagem de pendências: publicar é
   * o que coloca o atendente no ar, e pular um passo que não depende da IA
   * (telefone, equipe) não tira ninguém do ar.
   */
  const titulo = !iaNoPlano || noAr ? t("Tudo pronto!") : t("Quase lá!");
  const resumo = !iaNoPlano
    ? pendentes.length === 0
      ? t("Sua empresa está pronta: conecte, atenda e acompanhe tudo pelo Inbox.")
      : t("Sua empresa já pode começar. O que ficou para depois continua te esperando.")
    : !noAr
    ? semIa
      ? t("O passo da IA ficou para depois: ele ainda não foi treinado nem colocado no ar.")
      : t("Ele já foi treinado, mas o atendimento ainda não foi publicado — ele segue em rascunho.")
    : pendentes.length === 0
      ? t("Seu funcionário está montado. Daqui em diante é só acompanhar.")
      : t("Seu funcionário já está de pé. O que ficou para depois continua te esperando.");

  // Protótipo `#/onboarding/pronto`: título e frase à esquerda, a lista dos
  // passos (ícone em quadro de 40px), o cartão "O que mais tem aqui" e o botão.
  return (
    <div className="grid gap-4 [&>*]:min-w-0">
      <header>
        <h2 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.025em]">{titulo}</h2>
        <p className="mt-1.5 text-text-muted">{resumo}</p>
        {!iaNoPlano ? (
          <p className="mt-1.5 text-[13px] text-muted-foreground" data-ia-fora-do-plano>
            <a href="/app/settings/billing" className="underline underline-offset-2">
              {t("Os agentes de IA não estão no plano da sua empresa.")}
            </a>
          </p>
        ) : null}
      </header>

      <ul className="m-0 list-none p-0">
        {itens.map((it) => (
          <li key={it.segmento} className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3">
            <span
              aria-hidden
              className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
            >
              {it.feito ? <Check size={16} /> : <X size={16} />}
            </span>
            <span className={"min-w-0 flex-1 text-sm font-semibold " + (it.feito ? "" : "text-text-muted")}>
              {t(it.rotulo)}
              {/*
                "Pulado" é escolha da pessoa; "ainda não" é o que ela não
                chegou a fazer. Antes tudo que não estivesse feito virava
                "(pulado)", inclusive passo que a instalação nunca ofereceu —
                o wizard cobrando o que ninguém pediu.
              */}
              {it.pulado ? ` (${t("você pulou")})` : it.feito ? "" : ` (${t("ainda não")})`}
            </span>
          </li>
        ))}
      </ul>

      {/*
        O wizard acabava aqui, com um botão que entregava a pessoa numa caixa de
        conversas vazia. Ela tinha acabado de montar um funcionário e não fazia
        ideia de que existe um lugar onde ele pede ajuda, outro que mostra quem
        esfriou, outro onde ele propõe as próprias melhorias. Descobrir isso
        ficava por conta da curiosidade — e quase ninguém volta para explorar
        menu.
      */}
      <section className="flex flex-col gap-3 rounded-md border border-border bg-surface p-5">
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-base leading-tight font-semibold">{t("O que mais tem aqui")}</h3>
          <p className="text-[13px] text-muted-foreground">
            {t("Você não precisa mexer em nada disso agora. É só para saber que existe.")}
          </p>
        </div>
        {/*
          Cada peça abre e mostra COMO funciona, em passos. Uma frase basta para
          dizer que a peça existe; não basta para o follow-up, que é a peça mais
          técnica do produto e a que mais assusta pelo nome — quem lê "volta a
          falar com quem sumiu" sem saber que o retorno PARA quando o cliente
          responde imagina um robô perseguindo cliente, e desliga justamente o
          que mais recupera venda.

          Fechado por padrão: quem acabou de montar o funcionário não precisa ler
          seis tutoriais agora. O que ele precisa é saber que a explicação existe
          e está a um clique. (No protótipo o "Como funciona" é um só, no fim do
          cartão; aqui cada peça tem o seu — desvio registrado no PLANO.)
        */}
        <ul className="m-0 list-none p-0">
          {pecas.map((p) => {
            const Icone = ICONE_POR_HREF.get(p.href);
            return (
              <li key={p.href} className="flex min-h-14 items-start gap-3 border-b border-border px-4 py-3">
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
                >
                  {Icone ? <Icone size={18} /> : null}
                </span>
                <div className="min-w-0 flex-1">
                  <a href={p.href} className="text-sm font-semibold underline-offset-2 hover:underline">
                    {t(p.comoChamar)}
                  </a>
                  <span className="ml-1 text-[13px] text-muted-foreground">({t(p.label)})</span>
                  <p className="text-[13px] text-muted-foreground">{t(p.porQue)}</p>

                  <details className="group mt-1">
                    <summary className="cursor-pointer text-[13px]">{t("Como funciona")}</summary>
                    <ol className="mt-2 grid gap-2.5">
                      {p.comoFunciona.map((passo, i) => (
                        <li key={passo} className="flex gap-2.5 text-[13px]">
                          <span
                            aria-hidden
                            className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--color-ouro-fundo)] font-mono text-[13px] font-semibold text-ouro-texto"
                          >
                            {i + 1}
                          </span>
                          <span className="pt-1">{t(passo)}</span>
                        </li>
                      ))}
                    </ol>
                  </details>
                </div>
                <CaretRight aria-hidden size={16} className="mt-3 shrink-0 text-text-muted" />
              </li>
            );
          })}
        </ul>
      </section>

      {/* O passo OPCIONAL de configuração pronta (#1941): não entra no
          indicador nem no resumo; quem não quiser simplesmente ignora. */}
      {mostrarBlueprint ? (
        <section className="flex flex-col gap-3 rounded-md border border-border bg-surface p-5">
          <div className="flex flex-col gap-1.5">
            <h3 className="font-display text-base leading-tight font-semibold">
              {t("Uma configuração pronta para o seu negócio")}
            </h3>
            <p className="text-[13px] text-muted-foreground">
              {t(
                "Respostas rápidas para o WhatsApp, já ajustadas ao que você contou. Você revisa antes de aplicar.",
              )}
            </p>
          </div>
          <div>
            <Button variant="secondary" size="sm" asChild>
              <a href="/onboarding/configuracao">{t("Montar uma configuração pronta")}</a>
            </Button>
          </div>
        </section>
      ) : null}

      {/* Depois do resumo e antes do botão: quem acabou de montar o atendente
          vê primeiro o que montou; o pedido não disputa a primeira dobra. */}
      {noAr && enderecoDaEstrela ? <PedidoDeEstrela endereco={enderecoDaEstrela} /> : null}

      {/* ArvisX: o rodapé segue o protótipo Órbita (botão solto, sem a borda do
          `OnboardingActions`); só a marca de teste do upstream é a mesma. */}
      <div data-testid="onboarding-acoes">
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await finishOnboarding();
              if (res && !res.ok) toast.error(`${t("Falha:")} ${res.error}`);
            })
          }
        >
          {pending ? t("Finalizando...") : t("Começar a usar")}
        </Button>
      </div>
    </div>
  );
}
