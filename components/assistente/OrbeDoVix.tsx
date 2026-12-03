"use client";

/**
 * O ORBE DO VIX: o rosto animado do assistente, no topo do painel.
 *
 * Desenha num canvas (anéis de painel de comando, barras em volta do núcleo e
 * um núcleo que respira) e reage ao estado e ao volume da voz. É só enfeite:
 * `aria-hidden`, e o aviso em texto ("Ouvindo...", "Pensando...") continua ao
 * lado. O movimento vem de `orbe-modelo.ts`, que tem teste; aqui só se desenha.
 *
 * - Com movimento reduzido (preferência da pessoa) desenha um quadro parado.
 * - Aba escondida não gasta nada (o navegador pausa `requestAnimationFrame`).
 * - O volume vem do áudio real da voz natural (`nivel-da-voz.ts`); sem ele, o
 *   orbe usa uma ondulação que imita a fala.
 */
import { useEffect, useRef } from "react";

import { nivelDaVoz } from "./nivel-da-voz";
import {
  alvoDoNivel,
  comprimentoDasBarras,
  PERFIL_DO_ESTADO,
  QUANTAS_BARRAS,
  quadroParado,
  raioDoNucleo,
  suavizar,
  type EstadoDoOrbe,
} from "./orbe-modelo";

const VOLTA = Math.PI * 2;
const GELO = "#e6fbff";

function desenhar(
  ctx: CanvasRenderingContext2D,
  lado: number,
  cor: string,
  estado: EstadoDoOrbe,
  t: number,
  nivel: number,
  barras: number[],
): void {
  const c = lado / 2;
  const R = c * 0.96;
  const perfil = PERFIL_DO_ESTADO[estado];
  const giro = t * perfil.giro * VOLTA;
  ctx.clearRect(0, 0, lado, lado);
  ctx.lineCap = "round";

  // Brilho de fundo: círculos concêntricos que somem para fora (barato e sem franja cinza).
  ctx.fillStyle = cor;
  for (let i = 6; i >= 1; i--) {
    ctx.globalAlpha = (0.035 + nivel * 0.05) * perfil.brilho;
    ctx.beginPath();
    ctx.arc(c, c, R * (0.3 + i * 0.11), 0, VOLTA);
    ctx.fill();
  }

  // Anel externo fino e três arcos que giram.
  ctx.strokeStyle = cor;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, VOLTA);
  ctx.stroke();
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = Math.max(1.5, lado / 90);
  for (let i = 0; i < 3; i++) {
    const inicio = giro + (i * VOLTA) / 3;
    ctx.beginPath();
    ctx.arc(c, c, R * 0.92, inicio, inicio + VOLTA / 8);
    ctx.stroke();
  }

  // Régua de marcas girando ao contrário, devagar.
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 1;
  const marcas = 60;
  for (let i = 0; i < marcas; i++) {
    const a = -giro * 0.6 + (i * VOLTA) / marcas;
    const comprido = i % 5 === 0;
    const r1 = R * (comprido ? 0.78 : 0.8);
    const r2 = R * 0.84;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2);
    ctx.stroke();
  }

  // Feixe que varre o círculo enquanto pensa.
  if (estado === "pensando") {
    const a = t * 3.2;
    for (let i = 0; i < 14; i++) {
      ctx.globalAlpha = 0.5 * (1 - i / 14);
      ctx.lineWidth = Math.max(2, lado / 60);
      ctx.beginPath();
      ctx.arc(c, c, R * 0.7, a - i * 0.045, a - i * 0.045 + 0.06);
      ctx.stroke();
    }
  }

  // Barras em volta do núcleo: o "espectro" da voz.
  const r0 = R * 0.4;
  ctx.lineWidth = Math.max(1.6, lado / 100);
  for (let i = 0; i < QUANTAS_BARRAS; i++) {
    const a = (i * VOLTA) / QUANTAS_BARRAS - Math.PI / 2;
    const comp = (barras[i] ?? 0) * R * 0.34;
    ctx.globalAlpha = 0.35 + (barras[i] ?? 0) * 0.65;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * (r0 + 1.5 + comp), c + Math.sin(a) * (r0 + 1.5 + comp));
    ctx.stroke();
  }

  // Anel interno e pontos em órbita.
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(c, c, r0 - 3, 0, VOLTA);
  ctx.stroke();
  ctx.fillStyle = GELO;
  for (let i = 0; i < 9; i++) {
    const a = giro * (1.5 + (i % 3) * 0.4) * (i % 2 ? -1 : 1) + i * 0.7;
    const r = R * (0.5 + (i % 4) * 0.055);
    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(t * 2 + i);
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, Math.max(1, lado / 150), 0, VOLTA);
    ctx.fill();
  }

  // Núcleo: halo da cor da marca, miolo claro, e um clarão que cresce com o som.
  const rn = raioDoNucleo(estado, t, nivel) * R;
  ctx.fillStyle = cor;
  for (let i = 5; i >= 1; i--) {
    ctx.globalAlpha = 0.1 + nivel * 0.06;
    ctx.beginPath();
    ctx.arc(c, c, rn * (1 + i * 0.28), 0, VOLTA);
    ctx.fill();
  }
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(c, c, rn, 0, VOLTA);
  ctx.fill();
  ctx.fillStyle = GELO;
  ctx.globalAlpha = 0.55 + 0.4 * perfil.brilho;
  ctx.beginPath();
  ctx.arc(c, c, rn * 0.55, 0, VOLTA);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function OrbeDoVix({ estado, tamanho }: { estado: EstadoDoOrbe; tamanho: number }) {
  const tela = useRef<HTMLCanvasElement>(null);
  // O nível suavizado sobrevive à troca de estado: o orbe não "pisca" ao passar de pensando para falando.
  const nivelAtual = useRef(0);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext?.("2d") ?? null;
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(tamanho * dpr);
    canvas.height = Math.round(tamanho * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cor = getComputedStyle(canvas).color || "#1d8a99";
    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    if (reduzido) {
      const q = quadroParado(estado);
      desenhar(ctx, tamanho, cor, estado, 0, q.nivel, q.barras);
      return;
    }

    let anterior = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const dt = Math.min(0.05, (agora - anterior) / 1000);
      anterior = agora;
      const t = agora / 1000;
      nivelAtual.current = suavizar(nivelAtual.current, alvoDoNivel(estado, t, estado === "falando" ? nivelDaVoz() : null), dt);
      desenhar(ctx, tamanho, cor, estado, t, nivelAtual.current, comprimentoDasBarras(estado, t, nivelAtual.current));
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [estado, tamanho]);

  return (
    <canvas
      ref={tela}
      data-testid="vix-orbe"
      data-estado={estado}
      aria-hidden
      className="text-cta"
      style={{ width: tamanho, height: tamanho }}
    />
  );
}
