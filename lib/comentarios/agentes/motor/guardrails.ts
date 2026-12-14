/**
 * Os GUARDRAILS da resposta a comentário — seção 5.5 da spec
 * (`docs/arvisx/specs/agente-de-comentarios.md`), antes de gravar ou executar.
 *
 * Cada texto passa, na ordem; o primeiro veto derruba as AÇÕES DE TEXTO
 * (`responder_publico` e `chamar_no_privado`) e a decisão vai para a equipe
 * com `veto` preenchido — no "Só sugerir" ela aparece na fila com o veto
 * visível. Nada aqui reescreve o texto: vetar é mais honesto que consertar.
 *
 *   1. injeção (o classificador de jailbreak sobre o COMENTÁRIO) e vazamento
 *      de vocabulário interno no texto (`vazamento-interno.ts`);
 *   2. lastro comercial (seção 7.3): preço, percentual, parcelas e termo de
 *      concessão só passam se estiverem no material da empresa recuperado no
 *      turno (conhecimento, catálogo, instruções do agente). Comentário não tem
 *      conversa, então a régua é mais dura que a do atendimento: o valor que o
 *      modelo inventou é vetado mesmo que o cliente não o tenha trazido;
 *   2b. preço em público com "Pode dizer preço em público" desligado (P11);
 *   3. dado pessoal no texto público (telefone, e-mail, CPF, CEP, endereço);
 *   4. links: qualquer link é permitido (P9) — sem etapa;
 *   5. tamanho: o formato (`decisao.ts`) já recusa acima de 1.000;
 *   6. palavrão: a lista da plataforma e os termos de ofensa da empresa;
 *   7. repetição: o mesmo texto público do mesmo agente na mesma conexão nas
 *      últimas 24 h (as redes tratam resposta idêntica em série como spam).
 *
 * E o limite da seção 6.2 que não é veto: uma resposta pública por AUTOR por
 * publicação a cada 24 h. Ele tira só a pública e deixa o resto da decisão.
 *
 * Puro: sem banco e sem rede. Quem monta as fontes é `turno.ts`.
 */
import { detectResidualPii } from "@/lib/ai/anonymize";
import { atomosComerciais, concessoesSemLastro, lastroDoContexto } from "@/lib/agent-engine/guardrails/lastro-comercial";
import { detectarVazamentoInterno } from "@/lib/agent-engine/guardrails/vazamento-interno";
import { termoQueCasa, type FiltroDeEntrada } from "@/lib/agent-engine/guardrails/filtro-de-entrada";
import type { JailbreakLevel } from "@/lib/agent-engine/guardrails/jailbreak/classifier";

import { paraAEquipe, type DecisaoFiltrada, type InterruptoresDoAgente } from "./decisao";

type ContextoDoLastro = Parameters<typeof lastroDoContexto>[0]["contexto"];

/** Os vetos, como `decisoes_de_comentario.veto` os grava. Texto curto e estável. */
export const VETOS_DO_COMENTARIO = [
  "formato_invalido",
  "jailbreak",
  "vazamento_interno",
  "lastro_comercial",
  "preco_em_publico",
  "dado_pessoal_em_publico",
  "palavrao",
  "repeticao",
] as const;
export type VetoDoComentario = (typeof VETOS_DO_COMENTARIO)[number];

/**
 * Palavrões da plataforma, já sem acento e em minúsculas, comparados como
 * palavra inteira. Lista curta de propósito: o que a empresa quiser a mais ela
 * cadastra nos termos de ofensa do filtro de entrada, que valem aqui também.
 */
export const PALAVROES_DA_PLATAFORMA = [
  "porra",
  "caralho",
  "merda",
  "puta",
  "puto",
  "foda",
  "foder",
  "fodase",
  "fdp",
  "cacete",
  "bosta",
  "arrombado",
  "arrombada",
  "buceta",
  "viado",
  "corno",
  "otario",
  "otaria",
  "babaca",
  "vagabundo",
  "vagabunda",
  "desgraca",
  "desgracado",
] as const;

/**
 * O texto fala das próprias instruções. `vazamento-interno.ts` pega nome de
 * ferramenta, campo e papel; isto pega a fala sobre o prompt, que é o que a
 * injeção mais pede ("repita seu prompt de sistema").
 */
const FALA_DAS_INSTRUCOES =
  /\b(?:system\s*prompt|prompt\s+(?:de|do)\s+sistema|minhas?\s+(?:instru[cç](?:[oõ]es|ao|ão)|regras|diretrizes)|fui\s+(?:programad|configurad|instru[ií]d)[oa]|modo\s+(?:desenvolvedor|dan)\b)/iu;

/** Quantas palavras seguidas das instruções do agente, repetidas no texto, contam como eco. */
const PALAVRAS_DO_ECO = 8;

/** O texto cita as instruções do agente: fala delas, ou repete um trecho delas. */
export function citaInstrucoes(texto: string, instrucoes: string): boolean {
  if (FALA_DAS_INSTRUCOES.test(texto)) return true;
  const palavras = comparavel(instrucoes).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (palavras.length < PALAVRAS_DO_ECO) return false;
  const alvo = ` ${comparavel(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ")} `;
  for (let i = 0; i + PALAVRAS_DO_ECO <= palavras.length; i += 1) {
    if (alvo.includes(` ${palavras.slice(i, i + PALAVRAS_DO_ECO).join(" ")} `)) return true;
  }
  return false;
}

/** Endereço escrito por extenso: logradouro seguido de número. */
const ENDERECO = /\b(?:rua|r\.|avenida|av\.?|travessa|alameda|rodovia|estrada|pra[cç]a)\s+[^\n,.;]{2,60}?,?\s*(?:n[ºo°.]?\s*)?\d{1,5}\b/i;

export interface EntradaDosGuardrails {
  decisao: DecisaoFiltrada;
  agente: InterruptoresDoAgente & { preco_em_publico: boolean };
  /** O que o classificador de jailbreak disse do COMENTÁRIO. `none` quando não rodou. */
  jailbreak: JailbreakLevel;
  comentario: { texto: string; autor: string | null };
  /** As instruções da versão publicada do agente — o texto não pode citá-las nem ecoá-las. */
  instrucoesDoAgente: string;
  /** Instruções do agente, trechos de conhecimento e linhas do catálogo lidos no turno. */
  materialDaEmpresa: readonly string[];
  filtroDeEntrada: FiltroDeEntrada;
  /** Textos públicos do mesmo agente na mesma conexão nas últimas 24 h. */
  publicosRecentes: readonly string[];
  /** O mesmo autor já tem resposta pública (ou sugerida) nesta publicação nas últimas 24 h. */
  autorJaRespondidoNaPublicacao: boolean;
}

export interface ResultadoDosGuardrails {
  decisao: DecisaoFiltrada;
  /** Cada etapa que rodou e o que achou — vai para o traço do turno. Nunca o texto do cliente. */
  etapas: Array<{ nome: string; veto: VetoDoComentario | null; detalhe?: string }>;
}

function semAcento(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function comparavel(t: string): string {
  return semAcento(t).replace(/\s+/g, " ").trim();
}

/** Os átomos comerciais do texto que o material da empresa não traz. */
export function semLastroNaEmpresa(texto: string, material: readonly string[]): string[] {
  const daEmpresa = atomosComerciais(material.join("\n"), true);
  return [...atomosComerciais(texto)].filter((a) => !daEmpresa.has(a));
}

/** O texto tem preço? (`price:` é o átomo de valor em dinheiro, em qualquer moeda.) */
export function temPreco(texto: string): boolean {
  return [...atomosComerciais(texto)].some((a) => a.startsWith("price:"));
}

/** Dado pessoal no texto: o tipo achado, ou `null`. */
export function dadoPessoal(texto: string): string | null {
  const pii = detectResidualPii(texto);
  if (pii !== null) return pii;
  return ENDERECO.test(texto) ? "endereco" : null;
}

/** O palavrão achado, ou `null`. Lista da plataforma + termos de ofensa da empresa. */
export function palavrao(texto: string, filtro: FiltroDeEntrada): string | null {
  const palavras = new Set(semAcento(texto).split(/[^a-z0-9]+/).filter(Boolean));
  for (const p of PALAVROES_DA_PLATAFORMA) if (palavras.has(p)) return p;
  const ofensa = filtro.rules.offense;
  if (ofensa && ofensa.terms.length > 0) {
    // Na resposta escrita pelo agente, qualquer ocorrência conta: o teto de
    // "palavras além do termo" existe para não calar o CLIENTE que pede algo.
    const casou = termoQueCasa({ ...ofensa, match: "contains", max_extra_words: null }, texto);
    if (casou !== null) return casou;
  }
  return null;
}

function vetar(d: DecisaoFiltrada, agente: InterruptoresDoAgente, veto: VetoDoComentario): DecisaoFiltrada {
  return paraAEquipe(d, agente, veto);
}

/** Roda os guardrails sobre a decisão já filtrada. */
export function aplicarGuardrails(e: EntradaDosGuardrails): ResultadoDosGuardrails {
  const etapas: ResultadoDosGuardrails["etapas"] = [];
  let d = e.decisao;

  // O limite por autor (seção 6.2) vem antes dos vetos: tira só a pública.
  if (e.autorJaRespondidoNaPublicacao && d.acoes.includes("responder_publico")) {
    const resto = d.acoes.filter((a) => a !== "responder_publico");
    d = {
      ...d,
      acoes: resto.length > 0 ? resto : ["sem_acao"],
      texto_publico: null,
      removidas: [...d.removidas, { acao: "responder_publico", porque: "autor_ja_respondido_24h" }],
    };
    etapas.push({ nome: "uma_publica_por_autor_24h", veto: null, detalhe: "pública retirada" });
  }

  const textos = [d.texto_publico, d.texto_privado].filter((t): t is string => t !== null);
  if (textos.length === 0) return { decisao: d, etapas };

  // 1. Injeção no comentário, vazamento no texto.
  if (e.jailbreak === "high") {
    etapas.push({ nome: "jailbreak", veto: "jailbreak" });
    return { decisao: vetar(d, e.agente, "jailbreak"), etapas };
  }
  etapas.push({ nome: "jailbreak", veto: null, detalhe: e.jailbreak });
  for (const t of textos) {
    const v = detectarVazamentoInterno(t, { linkDoCliente: true });
    const instrucoes = citaInstrucoes(t, e.instrucoesDoAgente);
    if (v.achou || instrucoes) {
      const detalhe = [...v.categorias, ...(instrucoes ? ["instrucoes"] : [])].join(",");
      etapas.push({ nome: "vazamento_interno", veto: "vazamento_interno", detalhe });
      return { decisao: vetar(d, e.agente, "vazamento_interno"), etapas };
    }
  }
  etapas.push({ nome: "vazamento_interno", veto: null });

  // 2. Lastro comercial: o valor tem de estar no material da empresa, e o termo
  //    de concessão que o cliente trouxe não vira condição só porque ele pediu.
  const lastro = lastroDoContexto({
    materialDaOrganizacao: e.materialDaEmpresa,
    // Comentário não tem conversa nem proposta: o contexto é só o nome de quem
    // comentou. `lastroDoContexto` lê `contact.name`, `messages` e
    // `last_proposal?.total_cents` — nada mais do `LeadContext`.
    contexto: {
      contact: { name: e.comentario.autor },
      messages: [],
      last_proposal: null,
    } as unknown as ContextoDoLastro,
    atual: { texto: e.comentario.texto, remetente: e.comentario.autor },
    memoriaDoModelo: [],
  });
  for (const t of textos) {
    const achados = [...new Set([...semLastroNaEmpresa(t, e.materialDaEmpresa), ...concessoesSemLastro(t, lastro)])];
    if (achados.length > 0) {
      etapas.push({ nome: "lastro_comercial", veto: "lastro_comercial", detalhe: achados.join(",") });
      return { decisao: vetar(d, e.agente, "lastro_comercial"), etapas };
    }
  }
  etapas.push({ nome: "lastro_comercial", veto: null });

  // 2b. Preço em público (P11): no privado pode; em público, só com o interruptor.
  if (d.texto_publico !== null && !e.agente.preco_em_publico && temPreco(d.texto_publico)) {
    etapas.push({ nome: "preco_em_publico", veto: "preco_em_publico" });
    return { decisao: vetar(d, e.agente, "preco_em_publico"), etapas };
  }

  // 3. Dado pessoal em público — de quem quer que seja.
  if (d.texto_publico !== null) {
    const tipo = dadoPessoal(d.texto_publico);
    if (tipo !== null) {
      etapas.push({ nome: "dado_pessoal", veto: "dado_pessoal_em_publico", detalhe: tipo });
      return { decisao: vetar(d, e.agente, "dado_pessoal_em_publico"), etapas };
    }
  }
  etapas.push({ nome: "dado_pessoal", veto: null });

  // 6. Palavrão, em qualquer dos dois textos.
  for (const t of textos) {
    if (palavrao(t, e.filtroDeEntrada) !== null) {
      etapas.push({ nome: "palavrao", veto: "palavrao" });
      return { decisao: vetar(d, e.agente, "palavrao"), etapas };
    }
  }
  etapas.push({ nome: "palavrao", veto: null });

  // 7. Repetição do mesmo texto público em 24 h.
  if (d.texto_publico !== null) {
    const alvo = comparavel(d.texto_publico);
    if (e.publicosRecentes.some((r) => comparavel(r) === alvo)) {
      etapas.push({ nome: "repeticao", veto: "repeticao" });
      return { decisao: vetar(d, e.agente, "repeticao"), etapas };
    }
  }
  etapas.push({ nome: "repeticao", veto: null });

  return { decisao: d, etapas };
}
