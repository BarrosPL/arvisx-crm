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
 * Etapa 3 do onboarding (08/12/2026, `docs/arvisx/prototipo/vix-painel/onboarding-visual.html`):
 *  - a trilha vira MAPA de estações, que acendem quando o passo fica pronto (releitura do estado);
 *  - "FAZ PRA MIM" é o terceiro caminho, só nos passos que o Vix consegue fazer: pedido livre ou
 *    sugestão vai para a conversa, e a ação passa pelo cartão de confirmação de sempre;
 *  - o CARTÃO DE GUIA fica ao lado do botão aceso pelo holofote (`DestaqueNaTela`), por cima do véu;
 *  - o PRONTO lista também o funil e a primeira conversa respondida pela IA.
 *
 * Só desenha e chama de volta: quem decide a ordem e o "feito" é o servidor
 * (`lib/assistente/implantacao.ts`), e quem decide quando mostrar é o painel.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";

import type { Icon } from "@phosphor-icons/react";

import {
  AddressBook,
  ArrowRight,
  ArrowUp,
  BookOpenText,
  ChatCircleDots,
  ChatCircleText,
  Check,
  CheckCircle,
  Kanban,
  Keyboard,
  MagicWand,
  NavigationArrow,
  Robot,
  RocketLaunch,
  Stack,
  SunHorizon,
  UsersThree,
  WarningCircle,
  WhatsappLogo,
  X,
} from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { passoEhOpcional, ROTULO_CURTO_DO_PASSO, type PassoDaImplantacao } from "@/lib/assistente/passos";
import { SEGMENTOS_COM_MODELO } from "@/lib/pacotes-de-ramo/segmentos";
import { cn } from "@/lib/utils";

import { proximoPasso, type ImplantacaoDoPainel } from "./contexto";
import { missaoDoPasso, subpassoAtual, type ContextoDaMissao } from "./missao";

const ctxDa = (i: ImplantacaoDoPainel): ContextoDaMissao => ({ equipePronta: i.equipe_pronta ?? null });

/** O ícone de cada estação do mapa (e dos opcionais). */
const ICONE_DO_PASSO: Record<PassoDaImplantacao, Icon> = {
  pacote: Stack,
  agente: Robot,
  funil: Kanban,
  canal: WhatsappLogo,
  agente_publicado: RocketLaunch,
  primeira_resposta: ChatCircleDots,
  contatos: AddressBook,
  conhecimento: BookOpenText,
  equipe: UsersThree,
};

/** Quanto a estação recém-feita fica acesa (a animação dura 0,9 s). */
const ACESA_MS = 1200;

/**
 * Os passos que viraram "feito" entre uma leitura e a seguinte, para a estação acender.
 * Na primeira leitura nada acende: quem abre o painel com 2 passos feitos não vê festa velha.
 */
export function passosRecemFeitos(antes: readonly string[] | null, agora: readonly string[]): string[] {
  if (!antes) return [];
  return agora.filter((p) => !antes.includes(p));
}

/** Os segmentos com modelo pronto, para os botões do passo "Usar um modelo pronto". */
const SEGMENTOS = SEGMENTOS_COM_MODELO;
const TELA_DOS_MODELOS = "/app/settings/tenant/modelos-prontos";

/** Passos que o modelo pronto traz junto (protótipo: "Vem no modelo"). */
const VEM_NO_MODELO: readonly PassoDaImplantacao[] = ["agente", "funil"];

/**
 * O passo "Usar um modelo pronto" na trilha (protótipo "Vix › Implantação"):
 * "Qual destes é o seu negócio?" com um botão por segmento e "Outro". Os três
 * modos são telas: Me leva até lá abre a lista dos Modelos prontos; Faz comigo e
 * Faz pra mim abrem o instalador do segmento escolhido, no modo certo. Com
 * "Outro", não há modelo: Faz comigo e Faz pra mim seguem pela conversa, a
 * partir do passo da equipe de IA (o Vix monta pelo que a pessoa contar).
 */
function ModosDoModeloPronto({
  aoIr,
  aoFazerComigo,
}: {
  aoIr: (passo: PassoDaImplantacao) => void;
  aoFazerComigo: (passo: PassoDaImplantacao) => void;
}) {
  const t = useT();
  const router = useRouter();
  const [segmento, setSegmento] = useState<string | null>(SEGMENTOS[0]?.id ?? null);
  const instalar = (modo: "vix_comigo" | "vix_pra_mim") =>
    segmento ? router.push(`${TELA_DOS_MODELOS}/${encodeURIComponent(segmento)}/instalar?modo=${modo}`) : aoFazerComigo("agente");
  return (
    <span className="mt-2 flex flex-col gap-2" data-testid="vix-modelo-pronto">
      <span className="flex flex-wrap gap-1.5">
        <button type="button" className="vix-hud-primario vix-trilha-botao" onClick={() => aoIr("pacote")}>
          <NavigationArrow size={13} aria-hidden /> {t("Me leva até lá")}
        </button>
        <button type="button" className="vix-hud-secundario vix-trilha-botao" onClick={() => instalar("vix_comigo")}>
          <ChatCircleText size={13} aria-hidden /> {t("Faz comigo")}
        </button>
        <button type="button" className="vix-faz-pra-mim vix-trilha-botao" onClick={() => instalar("vix_pra_mim")}>
          <MagicWand size={13} weight="fill" aria-hidden /> {t("Faz pra mim")}
        </button>
      </span>
      <span className="text-[12.5px] text-[var(--vix-texto)]">{t("Qual destes é o seu negócio? Te mostro o que vem antes de instalar.")}</span>
      <span className="flex flex-wrap gap-1.5">
        {SEGMENTOS.map((s) => (
          <button key={s.id} type="button" className="vix-sugestao" aria-pressed={segmento === s.id} onClick={() => setSegmento(s.id)}>
            {segmento === s.id ? <Check size={12} weight="bold" aria-hidden /> : null} {s.nome}
          </button>
        ))}
        <button type="button" className="vix-sugestao" aria-pressed={segmento === null} onClick={() => setSegmento(null)}>
          {segmento === null ? <Check size={12} weight="bold" aria-hidden /> : null} {t("Outro")}
        </button>
      </span>
    </span>
  );
}

/** A trilha da missão, dentro do painel: o mapa de estações da implantação. */
export function TrilhaDaImplantacao({
  implantacao,
  aoIr,
  aoFazerComigo,
  aoFazerPraMim,
}: {
  implantacao: ImplantacaoDoPainel;
  aoIr: (passo: PassoDaImplantacao) => void;
  aoFazerComigo: (passo: PassoDaImplantacao) => void;
  /** "Faz pra mim": o pedido escrito (ou tocado nas sugestões) vai para a conversa do Vix. */
  aoFazerPraMim: (passo: PassoDaImplantacao, pedido: string) => void;
}) {
  const t = useT();
  // A trilha nasce aberta: é ela que diz o que fazer. Fechada, sobra a linha do andamento.
  const [aberta, setAberta] = useState(true);
  // O passo com o campo do "Faz pra mim" aberto, e o que a pessoa escreveu nele.
  const [pedindo, setPedindo] = useState<PassoDaImplantacao | null>(null);
  const [pedido, setPedido] = useState("");
  const percentual = implantacao.total > 0 ? Math.round((implantacao.feitos / implantacao.total) * 100) : 0;
  const proximo = proximoPasso(implantacao);
  const passos = implantacao.passos ?? [];
  const obrigatorios = passos.filter((p) => !passoEhOpcional(p.passo));
  const opcionais = passos.filter((p) => passoEhOpcional(p.passo));
  const ctx = ctxDa(implantacao);
  // Com o modelo pronto por fazer, a equipe de IA e o funil vêm junto com ele.
  const modeloPendente = passos.some((p) => p.passo === "pacote" && p.situacao === "pendente");

  // A estação que acabou de ficar pronta acende uma vez (a releitura do estado é quem avisa).
  const feitosAgora = passos.filter((p) => p.situacao === "feito").map((p) => p.passo);
  const chaveDosFeitos = feitosAgora.join(",");
  const feitosAntes = useRef<string[] | null>(null);
  const [acesas, setAcesas] = useState<string[]>([]);
  useEffect(() => {
    const agora = chaveDosFeitos ? chaveDosFeitos.split(",") : [];
    const novas = passosRecemFeitos(feitosAntes.current, agora);
    feitosAntes.current = agora;
    if (novas.length === 0) return;
    setAcesas(novas);
    const id = window.setTimeout(() => setAcesas([]), ACESA_MS);
    return () => window.clearTimeout(id);
  }, [chaveDosFeitos]);

  const mandarPedido = (passo: PassoDaImplantacao, texto: string) => {
    const limpo = texto.trim();
    if (!limpo) return;
    setPedindo(null);
    setPedido("");
    aoFazerPraMim(passo, limpo);
  };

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
          <ol className="vix-estacoes" aria-label={t("Mapa da implantação")}>
            {obrigatorios.map((p) => {
              const feito = p.situacao === "feito";
              const atual = p.passo === proximo;
              const m = missaoDoPasso(p.passo, ctx, t);
              const Icone = ICONE_DO_PASSO[p.passo];
              const vemNoModelo = !feito && modeloPendente && VEM_NO_MODELO.includes(p.passo);
              return (
                <li
                  key={p.passo}
                  data-estado={feito ? "feito" : atual ? "atual" : "espera"}
                  data-passo={p.passo}
                  data-acende={acesas.includes(p.passo) ? "sim" : undefined}
                >
                  <span className="vix-estacao-no" aria-hidden>
                    {feito ? <Check size={20} weight="bold" /> : <Icone size={20} />}
                  </span>
                  <span className="min-w-0">
                    <span className="vix-estacao-nome">{t(ROTULO_CURTO_DO_PASSO[p.passo])}</span>
                    <small className="vix-hud-apagado block text-[12px]">
                      {feito ? t("Feito") : vemNoModelo ? t("Feito junto com o modelo pronto") : m.descricao}
                    </small>
                    {atual && p.passo === "pacote" && <ModosDoModeloPronto aoIr={aoIr} aoFazerComigo={aoFazerComigo} />}
                    {atual && p.passo !== "pacote" && (
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        <button type="button" className="vix-hud-primario vix-trilha-botao" onClick={() => aoIr(p.passo)}>
                          <NavigationArrow size={13} aria-hidden /> {t("Me leva até lá")}
                        </button>
                        <button type="button" className="vix-hud-secundario vix-trilha-botao" onClick={() => aoFazerComigo(p.passo)}>
                          <ChatCircleText size={13} aria-hidden /> {t("Faz comigo")}
                        </button>
                        {m.fazPraMim && (
                          <button
                            type="button"
                            aria-expanded={pedindo === p.passo}
                            className="vix-faz-pra-mim vix-trilha-botao"
                            onClick={() => setPedindo((x) => (x === p.passo ? null : p.passo))}
                          >
                            <MagicWand size={13} weight="fill" aria-hidden /> {t("Faz pra mim")}
                          </button>
                        )}
                      </span>
                    )}
                    {atual && m.fazPraMim && pedindo === p.passo && (
                      <span className="mt-2.5 flex flex-col gap-2" data-testid="vix-faz-pra-mim">
                        <span className="text-[12.5px] text-[var(--vix-texto)]">
                          {t("Me conta do seu jeito o que você quer, que eu monto e te mostro antes de criar.")}
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                          {m.fazPraMim.map((s) => (
                            <button key={s} type="button" className="vix-sugestao" onClick={() => mandarPedido(p.passo, s)}>
                              {s}
                            </button>
                          ))}
                        </span>
                        <form
                          className="flex items-center gap-1.5"
                          onSubmit={(e) => {
                            e.preventDefault();
                            mandarPedido(p.passo, pedido);
                          }}
                        >
                          <input
                            value={pedido}
                            onChange={(e) => setPedido(e.target.value)}
                            aria-label={t("O que você quer que o Vix faça")}
                            placeholder={t("Ex.: monta uma equipe que atende e agenda os meus clientes")}
                            className="vix-hud-campo min-h-9 min-w-0 flex-1 rounded-sm px-2.5 text-[13px]"
                          />
                          <button
                            type="submit"
                            disabled={!pedido.trim()}
                            aria-label={t("Enviar")}
                            className="vix-hud-primario grid h-9 w-9 shrink-0 place-items-center rounded-full disabled:opacity-50"
                          >
                            <ArrowUp size={15} weight="bold" aria-hidden />
                          </button>
                        </form>
                      </span>
                    )}
                  </span>
                  <span className="vix-estacao-estado">{feito ? t("FEITO") : atual ? t("AGORA") : vemNoModelo ? t("Vem no modelo") : m.tempo}</span>
                </li>
              );
            })}
          </ol>
          {opcionais.length > 0 && (
            <>
              <p className="vix-hud-mono vix-hud-apagado mt-1.5 border-t border-dashed border-[var(--vix-linha)] pt-2 text-[10px] uppercase tracking-[0.1em]">
                {t("Opcionais · não seguram o “pronto”")}
              </p>
              <ol className="vix-opcionais mt-1.5">
                {opcionais.map((p) => {
                  const feito = p.situacao === "feito";
                  const Icone = ICONE_DO_PASSO[p.passo];
                  const atual = p.passo === proximo;
                  return (
                    <li key={p.passo} data-estado={feito ? "feito" : atual ? "atual" : "espera"} data-passo={p.passo}>
                      <button type="button" disabled={feito} onClick={() => aoIr(p.passo)} className="vix-opcional">
                        {feito ? <CheckCircle size={18} weight="fill" aria-hidden /> : <Icone size={18} aria-hidden />}
                        <span className="vix-estacao-nome text-[12.5px]">{t(ROTULO_CURTO_DO_PASSO[p.passo])}</span>
                        <span className="vix-hud-mono text-[9.5px] uppercase">{feito ? t("Feito") : t("Opcional")}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** O retângulo do botão aceso, em pixels da janela. */
export interface QuadroNaTela {
  x: number;
  y: number;
  w: number;
  h: number;
}

const LARGURA_DO_BALAO = 320;
const ALTURA_DO_BALAO = 250;
const MARGEM = 12;
const DISTANCIA = 16;

/**
 * Onde o balão fica ao lado do botão aceso: embaixo dele, alinhado pela direita; sem
 * espaço embaixo, em cima. Nunca cobre o botão. Em tela estreita (celular) não há lado:
 * o balão fica no rodapé (o CSS de sempre), e o véu já deixa o botão à vista.
 */
export function lugarDoBalao(alvo: QuadroNaTela, tela: { w: number; h: number }): CSSProperties | null {
  if (tela.w < 768) return null;
  const left = Math.min(Math.max(alvo.x + alvo.w - LARGURA_DO_BALAO, MARGEM), tela.w - LARGURA_DO_BALAO - MARGEM);
  const embaixo = alvo.y + alvo.h + DISTANCIA;
  if (embaixo + ALTURA_DO_BALAO <= tela.h - MARGEM) {
    return { left, top: embaixo, right: "auto", bottom: "auto" };
  }
  const emCima = alvo.y - DISTANCIA;
  if (emCima - ALTURA_DO_BALAO >= MARGEM) {
    return { left, top: "auto", right: "auto", bottom: tela.h - emCima };
  }
  return null;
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
  perto = null,
}: {
  implantacao: ImplantacaoDoPainel;
  passo: PassoDaImplantacao;
  /** O passo que acabou de ficar pronto (o cartão comemora e oferece `passo`). */
  feito: PassoDaImplantacao | null;
  aoIr: (passo: PassoDaImplantacao) => void;
  aoTravar: (passo: PassoDaImplantacao, subpasso: string) => void;
  aoSair: () => void;
  /**
   * Onde está o botão aceso na tela (o holofote do Vix). Com ele, o balão fica AO LADO do
   * botão, acima do véu; sem ele (ou com uma janela aberta, como a do QR), volta ao canto.
   */
  perto?: QuadroNaTela | null;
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
  const [tela, setTela] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const medir = () => setTela({ w: window.innerWidth, h: window.innerHeight });
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  const lugar = perto && !sinais.janela && !feito && tela ? lugarDoBalao(perto, tela) : null;

  return (
    <div
      role="region"
      aria-label={t("Guia do Vix")}
      data-testid="vix-cartao-guia"
      data-passo={passo}
      data-lugar={lugar ? "junto" : sinais.janela ? "alto" : "baixo"}
      style={lugar ?? undefined}
      className="vix-hud vix-balao vix-hud-entra vix-hud-corte vix-cartao-guia fixed right-4 z-[46] w-[min(340px,calc(100vw-32px))] border border-ouro-linha shadow-lg px-4 py-3 text-[13px] leading-relaxed md:right-6"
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
  // Só com a resposta da IA que SAIU de verdade (o passo `primeira_resposta` medido no servidor).
  const respondeu = (implantacao.passos ?? []).some((x) => x.passo === "primeira_resposta" && x.situacao === "feito");
  const iconeDoOpcional = (passo: PassoDaImplantacao) =>
    passo === "equipe" ? UsersThree : passo === "conhecimento" ? BookOpenText : ChatCircleText;

  return (
    <div className="vix-hud-entra relative flex flex-col items-stretch gap-3 px-4 pb-4 pt-2 text-center" data-testid="vix-pronto">
      <Confete />
      <p className="vix-hud-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--vix-h)]">
        {implantacao.total} / {implantacao.total} · {t("Pronto")}
      </p>
      <p className="text-[17px] font-semibold leading-snug text-[var(--vix-forte)]">
        {empresa
          ? t("A {org} está atendendo com IA.").replace("{org}", empresa)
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
          {p.funil && p.funil.etapas > 0 && (
            <li className="flex items-center gap-2" data-item="funil">
              <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0 text-[var(--vix-ok)]" />
              <span className="flex-1">{t("Funil montado")}</span>
              <small className="vix-hud-mono vix-hud-apagado truncate text-[11px]">
                {t("{n} etapas").replace("{n}", String(p.funil.etapas))}
              </small>
            </li>
          )}
          {respondeu && (
            <li className="flex items-center gap-2" data-item="primeira_resposta">
              <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0 text-[var(--vix-ok)]" />
              <span className="flex-1">{t("Primeira conversa respondida pela IA")}</span>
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

/** As cores do confete: as do CRM (marca, destaque, sucesso), nunca uma paleta à parte. */
const CORES_DO_CONFETE = ["var(--vix-marca)", "var(--vix-h)", "var(--vix-ok)"];
const PECAS_DO_CONFETE = 28;

/**
 * O confete do fechamento: cai uma vez e some. Enfeite puro (`aria-hidden`, sem clique),
 * desligado por inteiro com `prefers-reduced-motion` (o CSS não anima e a peça nem aparece).
 * As posições saem do índice, não do acaso: a mesma tela em toda renderização.
 */
function Confete() {
  return (
    <span className="vix-confete" aria-hidden data-testid="vix-confete">
      {Array.from({ length: PECAS_DO_CONFETE }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: CORES_DO_CONFETE[i % CORES_DO_CONFETE.length],
            animationDelay: `${(i % 7) * 90}ms`,
            animationDuration: `${1800 + (i % 5) * 220}ms`,
          }}
        />
      ))}
    </span>
  );
}
