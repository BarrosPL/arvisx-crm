"use client";

/**
 * O ANEL DO VIX: acende um contorno em volta do botão (ou do item do menu) que
 * ele está explicando, para a pessoa ver ONDE clicar sem procurar na tela.
 *
 * Só mostra: `pointer-events: none`, nunca clica. Segue o elemento se a página
 * rolar ou mudar de tamanho, desliza de um alvo para o outro e some quando a
 * pessoa clica em qualquer lugar, aperta Esc ou passam 12 s. Se o elemento não
 * aparece em 3 s (menu fechado, tela ainda carregando, botão que mudou de
 * nome), desiste em silêncio e avisa o painel, que continua com o botão de abrir.
 *
 * É enfeite com propósito, mas o aviso em texto existe no painel (`aria-live`):
 * o anel é `aria-hidden`.
 *
 * HOLOFOTE (Etapa 3 do onboarding, protótipo `onboarding-visual.html`, cena 1): na
 * missão, o anel escurece o resto da tela e só o botão fica aceso; o balão do Vix
 * (cartão de guia) fica ao lado, por cima do véu. O véu também não recebe clique:
 * a pessoa clica no botão aceso de verdade, e qualquer clique apaga o holofote.
 */
import { useEffect, useRef, useState } from "react";

import { acharAlvo, type AlvoDoDestaque } from "./destaque";

export type FimDoDestaque = "clique" | "tempo" | "nao_achou" | "trocou";

const TEMPO_PARA_ACHAR_MS = 3000;
const TEMPO_DO_ANEL_MS = 12000;
/** Na missão ("Me leva até lá") a tela acabou de abrir: o botão pode demorar mais a aparecer. */
const TEMPO_PARA_ACHAR_NA_MISSAO_MS = 10000;
const FOLGA_PX = 4;

export interface Quadro {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function DestaqueNaTela({
  alvo,
  rotulo,
  aoTerminar,
  semPrazo = false,
  holofote = false,
  aoMover,
}: {
  /** Escurece o resto da tela (missão em curso apontando um botão). */
  holofote?: boolean;
  /** Onde o anel está agora (ou `null` quando some): o balão do Vix se posiciona por ele. */
  aoMover?: (quadro: Quadro | null) => void;
  alvo: AlvoDoDestaque | null;
  /**
   * Missão em curso: o anel fica até a pessoa clicar (sem os 12 s). É o "botão
   * certo pulsa" do cartão de guia; o clique em qualquer lugar ainda o apaga.
   */
  semPrazo?: boolean;
  /** O nome do botão ou da tela, já traduzido, para a etiqueta do anel. */
  rotulo: string;
  aoTerminar: (motivo: FimDoDestaque) => void;
}) {
  const [quadro, setQuadro] = useState<Quadro | null>(null);
  const [deslizando, setDeslizando] = useState(false);
  const terminar = useRef(aoTerminar);
  const prazoLivre = useRef(semPrazo);
  const mover = useRef(aoMover);
  useEffect(() => {
    terminar.current = aoTerminar;
    prazoLivre.current = semPrazo;
    mover.current = aoMover;
  });
  useEffect(() => {
    mover.current?.(alvo ? quadro : null);
  }, [alvo, quadro]);

  useEffect(() => {
    if (!alvo) return;
    const inicio = performance.now();
    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let rolou = false;
    let achou = false;
    let encerrado = false;
    let quadroDaAnimacao = 0;

    const encerrar = (motivo: FimDoDestaque) => {
      if (encerrado) return;
      encerrado = true;
      cancelAnimationFrame(quadroDaAnimacao);
      setQuadro(null);
      setDeslizando(false);
      terminar.current(motivo);
    };

    const ler = (agora: number) => {
      if (encerrado) return;
      const el = acharAlvo(document, alvo);
      if (el) {
        achou = true;
        if (!rolou) {
          rolou = true;
          el.scrollIntoView?.({ block: "center", behavior: reduzido ? "auto" : "smooth" });
        }
        const r = el.getBoundingClientRect();
        const novo = {
          x: Math.round(r.left) - FOLGA_PX,
          y: Math.round(r.top) - FOLGA_PX,
          w: Math.round(r.width) + FOLGA_PX * 2,
          h: Math.round(r.height) + FOLGA_PX * 2,
        };
        setQuadro((antes) =>
          antes && antes.x === novo.x && antes.y === novo.y && antes.w === novo.w && antes.h === novo.h ? antes : novo,
        );
      } else if (!achou && agora - inicio > (prazoLivre.current ? TEMPO_PARA_ACHAR_NA_MISSAO_MS : TEMPO_PARA_ACHAR_MS)) {
        encerrar("nao_achou");
        return;
      }
      if (!prazoLivre.current && agora - inicio > TEMPO_DO_ANEL_MS) {
        encerrar("tempo");
        return;
      }
      quadroDaAnimacao = requestAnimationFrame(ler);
    };
    quadroDaAnimacao = requestAnimationFrame(ler);

    const aoClicar = (e: PointerEvent) => {
      // Ler ou rolar a conversa do Vix não apaga o anel: ele some quando a pessoa age na PÁGINA.
      if (e.target instanceof Element && e.target.closest('[data-testid="vix-painel"]')) return;
      // Nem usar o cartão de guia: com o holofote o cartão está ao lado do botão, e apagar o
      // anel no `pointerdown` o mandava de volta ao canto ANTES do `click` — o clique em
      // "Travei aqui" caía no vazio (pego pelo e2e da implantação).
      if (e.target instanceof Element && e.target.closest('[data-testid="vix-cartao-guia"]')) return;
      encerrar("clique");
    };
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") encerrar("clique");
    };
    window.addEventListener("pointerdown", aoClicar, true);
    window.addEventListener("keydown", aoTecla, true);
    // O deslize entre alvos só liga depois do primeiro quadro: o anel nasce no lugar, não vem do canto da tela.
    const ligarDeslize = window.setTimeout(() => setDeslizando(true), 80);

    return () => {
      encerrado = true;
      cancelAnimationFrame(quadroDaAnimacao);
      window.clearTimeout(ligarDeslize);
      window.removeEventListener("pointerdown", aoClicar, true);
      window.removeEventListener("keydown", aoTecla, true);
    };
  }, [alvo]);

  // Sem alvo não há anel; o quadro antigo só é esquecido quando o efeito encerra (ver `encerrar`).
  if (!alvo || !quadro) return null;
  const etiquetaEmbaixo = quadro.y < 44;
  return (
    <div
      data-testid="vix-destaque"
      data-alvo={alvo.tipo}
      data-deslizando={deslizando ? "sim" : "nao"}
      data-holofote={holofote ? "sim" : "nao"}
      aria-hidden
      className="vix-destaque"
      style={{ transform: `translate(${quadro.x}px, ${quadro.y}px)`, width: quadro.w, height: quadro.h }}
    >
      {/* Com o holofote, quem explica é o balão ao lado: a etiqueta sairia em cima do véu. */}
      {holofote ? null : (
        <span className="vix-destaque-rotulo" data-embaixo={etiquetaEmbaixo ? "sim" : "nao"}>
          {rotulo}
        </span>
      )}
    </div>
  );
}
