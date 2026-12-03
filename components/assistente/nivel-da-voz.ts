/**
 * O MEDIDOR DE SOM DA VOZ DO VIX: dá ao orbe o volume de verdade da fala.
 *
 * Só mede a voz natural (o áudio que vem do servidor): a voz do navegador não
 * deixa a página ouvir o próprio som, e ali o orbe usa uma ondulação simulada.
 *
 * REGRA DE OURO: a animação NUNCA pode silenciar a voz. Ligar um áudio a um
 * `AudioContext` desvia o som por ele; se o contexto estiver suspenso, a pessoa
 * ouve nada. Por isso o analisador só é ligado depois de provar que o contexto
 * está rodando, e qualquer erro deixa o áudio tocar do jeito normal.
 */

let contexto: AudioContext | null = null;
let analisador: AnalyserNode | null = null;
let fonte: MediaElementAudioSourceNode | null = null;
let amostras: Uint8Array<ArrayBuffer> | null = null;

function construtorDeContexto(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Liga o medidor a este áudio. Devolve `true` se o som passa pelo analisador.
 * Chame ANTES de `audio.play()`; em caso de `false`, toque o áudio normalmente.
 */
export async function ligarMedidor(audio: HTMLAudioElement): Promise<boolean> {
  desligarMedidor();
  try {
    const Contexto = construtorDeContexto();
    if (!Contexto) return false;
    contexto ??= new Contexto();
    if (contexto.state !== "running") await contexto.resume();
    // Contexto que não roda desviaria o som para o nada: não liga.
    if (contexto.state !== "running") return false;
    analisador = contexto.createAnalyser();
    analisador.fftSize = 256;
    analisador.smoothingTimeConstant = 0.6;
    amostras = new Uint8Array(new ArrayBuffer(analisador.frequencyBinCount));
    fonte = contexto.createMediaElementSource(audio);
    fonte.connect(analisador);
    analisador.connect(contexto.destination);
    return true;
  } catch {
    desligarMedidor();
    return false;
  }
}

/** Solta o analisador (o áudio acabou ou foi interrompido). */
export function desligarMedidor(): void {
  try {
    fonte?.disconnect();
    analisador?.disconnect();
  } catch {
    // já desligado
  }
  fonte = null;
  analisador = null;
  amostras = null;
}

/** O volume agora, de 0 a 1, ou `null` quando não há como medir. */
export function nivelDaVoz(): number | null {
  if (!analisador || !amostras) return null;
  analisador.getByteFrequencyData(amostras);
  // Faixa da voz humana (~100 Hz a 4 kHz): os primeiros bins de um fft de 256.
  const ate = Math.min(amostras.length, 48);
  let soma = 0;
  for (let i = 1; i < ate; i++) soma += amostras[i]!;
  const media = soma / (ate - 1) / 255;
  return Math.min(1, media * 2.2);
}
