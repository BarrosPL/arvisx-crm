/**
 * A VOZ DO VIX no servidor: o texto que o Vix já escreveu vira áudio (OpenAI `tts-1`).
 *
 * ## O que esta peça NÃO é
 *
 * Não é um leitor de texto qualquer. Quem pede a voz NÃO manda o texto: manda o `turn_id` de uma
 * resposta do Vix para ESTA pessoa NESTA empresa (a rota o lê do banco) ou a saudação fixa. Assim
 * a voz do Vix não serve para ler o que a pessoa quiser com a conta da plataforma.
 *
 * ## Custo
 *
 * `tts-1` cobra por caractere (US$ 15 por milhão). O Vix lê a resposta INTEIRA, sem cortar no meio
 * nem mandar "o resto para a tela" (pedido do Lucas, 27/12/2026). O provedor aceita até 4.096
 * caracteres por chamada; a resposta é dividida em pedaços de frases inteiras
 * (`PEDACO_MAXIMO`) e os áudios saem colados, em ordem. Uma resposta típica do Vix (~1.500
 * caracteres) custa ~US$ 0,02. O teto mensal de falas fica na rota; `MAXIMO_DE_CARACTERES_FALADOS`
 * só segura um texto absurdo (nunca corta no meio de uma frase).
 *
 * ## Falha
 *
 * Qualquer falha (sem chave, erro do provedor, tempo esgotado) vira `null`: o painel cai na voz
 * do navegador, sem mostrar nada à pessoa. O motivo vai para o log, sem texto e sem chave.
 */
import { createHash } from "node:crypto";

import { porExtenso, textoFalavel } from "@/lib/ai/voz/texto-falavel";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";

export const MODELOS_DE_VOZ = ["tts-1", "tts-1-hd"] as const;
export const VOZES_DA_OPENAI = ["alloy", "echo", "fable", "nova", "onyx", "shimmer"] as const;
export type ModeloDeVoz = (typeof MODELOS_DE_VOZ)[number];
export type VozDaOpenai = (typeof VOZES_DA_OPENAI)[number];

export const MODELO_PADRAO: ModeloDeVoz = "tts-1";
export const VOZ_PADRAO: VozDaOpenai = "nova";
/** Quantas falas por mês, na instalação inteira. 1500 × ~1.500 caracteres ≈ 2,25 milhões ≈ US$ 34 no `tts-1`. */
export const TETO_MENSAL_PADRAO = 1500;
/** Freio de segurança da fala inteira: acima disto o Vix para na última frase inteira que cabe. */
export const MAXIMO_DE_CARACTERES_FALADOS = 12_000;
/** O maior pedaço mandado ao provedor numa chamada (o limite dele é 4.096). */
export const PEDACO_MAXIMO = 4_000;

const TEMPO_MAXIMO_DO_PROVEDOR_MS = 20_000;
const ENDERECO = "https://api.openai.com/v1/audio/speech";

export type ConfiguracaoDaVoz =
  | { pronta: false }
  | { pronta: true; chave: string; modelo: ModeloDeVoz; voz: VozDaOpenai; tetoMensal: number };

function dentroDaLista<T extends string>(lista: readonly T[], bruto: string, padrao: T): T {
  const v = bruto.trim().toLowerCase();
  return (lista as readonly string[]).includes(v) ? (v as T) : padrao;
}

/** A configuração em vigor. Sem chave, `pronta: false`; valor inválido nos ajustes cai no padrão. */
export function configuracaoDaVoz(): ConfiguracaoDaVoz {
  const chave = env.VIX_VOZ_CHAVE.trim();
  if (chave === "") return { pronta: false };
  const teto = /^\d{1,6}$/.test(env.VIX_VOZ_TETO_MENSAL.trim()) ? Number(env.VIX_VOZ_TETO_MENSAL.trim()) : TETO_MENSAL_PADRAO;
  return {
    pronta: true,
    chave,
    modelo: dentroDaLista(MODELOS_DE_VOZ, env.VIX_VOZ_MODELO, MODELO_PADRAO),
    voz: dentroDaLista(VOZES_DA_OPENAI, env.VIX_VOZ_VOZ, VOZ_PADRAO),
    tetoMensal: teto,
  };
}

// ─────────────────────────── o texto que se fala ───────────────────────────

/** `€ 147,90` e `147,90 €` viram "cento e quarenta e sete euros e noventa centavos". */
function euros(texto: string): string {
  const falar = (inteiros: string, centavos: string | undefined): string => {
    const n = Number(inteiros.replace(/\./g, ""));
    if (!Number.isSafeInteger(n) || n > 999_999) return `${inteiros} euros`;
    const reais = `${porExtenso(n)} ${n === 1 ? "euro" : "euros"}`;
    const c = centavos === undefined ? 0 : Number(centavos);
    if (c === 0) return reais;
    return `${reais} e ${c === 1 ? "um centavo" : `${porExtenso(c)} centavos`}`;
  };
  return texto
    .replace(/€\s?(\d+(?:\.\d{3})*)(?:,(\d{2}))?/g, (_m, i: string, c: string | undefined) => falar(i, c))
    .replace(/(\d+(?:\.\d{3})*)(?:,(\d{2}))?\s?€/g, (_m, i: string, c: string | undefined) => falar(i, c));
}

/** `1.000` e `12.500` (ponto de milhar) viram "mil" e "doze mil e quinhentos": a voz não lê "um ponto zero zero zero". */
function milhares(texto: string): string {
  return texto.replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d]|,\d)/g, (m) => {
    const n = Number(m.replace(/\./g, ""));
    return Number.isSafeInteger(n) && n <= 999_999 ? porExtenso(n) : m;
  });
}

/** O que sobra de markdown depois do limpador compartilhado: títulos, marcadores de lista e blocos de código. */
function semMarcacao(texto: string): string {
  return texto
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/[>|]/g, " ");
}

/** Junta as linhas em frases: cada linha termina em pontuação (a voz pausa ali), sem espaços sobrando. */
function emFrases(texto: string): string {
  return texto
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (/[.!?…:]$/.test(l) ? l : `${l}.`))
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Corta no limite de uma palavra, nunca no meio dela. */
function cortarNaPalavra(texto: string, maximo: number): string {
  if (texto.length <= maximo) return texto;
  const cortado = texto.slice(0, maximo);
  const espaco = cortado.lastIndexOf(" ");
  return (espaco > 0 ? cortado.slice(0, espaco) : cortado).replace(/[,;:\s]+$/, "").trim();
}

/**
 * O texto que o Vix fala de uma resposta: a resposta INTEIRA, limpa para a voz (sem código,
 * títulos e marcadores; `1.000`, `R$ 1,50` e euros por extenso). `null` quando não sobra nada para
 * falar. Só um texto acima de `maximo` para na última frase inteira que cabe, sem aviso.
 * Pura: sem rede nem banco.
 */
export function textoParaFalar(corpo: string, maximo = MAXIMO_DE_CARACTERES_FALADOS): string | null {
  const limpo = emFrases(milhares(euros(textoFalavel(semMarcacao(corpo), Number.POSITIVE_INFINITY))));
  if (limpo === "") return null;
  if (limpo.length <= maximo) return limpo;
  let falado = "";
  for (const f of emFrasesSeparadas(limpo)) {
    const proximo = falado === "" ? f : `${falado} ${f}`;
    if (proximo.length > maximo) break;
    falado = proximo;
  }
  return falado === "" ? cortarNaPalavra(limpo, maximo) : falado;
}

/** Fim de frase = pontuação + espaço + começo de outra frase. "1.000" e "R$ 1,50" não têm espaço depois do ponto. */
function emFrasesSeparadas(texto: string): string[] {
  return texto.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d"«¿¡(])/u).filter(Boolean);
}

/**
 * Divide o texto falado em pedaços de até `maximo` caracteres, sempre em fim de frase. Uma frase
 * sozinha maior que o pedaço é dividida na palavra. Juntos, os pedaços são o texto inteiro.
 */
export function pedacosDaFala(texto: string, maximo = PEDACO_MAXIMO): string[] {
  const pedacos: string[] = [];
  let atual = "";
  const fechar = () => {
    if (atual !== "") pedacos.push(atual);
    atual = "";
  };
  for (const frase of emFrasesSeparadas(texto)) {
    let resto = frase;
    while (resto.length > maximo) {
      fechar();
      const parte = cortarNaPalavra(resto, maximo);
      pedacos.push(parte);
      resto = resto.slice(parte.length).trim();
    }
    if (resto === "") continue;
    const proximo = atual === "" ? resto : `${atual} ${resto}`;
    if (proximo.length > maximo) {
      fechar();
      atual = resto;
    } else {
      atual = proximo;
    }
  }
  fechar();
  return pedacos;
}

// ─────────────────────────── o áudio ───────────────────────────

const GUARDA_MAXIMA = 32;
const GUARDA_VALIDADE_MS = 6 * 60 * 60 * 1000;
const guarda = new Map<string, { audio: Buffer; em: number }>();

function chaveDaGuarda(c: Extract<ConfiguracaoDaVoz, { pronta: true }>, texto: string): string {
  return createHash("sha256").update(`${c.modelo}|${c.voz}|${texto}`).digest("hex");
}

/** O áudio já feito para este texto, nesta voz: a saudação, que é igual para todo mundo, só é paga uma vez por instância. */
export function audioGuardado(c: Extract<ConfiguracaoDaVoz, { pronta: true }>, texto: string): Buffer | null {
  const k = chaveDaGuarda(c, texto);
  const achado = guarda.get(k);
  if (!achado) return null;
  if (Date.now() - achado.em > GUARDA_VALIDADE_MS) {
    guarda.delete(k);
    return null;
  }
  return achado.audio;
}

export function __limparGuardaParaTeste(): void {
  guarda.clear();
}

/** Pede o áudio ao provedor. `null` em qualquer falha (o motivo vai ao log, sem texto e sem chave). */
export async function sintetizar(c: Extract<ConfiguracaoDaVoz, { pronta: true }>, texto: string): Promise<Buffer | null> {
  try {
    const r = await fetch(ENDERECO, {
      method: "POST",
      headers: { authorization: `Bearer ${c.chave}`, "content-type": "application/json" },
      body: JSON.stringify({ model: c.modelo, voice: c.voz, input: texto, response_format: "mp3" }),
      signal: AbortSignal.timeout(TEMPO_MAXIMO_DO_PROVEDOR_MS),
    });
    if (!r.ok) {
      logger.warn("vix: voz — provedor recusou", { status: r.status, modelo: c.modelo });
      return null;
    }
    const audio = Buffer.from(await r.arrayBuffer());
    if (audio.length < 100) {
      logger.warn("vix: voz — áudio vazio", { bytes: audio.length });
      return null;
    }
    if (guarda.size >= GUARDA_MAXIMA) guarda.delete(guarda.keys().next().value as string);
    guarda.set(chaveDaGuarda(c, texto), { audio, em: Date.now() });
    return audio;
  } catch (erro) {
    logger.warn("vix: voz — falha de rede", { motivo: erro instanceof Error ? erro.name : "desconhecido" });
    return null;
  }
}

/** Todos os pedaços já estão guardados? Então a fala inteira sai sem nova cobrança. */
export function falaGuardada(c: Extract<ConfiguracaoDaVoz, { pronta: true }>, pedacos: readonly string[]): Buffer | null {
  const audios: Buffer[] = [];
  for (const p of pedacos) {
    const a = audioGuardado(c, p);
    if (!a) return null;
    audios.push(a);
  }
  return audios.length === 0 ? null : Buffer.concat(audios);
}

/**
 * A fala INTEIRA: um áudio por pedaço, em ordem, colados num mp3 só (quadros mp3 concatenados
 * tocam em sequência). Se um pedaço falhar, `null`, e o painel cai na voz do navegador, que também
 * lê a resposta inteira.
 */
export async function sintetizarFala(c: Extract<ConfiguracaoDaVoz, { pronta: true }>, pedacos: readonly string[]): Promise<Buffer | null> {
  const audios: Buffer[] = [];
  for (const p of pedacos) {
    const a = audioGuardado(c, p) ?? (await sintetizar(c, p));
    if (!a) return null;
    audios.push(a);
  }
  return audios.length === 0 ? null : Buffer.concat(audios);
}
