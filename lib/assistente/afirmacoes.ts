/**
 * A TRAVA "O VIX NÃO DIZ QUE FEZ SEM A FERRAMENTA TER RODADO" (onboarding
 * conduzido pelo Vix, fase 1; ensaios de 27/12/2026, casos impl-03 e impl-06).
 *
 * O modelo (Haiku, decisão do dono: o modelo fica) às vezes escreve "Montei o
 * funil" no mesmo turno em que só PROPÔS o cartão, ou sem cartão nenhum. A
 * escrita só acontece no clique da pessoa, e por isso a fala é conferida no
 * servidor, depois do turno e antes de gravar e de falar, contra o estado REAL
 * dos cartões da conversa (`lerCartoesDaConversa`).
 *
 * Regra: uma frase que afirma uma ação concluída só fica se existe, na
 * conversa, um cartão `executada` de uma capacidade daquela família. Os outros
 * estados (`proposta`, `confirmada`, `cancelada`, `falhou`, `expirada`) não
 * valem. A frase que não passa sai do texto, e o fim ganha uma frase fixa e
 * honesta. Nada aqui chama o modelo de novo.
 *
 * Falso positivo é tão ruim quanto o furo: "você já montou?", "quando eu
 * montar", "ainda não criei", "preparei um cartão para montar o funil" e o
 * passado de uma ação com cartão executado passam como estão.
 */
import type { CartaoLido } from "./estado-dos-cartoes";

export interface FamiliaDeAfirmacao {
  /** O verbo na primeira pessoa do passado (pt, es, en). */
  padrao: RegExp;
  /** O objeto que precisa vir DEPOIS do verbo, na mesma frase; sem objeto, o verbo basta. */
  objeto?: RegExp;
  /** Capacidades cujo cartão executado sustenta a frase. `*` = qualquer cartão executado. */
  capacidades: readonly string[];
  /** A família do WhatsApp: vale o canal conectado, não um cartão. */
  canal?: true;
}

/** Limites de palavra que entendem acento (o `\b` do JavaScript não entende "monté"). */
const palavra = (alternativas: string) => new RegExp(`(?<!\\p{L})(?:${alternativas})(?!\\p{L})`, "iu");

const FUNIL = ["funil_criar", "funil_montar", "funil_alterar", "etapa_criar", "modelo_pronto_instalar", "equipe_pronta_instalar"];

export const FAMILIAS_DE_AFIRMACAO: readonly FamiliaDeAfirmacao[] = [
  {
    padrao: palavra("montei|criei|monté|creé|I set up|I created|I built"),
    objeto: palavra("funil|funis|embudos?|pipelines?|etapas?"),
    capacidades: FUNIL,
  },
  {
    padrao: palavra("instalei|instalé|I installed|installed"),
    objeto: palavra("modelos?|plantillas?|templates?"),
    capacidades: ["modelo_pronto_instalar"],
  },
  {
    padrao: palavra("montei|criei|monté|creé|I set up|I created|I built"),
    objeto: palavra("equipe|equipo|agentes?|team|agents?"),
    capacidades: ["equipe_pronta_instalar"],
  },
  { padrao: palavra("ativei|activé|I activated|activated|publiquei|publiqué|I published"), capacidades: ["equipe_ativar_para_todos", "agente_publicar"] },
  {
    padrao: palavra("cadastrei|registré|I added|added"),
    objeto: /servi|produto|preço|precio|product|price/iu,
    capacidades: ["produto_criar"],
  },
  {
    padrao: palavra("guardei|anotei|salvei|gravei|guardé|anoté|I saved|saved"),
    objeto: palavra("ficha|profile"),
    capacidades: ["ficha_atualizar"],
  },
  {
    padrao: palavra("guardei|criei|guardé|creé|I saved|I created"),
    objeto: palavra("material|materiais|perguntas|preguntas|questions"),
    capacidades: ["conhecimento_criar_perguntas"],
  },
  { padrao: palavra("conectei|conecté|I connected|connected"), objeto: /whats\s?app/iu, capacidades: [], canal: true },
  { padrao: palavra("configurei|configuré|I configured"), capacidades: ["*"] },
];

/**
 * "Está tudo pronto": vale só com um cartão executado DEPOIS da última fala da
 * pessoa (ou com a implantação completa, lida do banco).
 */
export const AFIRMACAO_GENERICA =
  /(?<!\p{L})(?:(?:está|esta|ficou|deixei)\s+tudo\s+(?:pronto|montado|configurado)|tudo\s+(?:está|ficou)\s+pronto|implanta[çc][ãa]o\s+(?:est[áa]\s+)?conclu[íi]da|pronto,\s*(?:já\s+)?(?:fiz|está|configurad|montad|criad|instalad)|(?:está|queda|quedó)\s+todo\s+listo|implantaci[óo]n\s+(?:est[áa]\s+)?(?:terminada|conclu[íi]da|completada)|everything\s+is\s+(?:ready|set\s+up)|all\s+set)/iu;

/**
 * "O funil já está montado" no MESMO turno que propôs um cartão é a falha medida.
 * Sem cartão no turno, a frase em geral descreve o que o sistema leu (o modelo
 * pronto já trouxe o funil) e passa.
 */
const AFIRMACAO_DO_TURNO =
  /(?<!\p{L})(?:(?:já|ya)\s+(?:está|esta|ficou|quedó)\s+(?:pront|montad|criad|instalad|ativ|configurad|list|cread|activ)\p{L}*(?!\s+(?:para|pra|a)(?!\p{L}))|(?:foi|ficou|fue|quedó)\s+(?:montad|criad|instalad|ativad|configurad|cread|activad)\p{L}*)/iu;

/** "Criei um cartão", "preparei o cartão": falar do cartão não é afirmar a ação. */
const FALA_DO_CARTAO =
  /(?<!\p{L})(?:criei|montei|preparei|monté|creé|preparé|I created|I prepared)\s+(?:(?:o|um|os|uns|el|la|una?|the|a)\s+)?(?:cart[ãa]o|cart[õo]es|tarjetas?|cards?)(?!\p{L})/giu;
const CITA_O_CARTAO = /cart[ãa]o|cart[õo]es|tarjeta|\bcard/iu;
/** Negação logo antes do verbo ("ainda não criei", "no monté"). */
const NEGADO = /(?<!\p{L})(?:não|nao|no|not|nunca|never|didn't|haven't)\s+(?:\p{L}+\s+)?$/iu;

export interface ContextoDaAfirmacao {
  cartoesDaConversa: readonly CartaoLido[];
  /** Quantos cartões o turno propôs. */
  cartoesDoTurno: number;
  /** Quando a pessoa falou pela última vez (ISO). null = sem referência: vale qualquer cartão executado. */
  ultimaFalaDaPessoaEm: string | null;
  canalConectado: boolean;
  /** A implantação está completa, lida do banco agora. */
  implantacaoCompleta?: boolean;
}

export type ConferenciaDaAfirmacao = { ok: true } | { ok: false; textoCorrigido: string; trechos: string[] };

export const FRASE_COM_CARTAO_NO_TURNO = "Ainda não fiz essa mudança: ela só acontece quando você confirmar o cartão acima.";
export const FRASE_SEM_CARTAO_NO_TURNO = "Ainda não fiz essa mudança. Se quiser, eu preparo um cartão para você confirmar.";

function afirmacaoNaoNegada(frase: string, padrao: RegExp): { fim: number } | null {
  const global = new RegExp(padrao.source, padrao.flags.includes("g") ? padrao.flags : `${padrao.flags}g`);
  for (const m of frase.matchAll(global)) {
    if (!NEGADO.test(frase.slice(0, m.index))) return { fim: m.index + m[0].length };
  }
  return null;
}

function executadaDepois(c: ContextoDaAfirmacao): boolean {
  const desde = c.ultimaFalaDaPessoaEm ? Date.parse(c.ultimaFalaDaPessoaEm) : Number.NEGATIVE_INFINITY;
  return c.cartoesDaConversa.some((k) => k.estado === "executada" && Date.parse(k.created_at) > desde);
}

/** A frase afirma uma ação que não aconteceu? */
function fraseSemSustento(fraseOriginal: string, c: ContextoDaAfirmacao): boolean {
  const frase = fraseOriginal.replace(FALA_DO_CARTAO, " ");
  const executadas = new Set(c.cartoesDaConversa.filter((k) => k.estado === "executada").map((k) => k.capacidade));

  let casou = false;
  let sustentada = false;
  for (const f of FAMILIAS_DE_AFIRMACAO) {
    const verbo = afirmacaoNaoNegada(frase, f.padrao);
    if (!verbo) continue;
    if (f.objeto && !f.objeto.test(frase.slice(verbo.fim))) continue;
    casou = true;
    const vale = f.canal ? c.canalConectado : f.capacidades.includes("*") ? executadas.size > 0 : f.capacidades.some((x) => executadas.has(x));
    if (vale) sustentada = true;
  }
  if (casou) return !sustentada;

  if (afirmacaoNaoNegada(frase, AFIRMACAO_GENERICA)) return !(c.implantacaoCompleta === true || executadaDepois(c));
  if (c.cartoesDoTurno > 0 && !CITA_O_CARTAO.test(frase) && afirmacaoNaoNegada(frase, AFIRMACAO_DO_TURNO)) return !executadaDepois(c);
  return false;
}

/**
 * Confere a fala final do turno. `ok: true` quando nada afirma ação sem
 * sustento; senão, o texto sem as frases que afirmam e com a frase honesta no fim.
 */
export function conferirAfirmacoes(texto: string, c: ContextoDaAfirmacao, t: (s: string) => string): ConferenciaDaAfirmacao {
  const trechos: string[] = [];
  const linhas = texto.split("\n").map((linha) => {
    const frases = linha.match(/[^.!?]+[.!?]*\s*|[.!?]+\s*/g) ?? [];
    const ficam = frases.filter((f) => {
      if (!fraseSemSustento(f, c)) return true;
      trechos.push(f.trim());
      return false;
    });
    return { original: linha, nova: ficam.join("").trimEnd(), mexeu: ficam.length !== frases.length };
  });
  if (trechos.length === 0) return { ok: true };

  const corpo = linhas
    .filter((l) => !(l.mexeu && l.nova.trim() === ""))
    .map((l) => (l.mexeu ? l.nova : l.original))
    .join("\n")
    .trim();
  const honesta = t(c.cartoesDoTurno > 0 ? FRASE_COM_CARTAO_NO_TURNO : FRASE_SEM_CARTAO_NO_TURNO);
  return { ok: false, textoCorrigido: corpo === "" ? honesta : `${corpo} ${honesta}`, trechos };
}
