/**
 * O MOVIMENTO DO ORBE DO VIX, como conta pura (sem tela, sem relógio, sem áudio).
 *
 * O componente (`OrbeDoVix.tsx`) só desenha o que sai daqui. Separar assim deixa
 * provar em teste o que importa: cada estado se comporta diferente, o nível do
 * som move as barras, nada passa de 0..1 e o movimento reduzido fica parado.
 */

export type EstadoDoOrbe = "parado" | "pensando" | "ouvindo" | "falando";

/** Quantas barras em volta do núcleo. */
export const QUANTAS_BARRAS = 72;

/** Voltas por segundo dos anéis, e o quanto o núcleo "respira", por estado. */
export const PERFIL_DO_ESTADO: Record<EstadoDoOrbe, { giro: number; respiracao: number; brilho: number; barras: number }> = {
  parado: { giro: 0.02, respiracao: 0.35, brilho: 0.55, barras: 0.1 },
  ouvindo: { giro: 0.06, respiracao: 0.9, brilho: 0.85, barras: 0.45 },
  pensando: { giro: 0.45, respiracao: 1.6, brilho: 0.9, barras: 0.3 },
  falando: { giro: 0.12, respiracao: 1.2, brilho: 1, barras: 1 },
};

const limitar = (n: number) => Math.min(1, Math.max(0, n));

/** Ruído suave e repetível (soma de senos): o mesmo `t` dá sempre o mesmo valor. */
export function ruido(t: number, semente: number): number {
  return (
    0.5 +
    0.25 * Math.sin(t * 1.7 + semente * 12.9898) +
    0.17 * Math.sin(t * 3.1 + semente * 78.233) +
    0.08 * Math.sin(t * 6.3 + semente * 37.719)
  );
}

/**
 * O nível (0..1) que o orbe quer atingir agora. Com áudio real (`medido`), é o
 * som; sem ele (voz do navegador, que não deixa medir, ou ouvindo o microfone),
 * é uma ondulação que imita a fala, para o orbe não ficar parado enquanto o
 * Vix fala ou escuta.
 */
export function alvoDoNivel(estado: EstadoDoOrbe, t: number, medido: number | null): number {
  if (estado === "falando") {
    if (medido !== null) return limitar(medido);
    // Sílabas: um pulso rápido que some e volta, como a fala de verdade.
    const silaba = Math.abs(Math.sin(t * 7.3)) * (0.55 + 0.45 * Math.sin(t * 2.1));
    return limitar(0.25 + 0.6 * silaba * ruido(t, 1));
  }
  if (estado === "ouvindo") return limitar(0.12 + 0.2 * ruido(t, 2));
  if (estado === "pensando") return limitar(0.2 + 0.1 * Math.sin(t * 5));
  return 0.04 + 0.02 * Math.sin(t * 0.9);
}

/** Aproxima o nível atual do alvo: sobe depressa (ataque) e desce devagar (soltura). */
export function suavizar(atual: number, alvo: number, dt: number): number {
  const taxa = alvo > atual ? 18 : 5;
  return limitar(atual + (alvo - atual) * (1 - Math.exp(-taxa * Math.max(0, dt))));
}

/**
 * O comprimento (0..1) de cada barra em volta do núcleo.
 * - falando: segue o nível, cada barra com a sua fase (parece um espectro);
 * - ouvindo: onda baixa que anda em volta;
 * - pensando: um "feixe" que varre o círculo;
 * - parado: quase nada.
 */
export function comprimentoDasBarras(estado: EstadoDoOrbe, t: number, nivel: number, quantas = QUANTAS_BARRAS): number[] {
  const perfil = PERFIL_DO_ESTADO[estado];
  return Array.from({ length: quantas }, (_, i) => {
    const fase = i / quantas;
    const base = 0.06 + 0.04 * ruido(t * 0.6, fase * 9);
    if (estado === "pensando") {
      const distancia = Math.abs(((fase - ((t * 0.55) % 1) + 1.5) % 1) - 0.5) * 2; // 0 no feixe, 1 do outro lado
      return limitar(base + 0.7 * Math.pow(1 - distancia, 3));
    }
    if (estado === "ouvindo") {
      return limitar(base + perfil.barras * 0.35 * (0.5 + 0.5 * Math.sin(fase * Math.PI * 6 - t * 2.4)) * (0.5 + nivel));
    }
    if (estado === "falando") {
      const espectro = ruido(t * 1.4 + fase * 5, fase * 31);
      // As barras do meio "do espectro" sobem mais (fala tem mais energia nos graves e médios).
      const peso = 0.55 + 0.45 * Math.sin(Math.PI * ((fase * 2) % 1));
      return limitar(base + perfil.barras * nivel * (0.25 + 0.75 * espectro) * peso * 1.25);
    }
    return limitar(base * 0.6);
  });
}

/** O raio do núcleo (0..1 do raio máximo): respira devagar e cresce com o nível. */
export function raioDoNucleo(estado: EstadoDoOrbe, t: number, nivel: number): number {
  const perfil = PERFIL_DO_ESTADO[estado];
  const respiro = 0.5 + 0.5 * Math.sin(t * perfil.respiracao * 2);
  return 0.2 + 0.03 * respiro + 0.09 * nivel;
}

/** Sem movimento (preferência da pessoa): um quadro fixo, só o brilho muda por estado. */
export function quadroParado(estado: EstadoDoOrbe): { barras: number[]; nivel: number } {
  return { barras: Array.from({ length: QUANTAS_BARRAS }, () => 0.08), nivel: PERFIL_DO_ESTADO[estado].brilho * 0.3 };
}
