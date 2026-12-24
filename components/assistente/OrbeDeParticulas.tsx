"use client";

/**
 * O orbe de partículas do Vix em tela cheia (desenho "opção A", aprovado em 21/12/2026).
 *
 * Uma esfera de pontos que gira devagar no centro do HUD. É só enfeite:
 * `aria-hidden`, e o estado em texto ("Ouvindo...", "Pensando...") segue ao
 * lado. Canvas 2D puro, sem biblioteca:
 *
 * - As cores vêm do tema (claro e escuro) pelo `color` do próprio canvas
 *   (`vix-hud-cor`, que aponta para o token de destaque) e pelo token de texto
 *   apagado: nenhuma cor solta.
 * - Com movimento reduzido desenha um quadro parado e não pede mais quadros.
 * - O volume da voz natural, quando existe, faz a esfera "respirar" ao falar.
 */
import { useEffect, useRef } from "react";

import { nivelDaVoz } from "./nivel-da-voz";
import type { EstadoDoOrbe } from "./orbe-modelo";

const QUANTOS = 640;
const DOURADO = Math.PI * (3 - Math.sqrt(5));

/** Velocidade do giro e da respiração por estado. */
const RITMO: Record<EstadoDoOrbe, { giro: number; pulso: number }> = {
  parado: { giro: 0.22, pulso: 0.04 },
  ouvindo: { giro: 0.32, pulso: 0.07 },
  pensando: { giro: 0.85, pulso: 0.05 },
  falando: { giro: 0.4, pulso: 0.09 },
};

interface Ponto {
  x: number;
  y: number;
  z: number;
  r: number;
  fase: number;
  tom: number;
}

function semear(): Ponto[] {
  const pontos: Ponto[] = [];
  for (let i = 0; i < QUANTOS; i++) {
    const y = 1 - (i / (QUANTOS - 1)) * 2;
    const raio = Math.sqrt(1 - y * y);
    const th = DOURADO * i + Math.random() * 0.3;
    // A maioria fica na casca; alguns flutuam por dentro, para dar volume.
    const r = Math.random() < 0.78 ? 1 + (Math.random() - 0.5) * 0.04 : 0.5 + Math.random() * 0.45;
    pontos.push({ x: Math.cos(th) * raio, y, z: Math.sin(th) * raio, r, fase: Math.random() * 6.28, tom: Math.random() });
  }
  return pontos;
}

export function OrbeDeParticulas({ estado, className }: { estado: EstadoDoOrbe; className?: string }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const estadoAtual = useRef(estado);
  useEffect(() => {
    estadoAtual.current = estado;
  }, [estado]);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext?.("2d") ?? null;
    if (!canvas || !ctx) return;
    const pontos = semear();
    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const escuro = () => document.documentElement.getAttribute("data-theme") === "dark" || document.documentElement.classList.contains("dark");
    let quadro = 0;
    let fala = 0;

    const desenhar = (ms: number) => {
      const lado = canvas.clientWidth;
      if (!lado) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const px = Math.round(lado * dpr);
      if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      const estilo = getComputedStyle(canvas);
      const corA = estilo.color || "#2E9B6E";
      const corB = estilo.getPropertyValue("--color-text-muted").trim() || corA;
      const t = ms / 1000;
      const ritmo = RITMO[estadoAtual.current];
      const nivel = estadoAtual.current === "falando" ? (nivelDaVoz() ?? 0.35 + 0.25 * Math.sin(t * 7)) : 0;
      fala += (nivel - fala) * 0.2;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, lado, lado);
      const ang = t * ritmo.giro;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const ct = Math.cos(0.4);
      const st = Math.sin(0.4);
      const R = lado * 0.36 * (1 + ritmo.pulso * Math.sin(t * 1.6) + 0.08 * fala);
      const c = lado / 2;
      const noEscuro = escuro();
      ctx.globalCompositeOperation = noEscuro ? "lighter" : "source-over";
      const tamanho = Math.max(1, lado / 180);
      for (const p of pontos) {
        const k = p.r + 0.015 * Math.sin(p.fase + t * 1.4);
        const x0 = p.x * k;
        const y0 = p.y * k;
        const z0 = p.z * k;
        const x1 = x0 * ca + z0 * sa;
        const z1 = -x0 * sa + z0 * ca;
        const y2 = y0 * ct - z1 * st;
        const z2 = y0 * st + z1 * ct;
        const f = 2.6 / (2.6 - z2);
        const prof = (z2 + 1.3) / 2.6;
        ctx.globalAlpha = Math.min(1, (noEscuro ? 0.18 : 0.28) + 0.72 * prof);
        ctx.fillStyle = p.tom < 0.7 ? corA : corB;
        const s = tamanho * f;
        ctx.fillRect(c + x1 * R * f - s / 2, c + y2 * R * f - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    if (reduzido) {
      desenhar(1200);
      return;
    }
    const loop = (ms: number) => {
      desenhar(ms);
      quadro = requestAnimationFrame(loop);
    };
    quadro = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(quadro);
  }, []);

  return <canvas ref={tela} aria-hidden data-testid="vix-orbe-particulas" className={className} />;
}
