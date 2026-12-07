"use client";

/**
 * A CONDUÇÃO DA IMPLANTAÇÃO PELO VIX — trilha, cartão de guia e fechamento.
 *
 * Protótipo aprovado em 07/12/2026 (`docs/arvisx/prototipo/vix-painel/missao-pronto-resumo.html`):
 *  - TRILHA: no painel, cada passo diz quanto leva e tem dois caminhos, "Me leva até
 *    lá" (o Vix abre a tela e recolhe o painel) e "Faz comigo" (pela conversa). Os
 *    opcionais ficam à parte e não seguram o "pronto";
 *  - CARTÃO DE GUIA: com o painel recolhido, um cartão pequeno no canto mostra o passo
 *    em partes e acompanha o que acontece na tela. Ele sai da frente de janela aberta
 *    em tela estreita (o QR nunca fica coberto);
 *  - PRONTO: uma vez, quando o último passo obrigatório fecha, com os nomes reais.
 *
 * Só desenha e chama de volta: quem decide a ordem e o "feito" é o servidor
 * (`lib/assistente/implantacao.ts`), e quem decide quando mostrar é o painel.
 */
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { ArrowRight, BookOpenText, ChatCircleText, CheckCircle, Kanban, Keyboard, NavigationArrow, SunHorizon, UsersThree, WarningCircle, X } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { passoEhOpcional, ROTULO_CURTO_DO_PASSO, type PassoDaImplantacao } from "@/lib/assistente/passos";
import { cn } from "@/lib/utils";

import { proximoPasso, type ImplantacaoDoPainel } from "./contexto";
import { missaoDoPasso, subpassoAtual, type ContextoDaMissao } from "./missao";

const ctxDa = (i: ImplantacaoDoPainel): ContextoDaMissao => ({ equipePronta: i.equipe_pronta ?? null });

/** A trilha da missão, dentro do painel. */
export function TrilhaDaImplantacao({
  implantacao,
  aoIr,
  aoFazerComigo,
}: {
  implantacao: ImplantacaoDoPainel;
  aoIr: (passo: PassoDaImplantacao) => void;
  aoFazerComigo: (passo: PassoDaImplantacao) => void;
}) {
  const t = useT();
  // A trilha nasce aberta: é ela que diz o que fazer. Fechada, sobra a linha do andamento.
  const [aberta, setAberta] = useState(true);
  const percentual = implantacao.total > 0 ? Math.round((implantacao.feitos / implantacao.total) * 100) : 0;
  const proximo = proximoPasso(implantacao);
  const passos = implantacao.passos ?? [];
  const obrigatorios = passos.filter((p) => !passoEhOpcional(p.passo));
  const opcionais = passos.filter((p) => passoEhOpcional(p.passo));
  const ctx = ctxDa(implantacao);

  return (
    <div className="vix-hud-vidro vix-hud-corte mx-3 mt-3 px-3 py-2.5" data-testid="vix-progresso">
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentual}
          aria-label={t("Andamento da implantação")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
          style={{
            background: `conic-gradient(var(--vix-marca) ${percentual}%, color-mix(in srgb, var(--vix-h) 15%, transparent) 0)`,
          }}
        >
          <span className="vix-hud-mono grid h-8 w-8 place-items-center rounded-full bg-[var(--vix-fundo)] text-[10px] text-[var(--vix-h)]">
            {implantacao.feitos}/{implantacao.total}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="vix-hud-apagado text-[12px]">
            {t("Implantação {feitos} de {total}")
              .replace("{feitos}", String(implantacao.feitos))
              .replace("{total}", String(implantacao.total))}
          </p>
          {proximo && (
            <p className="truncate text-[13px] font-semibold text-[var(--vix-texto)]">
              {t("Próximo:")} {t(ROTULO_CURTO_DO_PASSO[proximo]).charAt(0).toLowerCase() + t(ROTULO_CURTO_DO_PASSO[proximo]).slice(1)}
            </p>
          )}
        </div>
        <button
          type="button"
          aria-expanded={aberta}
          onClick={() => setAberta((v) => !v)}
          className="min-h-11 shrink-0 text-[12px] font-semibold text-[var(--vix-h)] md:min-h-0"
        >
          {aberta ? t("Ocultar") : t("Ver passos")}
        </button>
      </div>

      {aberta && passos.length > 0 && (
        <div data-testid="vix-passos" className="mt-2.5">
          <ol className="vix-trilha">
            {obrigatorios.map((p, i) => {
              const feito = p.situacao === "feito";
              const atual = p.passo === proximo;
              const m = missaoDoPasso(p.passo, ctx, t);
              return (
                <li key={p.passo} data-estado={feito ? "feito" : atual ? "atual" : "espera"} data-passo={p.passo}>
                  <span className="vix-trilha-marca" aria-hidden>
                    {feito ? <CheckCircle size={18} weight="fill" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="vix-trilha-nome">{t(ROTULO_CURTO_DO_PASSO[p.passo])}</span>
                    {!feito && <small className="vix-hud-apagado block text-[12px]">{m.descricao}</small>}
                    {atual && (
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        <button type="button" className="vix-hud-primario vix-trilha-botao" onClick={() => aoIr(p.passo)}>
                          <NavigationArrow size={13} aria-hidden /> {t("Me leva até lá")}
                        </button>
                        <button type="button" className="vix-hud-secundario vix-trilha-botao" onClick={() => aoFazerComigo(p.passo)}>
                          <ChatCircleText size={13} aria-hidden /> {t("Faz comigo")}
                        </button>
                      </span>
                    )}
                  </span>
                  {!feito && <span className="vix-hud-mono vix-hud-apagado pt-0.5 text-[10px]">{m.tempo}</span>}
                </li>
              );
            })}
          </ol>
          {opcionais.length > 0 && (
            <ol className="vix-trilha vix-trilha-opcional mt-1 border-t border-[var(--vix-linha)] pt-1.5">
              {opcionais.map((p) => {
                const feito = p.situacao === "feito";
                const m = missaoDoPasso(p.passo, ctx, t);
                const atual = p.passo === proximo;
                return (
                  <li key={p.passo} data-estado={feito ? "feito" : atual ? "atual" : "espera"} data-passo={p.passo}>
                    <span className="vix-trilha-marca" aria-hidden>
                      {feito ? <CheckCircle size={18} weight="fill" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="vix-trilha-nome">{t(ROTULO_CURTO_DO_PASSO[p.passo])}</span>
                      {!feito && <small className="vix-hud-apagado block text-[12px]">{m.descricao}</small>}
                      {atual && (
                        <span className="mt-2 flex flex-wrap gap-1.5">
                          <button type="button" className="vix-hud-secundario vix-trilha-botao" onClick={() => aoIr(p.passo)}>
                            <NavigationArrow size={13} aria-hidden /> {t("Me leva até lá")}
                          </button>
                        </span>
                      )}
                    </span>
                    {!feito && (
                      <span className="vix-hud-mono rounded-sm border border-[var(--vix-linha)] px-1.5 text-[9.5px] uppercase text-[var(--vix-apagado)]">
                        {t("Opcional")}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

/** A janela do QR está aberta? Procurada pela imagem do QR, sem ler conteúdo nenhum. */
function qrAbertoNaTela(): boolean {
  return document.querySelector('[role="dialog"] img[src*="/qr"]') !== null;
}

/** Alguma janela da página (não a do Vix) está aberta? */
function janelaAberta(): boolean {
  return Array.from(document.querySelectorAll('[role="dialog"]')).some(
    (el) => !el.closest(".vix-hud") && (el as HTMLElement).offsetParent !== null,
  );
}

/**
 * O CARTÃO DE GUIA: o painel recolhido no passo em que a pessoa está.
 * `feito` = o passo anterior acabou de ficar pronto; o cartão oferece o próximo.
 */
export function CartaoDeGuia({
  implantacao,
  passo,
  feito,
  aoIr,
  aoTravar,
  aoSair,
}: {
  implantacao: ImplantacaoDoPainel;
  passo: PassoDaImplantacao;
  /** O passo que acabou de ficar pronto (o cartão comemora e oferece `passo`). */
  feito: PassoDaImplantacao | null;
  aoIr: (passo: PassoDaImplantacao) => void;
  aoTravar: (passo: PassoDaImplantacao, subpasso: string) => void;
  aoSair: () => void;
}) {
  const t = useT();
  const pathname = usePathname();
  const ctx = ctxDa(implantacao);
  const m = missaoDoPasso(passo, ctx, t);
  const [sinais, setSinais] = useState({ qrAberto: false, janela: false });

  // O cartão acompanha a tela: a janela do QR abriu, ou outra janela ocupa o meio.
  useEffect(() => {
    const ler = () => {
      const novo = { qrAberto: qrAbertoNaTela(), janela: janelaAberta() };
      setSinais((antes) => (antes.qrAberto === novo.qrAberto && antes.janela === novo.janela ? antes : novo));
    };
    ler();
    const id = window.setInterval(ler, 600);
    return () => window.clearInterval(id);
  }, []);

  const obrigatorios = (implantacao.passos ?? []).filter((p) => !passoEhOpcional(p.passo));
  const indice = obrigatorios.findIndex((p) => p.passo === passo);
  const atual = subpassoAtual(passo, ctx, { pathname, qrAberto: sinais.qrAberto });
  const total = implantacao.total;
  const percentual = total > 0 ? Math.round((implantacao.feitos / total) * 100) : 0;

  return (
    <div
      role="region"
      aria-label={t("Guia do Vix")}
      data-testid="vix-cartao-guia"
      data-passo={passo}
      data-lugar={sinais.janela ? "alto" : "baixo"}
      className="vix-hud vix-balao vix-hud-entra vix-hud-corte vix-cartao-guia fixed right-4 z-40 w-[min(320px,calc(100vw-32px))] px-4 py-3 text-[13px] leading-relaxed md:right-6"
    >
      <button
        type="button"
        aria-label={t("Fechar o guia")}
        onClick={aoSair}
        className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center text-[var(--vix-apagado)] hover:text-[var(--vix-h)]"
      >
        <X size={14} aria-hidden />
      </button>
      <p className="vix-hud-mono mb-1 pr-6 text-[10.5px] uppercase tracking-[0.1em] text-[var(--vix-h)]">
        {indice >= 0
          ? t("Passo {n} de {total}").replace("{n}", String(indice + 1)).replace("{total}", String(total))
          : t("Opcional")}
      </p>
      <div className="mb-2 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--vix-h)_15%,transparent)]">
        <div className="h-full rounded-full bg-[var(--vix-marca)] transition-[width] duration-500" style={{ width: `${percentual}%` }} />
      </div>

      {feito ? (
        <>
          <p className="font-semibold text-[var(--vix-forte)]">
            {t("Boa! Agora: {passo}.").replace(
              "{passo}",
              t(ROTULO_CURTO_DO_PASSO[passo]).charAt(0).toLowerCase() + t(ROTULO_CURTO_DO_PASSO[passo]).slice(1),
            )}
          </p>
          <p className="vix-hud-apagado text-[12.5px]">{m.descricao}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" className="vix-hud-primario vix-trilha-botao" onClick={() => aoIr(passo)}>
              <NavigationArrow size={13} aria-hidden /> {t("Me leva até lá")}
            </button>
            <button type="button" className="vix-hud-secundario vix-trilha-botao" onClick={aoSair}>
              {t("Agora não")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold text-[var(--vix-forte)]">{t(ROTULO_CURTO_DO_PASSO[passo])}</p>
          <ol className="mt-1.5 space-y-1" data-testid="vix-subpassos">
            {m.subpassos.map((s, i) => (
              <li
                key={s}
                data-estado={i < atual ? "feito" : i === atual ? "atual" : "espera"}
                className={cn(
                  "flex items-start gap-2 text-[12.5px]",
                  i < atual && "vix-hud-apagado line-through",
                  i === atual && "font-semibold text-[var(--vix-forte)]",
                  i > atual && "vix-hud-apagado",
                )}
              >
                <span aria-hidden className="mt-[3px] shrink-0">
                  {i < atual ? (
                    <CheckCircle size={14} weight="fill" className="text-[var(--vix-ok)]" />
                  ) : i === atual ? (
                    <ArrowRight size={14} className="text-[var(--vix-h)]" />
                  ) : (
                    <span className="inline-block h-3.5 w-3.5 rounded-full border border-[var(--vix-linha)]" />
                  )}
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              className="vix-hud-secundario vix-trilha-botao"
              onClick={() => aoTravar(passo, m.subpassos[atual] ?? m.subpassos[0] ?? "")}
            >
              <ChatCircleText size={13} aria-hidden /> {t("Travei aqui")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** O FECHAMENTO: o que ficou pronto, o que muda e por onde seguir. Aparece uma vez. */
export function ProntoDaImplantacao({
  implantacao,
  empresa,
  tecla,
  aoVerOFunil,
  aoIr,
}: {
  implantacao: ImplantacaoDoPainel;
  empresa: string | null;
  tecla: string;
  aoVerOFunil: () => void;
  aoIr: (passo: PassoDaImplantacao) => void;
}) {
  const t = useT();
  const p = implantacao.pronto ?? null;
  const opcionaisPendentes = (implantacao.passos ?? []).filter((x) => passoEhOpcional(x.passo) && x.situacao === "pendente");
  const iconeDoOpcional = (passo: PassoDaImplantacao) =>
    passo === "equipe" ? UsersThree : passo === "conhecimento" ? BookOpenText : ChatCircleText;

  return (
    <div className="vix-hud-entra flex flex-col items-stretch gap-3 px-4 pb-4 pt-2 text-center" data-testid="vix-pronto">
      <p className="vix-hud-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--vix-h)]">
        {implantacao.total} / {implantacao.total} · {t("Pronto")}
      </p>
      <p className="text-[17px] font-semibold leading-snug text-[var(--vix-forte)]">
        {empresa
          ? t("A {empresa} está atendendo com IA.").replace("{empresa}", empresa)
          : t("O seu CRM está atendendo com IA.")}
      </p>
      <p className="vix-hud-apagado text-[13px]">
        {p?.minutos
          ? `${t("Levou {n} minutos.").replace("{n}", String(p.minutos))} `
          : ""}
        {t("Daqui para a frente eu fico no canto e só apareço quando tiver algo útil.")}
      </p>

      {p && (
        <ul className="space-y-1.5 text-left text-[13px]">
          {p.agentes.length > 0 && (
            <li className="flex items-center gap-2">
              <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0 text-[var(--vix-ok)]" />
              <span className="flex-1">
                {p.agentes.length === 1 ? t("1 agente publicado") : t("{n} agentes publicados").replace("{n}", String(p.agentes.length))}
              </span>
              <small className="vix-hud-mono vix-hud-apagado truncate text-[11px]">{p.agentes.join(", ")}</small>
            </li>
          )}
          {p.numero && (
            <li className="flex items-center gap-2">
              <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0 text-[var(--vix-ok)]" />
              <span className="flex-1">{t("WhatsApp conectado")}</span>
              <small className="vix-hud-mono vix-hud-apagado text-[11px]">{p.numero}</small>
            </li>
          )}
          {p.contatos !== null && p.contatos > 0 && (
            <li className="flex items-center gap-2">
              <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0 text-[var(--vix-ok)]" />
              <span className="flex-1">{t("Contatos no CRM")}</span>
              <small className="vix-hud-mono vix-hud-apagado text-[11px]">{p.contatos}</small>
            </li>
          )}
        </ul>
      )}

      <div className="vix-hud-vidro vix-hud-corte-p space-y-1.5 px-3 py-2.5 text-left text-[12.5px]">
        <p className="vix-hud-mono text-[10px] uppercase tracking-[0.12em] text-[var(--vix-h)]">{t("O que muda agora")}</p>
        <p className="flex items-start gap-2">
          <SunHorizon size={15} aria-hidden className="mt-0.5 shrink-0" />
          {t("Toda manhã, um resumo do dia com o que precisa de você.")}
        </p>
        <p className="flex items-start gap-2">
          <WarningCircle size={15} aria-hidden className="mt-0.5 shrink-0" />
          {t("Se o WhatsApp cair ou uma regra falhar, eu aviso no botão.")}
        </p>
        <p className="flex items-start gap-2">
          <Keyboard size={15} aria-hidden className="mt-0.5 shrink-0" />
          {t("Para falar comigo: {tecla} J.").replace("{tecla}", tecla)}
        </p>
      </div>

      <button type="button" data-principal="sim" className="vix-hud-opcao vix-hud-corte-p flex min-h-11 items-center gap-2 px-3 text-left text-[13px]" onClick={aoVerOFunil}>
        <Kanban size={16} aria-hidden /> <span className="flex-1">{t("Ver o funil hoje")}</span> <ArrowRight size={14} aria-hidden />
      </button>
      {opcionaisPendentes.map((x) => {
        const Icone = iconeDoOpcional(x.passo);
        return (
          <button
            key={x.passo}
            type="button"
            className="vix-hud-opcao vix-hud-corte-p flex min-h-11 items-center gap-2 px-3 text-left text-[13px]"
            onClick={() => aoIr(x.passo)}
          >
            <Icone size={16} aria-hidden /> <span className="flex-1">{t(ROTULO_CURTO_DO_PASSO[x.passo])}</span>
            <span className="vix-hud-mono text-[9.5px] uppercase text-[var(--vix-apagado)]">{t("Opcional")}</span>
          </button>
        );
      })}
    </div>
  );
}
