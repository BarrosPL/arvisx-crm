"use client";

/**
 * O VIX COM O PAINEL FECHADO: os balões (convite, aviso da conta, resumo do dia)
 * e a faixa de passo concluído.
 *
 * Até 21/12/2026 isto era o `LancadorDoVix`, a pílula com o orbe no canto da
 * tela. O dono do produto decidiu deixar só a entrada "Perguntar ao Vix" do
 * menu (`components/shell/PerguntarAoVix.tsx`; no celular ela está no "Mais"),
 * além da paleta (⌘K) e do atalho Ctrl/⌘+J. O botão flutuante saiu, e com ele o
 * anel de progresso, o ponto de aviso e o rótulo "Pensando…"/"Resposta pronta"
 * que moravam nele; o estado continua no painel aberto.
 *
 * Só desenha e chama de volta: quem decide quando convidar ou avisar é o painel.
 */
import { CheckCircle, RocketLaunch, SunHorizon, Warning, X } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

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

export function AvisosDoVix({
  escondido,
  balao,
  faixa,
}: {
  /** O painel está aberto: os balões não aparecem por cima dele. */
  escondido: boolean;
  balao: BalaoDoVix | null;
  /** Uma frase curta no alto da tela (passo concluído). */
  faixa: string | null;
}) {
  const t = useT();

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
          className="vix-balao vix-hud-entra vix-hud-corte fixed bottom-20 right-4 z-40 w-[min(300px,calc(100vw-32px))] px-4 py-3 text-[13px] leading-relaxed md:bottom-6 md:right-6"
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
    </div>
  );
}
