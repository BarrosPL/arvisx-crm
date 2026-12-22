"use client";

/**
 * Os cartões do HUD do Vix, como no desenho aprovado ("opção A",
 * `analise-vix/vix-hud/hud-claro.html`): Seu teste, O que posso pedir (à
 * esquerda, com a implantação entre eles), Saúde do sistema, Agentes e Últimos
 * pedidos ao Vix (à direita, com os avisos). Os números vêm de
 * `/api/v1/assistente/painel` (lidos do banco); cartão sem dado não aparece.
 *
 * Nada aqui age sobre o cliente final: os botões levam a uma tela do CRM ou
 * mandam uma pergunta ao próprio Vix.
 */
import { useState, type ReactNode } from "react";
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import type { PainelDoHud } from "@/lib/assistente/painel-do-hud";
import { ArrowElbowDownRight, ClockCounterClockwise, Heartbeat, Hourglass, Robot, Sparkle } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

function Cabeca({ icone, titulo, meta }: { icone: ReactNode; titulo: string; meta?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="vix-hud-cor flex shrink-0" aria-hidden>
        {icone}
      </span>
      <h3 className="vix-hud-mono flex-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--vix-forte)]">{titulo}</h3>
      {meta != null && <span className="vix-hud-mono vix-hud-apagado text-[11px]">{meta}</span>}
    </div>
  );
}

function diaMes(iso: string, tag: string): string {
  return new Date(iso).toLocaleDateString(tag, { day: "2-digit", month: "2-digit" });
}

/** "hoje, 14:32", "ontem, 18:05" ou "20/12, 09:10": quando o agente foi testado no simulador. */
export function quandoFoiTestado(iso: string, tag: string, t: (s: string) => string, agora: Date = new Date()): string {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" });
  const inicioDeHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const dia = d.getTime() >= inicioDeHoje ? t("hoje") : d.getTime() >= inicioDeHoje - 86_400_000 ? t("ontem") : diaMes(iso, tag);
  return `${dia}, ${hora}`;
}

export function CartaoSeuTeste({ teste }: { teste: NonNullable<PainelDoHud["teste"]> }) {
  const t = useT();
  const tag = useTagDeIdioma();
  const total = teste.dias_totais ?? Math.max(teste.dias_restantes, 1);
  const usados = Math.max(0, total - teste.dias_restantes);
  return (
    <section className="p-4" data-testid="vix-cartao-teste" aria-label={t("Seu teste")}>
      <Cabeca icone={<Hourglass size={14} />} titulo={t("Seu teste")} meta={teste.dias_totais ? `${teste.dias_totais} ${t("dias")}` : null} />
      <p className="mt-3 flex items-baseline gap-2">
        <span className="font-display text-[28px] font-semibold leading-none text-[var(--vix-forte)]">{teste.dias_restantes}</span>
        <span className="text-[13px]">
          <span className="vix-hud-mono">{teste.dias_restantes === 1 ? t("dia") : t("dias")}</span> {t("restantes")}
        </span>
      </p>
      <div className="mt-3 flex gap-1.5" aria-hidden>
        {Array.from({ length: Math.min(total, 30) }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full",
              i < usados ? "bg-[var(--vix-apagado)] opacity-50" : i === usados ? "bg-[var(--vix-h)]" : "bg-[var(--vix-linha)]",
            )}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-[12px]">
        <span className="vix-hud-apagado">
          {t("Termina em")} {diaMes(teste.termina_em, tag)}
        </span>
        <Link href="/app/settings/billing" className="font-semibold text-[var(--vix-h)] hover:underline">
          {t("Ver planos")}
        </Link>
      </div>
    </section>
  );
}

/** Categorias e sugestões fixas do "O que posso pedir": perguntas ao Vix, de qualquer nicho. */
function sugestoes(t: (s: string) => string): ReadonlyArray<{ categoria: string; rotulo: string; pedidos: readonly string[] }> {
  return [
    { categoria: "agenda", rotulo: t("Agenda"), pedidos: [t("Mudar os horários de atendimento da agenda"), t("Criar um tipo de agendamento")] },
    { categoria: "agentes", rotulo: t("Agentes"), pedidos: [t("Criar um agente de atendimento"), t("Ensinar o agente sobre a minha empresa")] },
    { categoria: "funil", rotulo: t("Funil"), pedidos: [t("Montar meu funil de vendas"), t("Adicionar uma etapa ao funil")] },
    { categoria: "conexoes", rotulo: t("Conexões"), pedidos: [t("Por que meu WhatsApp não recebe?"), t("Conectar outro canal de atendimento")] },
  ];
}

export function CartaoOQuePossoPedir({ aoPedir }: { aoPedir: (pedido: string) => void }) {
  const t = useT();
  const [categoria, setCategoria] = useState<string | null>(null);
  const SUGESTOES = sugestoes(t);
  const pedidos = categoria
    ? (SUGESTOES.find((s) => s.categoria === categoria)?.pedidos ?? [])
    : SUGESTOES.map((s) => s.pedidos[0]!);
  return (
    <section className="p-4" data-testid="vix-cartao-pedir" aria-label={t("O que posso pedir")}>
      <Cabeca icone={<Sparkle size={14} />} titulo={t("O que posso pedir")} />
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("Assuntos")}>
        {SUGESTOES.map((s) => (
          <button
            key={s.categoria}
            type="button"
            aria-pressed={categoria === s.categoria}
            onClick={() => setCategoria(categoria === s.categoria ? null : s.categoria)}
            className={cn(
              "min-h-8 rounded-full border px-2.5 text-[12px] md:min-h-0 md:py-0.5",
              categoria === s.categoria
                ? "border-[var(--vix-h)] bg-[color-mix(in_srgb,var(--vix-h)_10%,transparent)] text-[var(--vix-h)]"
                : "border-[var(--vix-linha)] text-[var(--vix-apagado)] hover:text-[var(--vix-texto)]",
            )}
          >
            {s.rotulo}
          </button>
        ))}
      </div>
      <ul className="mt-2">
        {pedidos.map((p) => (
          <li key={p}>
            <button
              type="button"
              data-testid="vix-sugestao"
              onClick={() => aoPedir(p)}
              className="flex min-h-11 w-full items-center gap-2.5 text-left text-[13px] hover:text-[var(--vix-h)] md:min-h-10"
            >
              <ArrowElbowDownRight size={13} aria-hidden className="vix-hud-apagado shrink-0" />
              {p}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Anel({ valor, total, rotulo, legenda, alerta }: { valor: string; total: number; rotulo: string; legenda: string; alerta: boolean }) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const fracao = Math.max(0, Math.min(1, total));
  return (
    <div className="flex flex-col items-center text-center">
      <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden>
        <circle cx="29" cy="29" r={r} fill="none" stroke="var(--vix-linha)" strokeWidth="4" />
        <circle
          cx="29"
          cy="29"
          r={r}
          fill="none"
          stroke={alerta ? "var(--vix-ambar)" : "var(--vix-h)"}
          strokeWidth="4"
          strokeDasharray={`${c * fracao} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 29 29)"
        />
        <text x="29" y="33" textAnchor="middle" className="vix-hud-mono" fontSize="12" fontWeight="600" fill="var(--vix-forte)">
          {valor}
        </text>
      </svg>
      <p className="mt-1.5 text-[12.5px] font-medium text-[var(--vix-forte)]">{rotulo}</p>
      <p className={cn("text-[11px]", alerta ? "text-[var(--vix-ambar)]" : "vix-hud-apagado")}>{legenda}</p>
    </div>
  );
}

export function CartaoSaude({ saude }: { saude: NonNullable<PainelDoHud["saude"]> }) {
  const t = useT();
  const { canais, agentes, agenda } = saude;
  const canaisFora = canais.total - canais.conectados;
  return (
    <section className="p-4" data-testid="vix-cartao-saude" aria-label={t("Saúde do sistema")}>
      <Cabeca icone={<Heartbeat size={14} />} titulo={t("Saúde do sistema")} meta={t("agora")} />
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Anel
          valor={canais.total === 0 ? "0" : `${Math.round((canais.conectados / canais.total) * 100)}`}
          total={canais.total === 0 ? 0 : canais.conectados / canais.total}
          rotulo={t("Canais")}
          legenda={canais.total === 0 ? t("Nenhum ainda") : canaisFora === 0 ? t("Conectado") : `${canaisFora} ${t("fora do ar")}`}
          alerta={canaisFora > 0}
        />
        <Anel
          valor={`${agentes.no_ar}/${agentes.total}`}
          total={agentes.total === 0 ? 0 : agentes.no_ar / agentes.total}
          rotulo={t("Agentes")}
          legenda={agentes.total === 0 ? t("Nenhum ainda") : t("Ativos")}
          alerta={agentes.total > 0 && agentes.no_ar < agentes.total}
        />
        {agenda && (
          <Anel
            valor={agenda.total === 0 ? "0" : `${Math.round((agenda.em_ordem / agenda.total) * 100)}`}
            total={agenda.total === 0 ? 0 : agenda.em_ordem / agenda.total}
            rotulo={t("Agenda")}
            legenda={
              agenda.total === 0
                ? t("Nenhum ainda")
                : agenda.avisos === 0
                  ? t("Em ordem")
                  : agenda.avisos === 1
                    ? t("1 aviso")
                    : t("{n} avisos").replace("{n}", String(agenda.avisos))
            }
            alerta={agenda.avisos > 0}
          />
        )}
      </div>
    </section>
  );
}

export function CartaoAgentes({ agentes }: { agentes: NonNullable<PainelDoHud["agentes"]> }) {
  const t = useT();
  const tag = useTagDeIdioma();
  const ativos = agentes.lista.filter((a) => a.no_ar).length;
  const maior = Math.max(1, ...agentes.por_dia);
  const soma = agentes.por_dia.reduce((a, b) => a + b, 0);
  return (
    <section className="p-4" data-testid="vix-cartao-agentes" aria-label={t("Agentes")}>
      <Cabeca icone={<Robot size={14} />} titulo={t("Agentes")} meta={`${ativos} ${t("ativos")}`} />
      <ul className="mt-2 divide-y divide-[var(--vix-linha)]">
        {agentes.lista.map((a) => (
          <li key={a.id}>
            <Link href={`/app/ai/agents/${a.id}`} className="flex items-center gap-3 py-2.5 hover:text-[var(--vix-h)]">
              <span className="vix-hud-cor flex size-7 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--vix-h)_10%,transparent)]" aria-hidden>
                <Robot size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-[var(--vix-forte)]">{a.nome}</span>
                <span className="vix-hud-apagado block truncate text-[11.5px]" data-testid="vix-agente-testado">
                  {t("Simulador")}: {a.testado_em ? quandoFoiTestado(a.testado_em, tag, t) : t("ainda não testado")}
                </span>
              </span>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                  a.no_ar
                    ? "bg-[color-mix(in_srgb,var(--vix-ok)_14%,transparent)] text-[var(--vix-ok)]"
                    : "bg-[color-mix(in_srgb,var(--vix-apagado)_14%,transparent)] text-[var(--vix-apagado)]",
                )}
              >
                <span aria-hidden className="size-1.5 rounded-full bg-current" />
                {a.no_ar ? t("Ativo") : t("Pausado")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {agentes.por_dia.length === 7 && (
        <div className="mt-3">
          <div className="flex h-9 items-end gap-1.5" aria-hidden>
            {agentes.por_dia.map((n, i) => (
              <span
                key={i}
                className={cn("flex-1 rounded-[2px]", i === 6 ? "bg-[var(--vix-h)]" : "bg-[color-mix(in_srgb,var(--vix-h)_30%,transparent)]")}
                style={{ height: `${Math.max(8, (n / maior) * 100)}%` }}
              />
            ))}
          </div>
          <p className="vix-hud-apagado mt-1.5 flex justify-between text-[11px]">
            <span>{t("Conversas atendidas · 7 dias")}</span>
            <span className="vix-hud-mono">{soma}</span>
          </p>
        </div>
      )}
    </section>
  );
}

export function CartaoUltimosPedidos({
  pedidos,
  aoAbrir,
}: {
  pedidos: NonNullable<PainelDoHud["pedidos"]>;
  aoAbrir: (id: string) => void;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  if (pedidos.length === 0) return null;
  const hoje = new Date().toDateString();
  return (
    <section className="p-4" data-testid="vix-cartao-pedidos" aria-label={t("Últimos pedidos ao Vix")}>
      <Cabeca icone={<ClockCounterClockwise size={14} />} titulo={t("Últimos pedidos ao Vix")} />
      <ul className="mt-2">
        {pedidos.map((p) => {
          const d = new Date(p.quando);
          const quando =
            d.toDateString() === hoje ? d.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" }) : diaMes(p.quando, tag);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => aoAbrir(p.id)}
                className="flex min-h-10 w-full items-center gap-3 text-left text-[13px] hover:text-[var(--vix-h)]"
              >
                <span className="vix-hud-mono vix-hud-apagado w-10 shrink-0 text-[11.5px]">{quando}</span>
                <span className="truncate">{p.titulo}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
