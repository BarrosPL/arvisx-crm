"use client";

/**
 * O VIX COM O PAINEL FECHADO: o orbe numa pílula na cor do botão principal do CRM, no canto da tela.
 *
 * O próprio botão conta o estado do Vix, sem abrir nada (escolha do dono do produto
 * em 07/12/2026, protótipo `docs/arvisx/prototipo/vix-painel/fechado-e-onboarding.html`):
 *  - em repouso: o orbe gira devagar; ao passar o mouse aparece "VIX" e o atalho;
 *  - implantação: um anel de progresso em volta do orbe (passos feitos / total);
 *  - aviso da conta: um ponto âmbar, e um balão uma vez por sessão;
 *  - convite: um balão com o próximo passo, no lugar de abrir o painel inteiro;
 *  - resumo do dia: na primeira entrada do dia, um balão com 3 números da conta;
 *  - trabalhando: "Pensando…" enquanto a resposta corre com o painel fechado, e
 *    "Resposta pronta" quando ela termina, até a pessoa abrir.
 *
 * Só desenha e chama de volta: quem decide quando convidar ou avisar é o painel.
 */
import { CheckCircle, RocketLaunch, SunHorizon, Warning, X } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

import { OrbeDoVix } from "./OrbeDoVix";
import type { EstadoDoOrbe } from "./orbe-modelo";

export interface BalaoDoVix {
  tom: "convite" | "aviso" | "resumo";
  titulo: string;
  texto: string;
  /** Resumo do dia: os números no lugar do texto. */
  numeros?: { chave: string; valor: string; rotulo: string }[];
  acao: string;
  aoAceitar: () => void;
  /** Rótulo do segundo botão ("Depois"); sem ele, só o X fecha. */
  dispensar?: string;
  aoDispensar: () => void;
}

const RAIO_DO_ANEL = 24.5;
const VOLTA_DO_ANEL = 2 * Math.PI * RAIO_DO_ANEL;

export function LancadorDoVix({
  escondido,
  estadoDoOrbe,
  tecla,
  progresso,
  temAviso,
  rotuloFixo,
  balao,
  faixa,
  aoAbrir,
}: {
  escondido: boolean;
  estadoDoOrbe: EstadoDoOrbe;
  tecla: string;
  /** Implantação em andamento: o anel em volta do orbe. */
  progresso: { feitos: number; total: number } | null;
  temAviso: boolean;
  /** "Pensando…" ou "Resposta pronta": fica escrito ao lado do orbe. */
  rotuloFixo: string | null;
  balao: BalaoDoVix | null;
  /** Uma frase curta no alto da tela (passo concluído). */
  faixa: string | null;
  aoAbrir: () => void;
}) {
  const t = useT();
  const fracao = progresso && progresso.total > 0 ? Math.min(1, progresso.feitos / progresso.total) : 0;
  const rotulo =
    rotuloFixo ??
    (progresso
      ? t("Implantação {feitos}/{total}").replace("{feitos}", String(progresso.feitos)).replace("{total}", String(progresso.total))
      : "VIX");

  return (
    <div className="vix-hud">
      {faixa && (
        <div
          role="status"
          data-testid="vix-faixa-feito"
          className="vix-faixa-feito vix-hud-entra vix-hud-corte-p fixed left-1/2 top-4 z-[60] flex -translate-x-1/2 items-center gap-2 px-4 py-2 text-[13px] text-[var(--vix-texto)]"
        >
          <CheckCircle size={18} weight="fill" aria-hidden className="text-[var(--vix-ok)]" />
          {faixa}
        </div>
      )}

      {!escondido && balao && (
        <div
          role={balao.tom === "aviso" ? "alert" : "dialog"}
          aria-label={balao.titulo}
          data-testid={balao.tom === "aviso" ? "vix-balao-aviso" : balao.tom === "resumo" ? "vix-balao-resumo" : "vix-convite"}
          data-tom={balao.tom}
          className="vix-balao vix-hud-entra vix-hud-corte fixed bottom-36 right-4 z-40 w-[min(300px,calc(100vw-32px))] px-4 py-3 text-[13px] leading-relaxed md:bottom-[84px] md:right-6"
        >
          <button
            type="button"
            aria-label={t("Fechar")}
            onClick={balao.aoDispensar}
            className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center text-[var(--vix-apagado)] hover:text-[var(--vix-h)]"
          >
            <X size={14} aria-hidden />
          </button>
          <p
            className={cn(
              "vix-hud-mono mb-1 flex items-center gap-1.5 pr-6 text-[10.5px] uppercase tracking-[0.1em]",
              balao.tom === "aviso" ? "text-[var(--vix-ambar)]" : "text-[var(--vix-h)]",
            )}
          >
            {balao.tom === "aviso" ? (
              <Warning size={12} aria-hidden />
            ) : balao.tom === "resumo" ? (
              <SunHorizon size={12} aria-hidden />
            ) : (
              <RocketLaunch size={12} aria-hidden />
            )}
            {balao.titulo}
          </p>
          {balao.numeros ? (
            <ul className="flex flex-col gap-1 pr-4" data-testid="vix-balao-numeros">
              {balao.numeros.map((n) => (
                <li key={n.chave} className="flex items-baseline gap-2 text-[var(--vix-texto)]">
                  <b className="min-w-[2ch] text-[15px] font-semibold text-[var(--vix-forte)]">{n.valor}</b>
                  <span>{n.rotulo}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pr-4 text-[var(--vix-texto)]">{balao.texto}</p>
          )}
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={balao.aoAceitar}
              className={cn(
                "min-h-9 rounded-full px-3.5 text-[12.5px] font-semibold",
                balao.tom === "aviso" ? "bg-[var(--vix-ambar)] text-[var(--vix-fundo)]" : "vix-hud-primario",
              )}
            >
              {balao.acao}
            </button>
            {balao.dispensar && (
              <button type="button" onClick={balao.aoDispensar} className="vix-hud-secundario min-h-9 rounded-full px-3.5 text-[12.5px] font-semibold">
                {balao.dispensar}
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        data-testid="vix-botao"
        data-progresso={progresso ? `${progresso.feitos}/${progresso.total}` : undefined}
        data-aviso={temAviso ? "sim" : undefined}
        aria-label={t("Abrir o assistente")}
        title={t("Assistente ({tecla}+J)").replace("{tecla}", tecla)}
        onClick={aoAbrir}
        data-rotulo-fixo={rotuloFixo ? "sim" : "nao"}
        className={cn(
          "vix-lancador fixed bottom-20 right-4 z-40 flex items-center rounded-full p-[3px] md:bottom-6 md:right-6",
          "focus-visible:outline-hidden",
          escondido && "hidden",
        )}
      >
        <span className="relative flex h-[46px] w-[46px] shrink-0 items-center justify-center">
          {progresso && (
            <svg aria-hidden viewBox="0 0 52 52" className="pointer-events-none absolute -inset-[3px] h-[52px] w-[52px]" data-testid="vix-botao-anel">
              <circle cx="26" cy="26" r={RAIO_DO_ANEL} fill="none" stroke="color-mix(in srgb, var(--vix-sobre-h) 25%, transparent)" strokeWidth="2.5" />
              <circle
                cx="26"
                cy="26"
                r={RAIO_DO_ANEL}
                fill="none"
                stroke="var(--vix-marca)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={`${VOLTA_DO_ANEL * fracao} ${VOLTA_DO_ANEL}`}
                transform="rotate(-90 26 26)"
                style={{ transition: "stroke-dasharray 600ms ease" }}
              />
            </svg>
          )}
          <span className="vix-hud-cor inline-flex">
            <OrbeDoVix estado={estadoDoOrbe} tamanho={40} variante="marca" corDoArco="var(--vix-marca)" classeDaCor="vix-hud-sobre" />
          </span>
          {temAviso && <span aria-hidden className="vix-lancador-aviso absolute -right-0.5 top-0 h-3 w-3 rounded-full" />}
        </span>
        <span className="vix-lancador-rotulo vix-hud-mono text-[11.5px] uppercase tracking-[0.2em]">
          {rotulo}
          {!rotuloFixo && !progresso && (
            <kbd className="ml-2 rounded-sm border border-[var(--vix-linha)] px-1 text-[10px] tracking-normal text-[var(--vix-apagado)]">
              {tecla} J
            </kbd>
          )}
        </span>
      </button>
    </div>
  );
}
