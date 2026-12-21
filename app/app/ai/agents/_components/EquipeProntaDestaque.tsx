"use client";

import Link from "next/link";

import { useVixPresente, abrirOVix } from "@/components/assistente/presenca";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { ArrowRight, CalendarBlank, ChatsCircle, ClockCountdown, FileText, Sparkle } from "@/lib/ui/icons";

/**
 * O destaque da Equipe de IA pronta em IA › Agentes.
 *
 * Só aparece para quem TEM a tela no plano e ainda NÃO instalou a equipe (quem
 * decide é a página). `vazio` = a empresa não tem agente nenhum: o cartão é a
 * porta de entrada da tela. `compacto` = já tem agentes por conta própria: uma
 * faixa que mostra a opção sem tomar a tela.
 *
 * O botão do Vix só existe quando o painel do Vix está montado nesta sessão.
 */
export function EquipeProntaDestaque({ modo }: { modo: "vazio" | "compacto" }) {
  const t = useT();
  const vixPresente = useVixPresente();

  const agentes = [
    { icone: ChatsCircle, nome: t("Atendimento"), texto: t("Responde, tira dúvidas e qualifica o contato.") },
    { icone: CalendarBlank, nome: t("Agendamento"), texto: t("Marca, confirma e remarca pela agenda.") },
    { icone: FileText, nome: t("Propostas"), texto: t("Envia a proposta que a sua equipe aprovou.") },
    { icone: ClockCountdown, nome: t("Recuperação de vendas"), texto: t("Retoma quem parou de responder.") },
  ];

  const acoes = (
    <div className="flex flex-wrap items-center gap-3" data-testid="atalho-equipe-pronta">
      <Button asChild size={modo === "vazio" ? "lg" : "default"}>
        <Link href="/app/ai/equipe-pronta">
          {t("Montar minha equipe em minutos")} <ArrowRight size={16} aria-hidden className="ml-2" />
        </Link>
      </Button>
      {vixPresente ? (
        <Button type="button" variant="outline" size={modo === "vazio" ? "lg" : "default"} onClick={abrirOVix}>
          <Sparkle size={16} aria-hidden className="mr-2" /> {t("Quero que o Vix me guie")}
        </Button>
      ) : null}
    </div>
  );

  if (modo === "compacto") {
    // Protótipo `#/agentes`: cartão com título, frase, os quatro papéis em
    // etiqueta de ouro com a frase de cada um, e os dois botões.
    return (
      <section
        className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5"
        data-testid="equipe-pronta-destaque"
        data-modo="compacto"
      >
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{t("Equipe de IA pronta: quatro agentes para instalar em minutos")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("Atendimento, agendamento, propostas e recuperação de vendas, com a revisão por perguntas e tudo em ensaio até você ativar.")}
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {agentes.map((a) => (
            <li key={a.nome} className="text-sm">
              <span className="mr-1.5 inline-flex min-h-6 items-center rounded-[5px] bg-ouro-fundo px-2 text-xs font-semibold text-ouro-texto">
                {a.nome}
              </span>
              <span className="text-muted-foreground">{a.texto}</span>
            </li>
          ))}
        </ul>
        {acoes}
      </section>
    );
  }

  return (
    <section
      className="space-y-5 rounded-lg border border-border bg-surface p-6 shadow-sm"
      data-testid="equipe-pronta-destaque"
      data-modo="vazio"
    >
      <div className="space-y-2">
        <p className="inline-flex items-center gap-1.5 rounded-[5px] bg-ouro-fundo px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-ouro-texto">
          <Sparkle size={12} aria-hidden /> {t("Recomendado para começar")}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight">{t("Comece com uma equipe de quatro agentes pronta")}</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("Você responde algumas perguntas sobre o seu negócio, revisa o que cada agente vai dizer e liga quando quiser. Nada fala com os seus clientes antes disso.")}
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {agentes.map((a) => (
          <li key={a.nome} className="space-y-1.5 rounded-md border border-border bg-surface-elevated p-4">
            <span className="inline-grid h-9 w-9 place-items-center rounded-sm bg-ouro-fundo text-ouro-texto">
              <a.icone size={20} aria-hidden />
            </span>
            <p className="font-semibold">{a.nome}</p>
            <p className="text-sm text-muted-foreground">{a.texto}</p>
          </li>
        ))}
      </ul>
      {acoes}
      <p className="text-xs text-muted-foreground">
        {t("Tudo começa em ensaio: só os telefones de teste falam com os agentes até você ativar.")}
      </p>
    </section>
  );
}
