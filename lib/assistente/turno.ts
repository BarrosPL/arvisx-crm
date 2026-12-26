/**
 * UM TURNO DO VIX: a pergunta do usuário, o laço do modelo com as ferramentas
 * do catálogo, e a resposta em stream.
 *
 * O que o modelo alcança daqui, e SÓ isto:
 *
 *   - capacidade de leitura  → `executarLeitura`. O resultado volta ao modelo
 *     dentro do bloco de dado não confiável (`embrulharComoDado`);
 *   - capacidade de escrita  → `proporEscrita`, que GRAVA O CARTÃO e não
 *     altera mais nada. A execução mora em `./confirmar.ts`, que este arquivo
 *     não importa (cerca: `tests/unit/assistente-catalogo-cerca.test.ts`).
 *
 * O conjunto de ferramentas já vem recortado por papel, plano, módulo e modo
 * (`capacidadesOferecidas`), e cada chamada é conferida de novo no executor:
 * o recorte é conforto para o modelo, não a trava.
 *
 * Limites do turno: `ferramentasPorTurno` chamadas de ferramenta (a que passa
 * recebe recusa, e o laço para no passo seguinte) e, no stream, uma cauda
 * retida para o filtro de segredo alcançar uma chave que chegue em pedaços.
 *
 * Custo (onda 1 das melhorias do Vix, 21/12/2026):
 *   - CACHE DE PROMPT: o prompt chega em duas partes (`PromptDoVix`). A FIXA
 *     (regras, tom, o que é só pela tela) vem primeiro, com o ponto de cache de
 *     1 h no fim: na Anthropic as ferramentas vêm antes do system, então o ponto
 *     cobre ferramentas + parte fixa, iguais entre pessoas do mesmo papel e
 *     plano. A parte VARIÁVEL (nome, tela, implantação, cartões) vem depois,
 *     sem ponto. Com mais de um passo, o ponto de 5 min no nível do pedido põe
 *     a cauda da conversa no cache: o passo 2 relê o passo 1 a 10% do preço.
 *     Outros provedores ignoram a marcação;
 *   - TETO DE SAÍDA por passo (`tetoDeSaida`): 500 tokens, ou o que a
 *     ferramenta oferecida mais pesada declarar para preencher a entrada dela.
 *
 para outro pagador e sem nova tentativa; o erro
 * encerra o turno com o motivo classificado. Nada de mensagem técnica sai daqui.
 */
import {
  stepCountIs,
  streamText,
  tool,
  type LanguageModel,
  type ModelMessage,
  type SystemModelMessage,
  type ToolSet,
} from "ai";

import { ORIENTACAO_AO_MODELO_SOBRE_CLIENTE_FINAL } from "./cliente-final";

import { embrulharComoDado } from "./dado-nao-confiavel";
import { capacidadesOferecidas, executarLeitura, proporEscrita, type DependenciasDoExecutor } from "./executor";
import { mascararSegredos } from "./filtro-de-segredo";
import type { MotivoDeIndisponibilidade, ProvedorPronto } from "./provedor/tipos";
import type { ContextoDoAssistente, Modo } from "./tipos";

/** Quantos caracteres do fim ficam retidos até o filtro de segredo poder vê-los inteiros. */
export const CAUDA_RETIDA = 160;

export interface CartaoDoTurno {
  acaoId: string;
  capacidade: string;
  nivel: "escrever" | "sensivel";
  resumo: string;
  itens: { id: string; rotulo: string }[];
  expiraEm: string;
}

/** O prompt do Vix em duas partes: a fixa (cacheada) e a que muda a cada pessoa ou mensagem. */
export interface PromptDoVix {
  fixo: string;
  variavel: string;
}

/** O teto de saída padrão por passo: uma resposta curta, como o prompt pede. */
export const TETO_DE_SAIDA_PADRAO = 500;

/** O teto do turno: o padrão, ou o maior que uma ferramenta oferecida precisa para preencher a entrada. */
export function tetoDeSaida(oferecidas: readonly { saidaMaxima?: number }[]): number {
  return Math.max(TETO_DE_SAIDA_PADRAO, ...oferecidas.map((c) => c.saidaMaxima ?? 0));
}

const CACHE_DO_PREFIXO = { anthropic: { cacheControl: { type: "ephemeral", ttl: "1h" } } } as const;
const CACHE_DA_CAUDA = { anthropic: { cacheControl: { type: "ephemeral", ttl: "5m" } } } as const;

/** As opções do pedido: a cauda no cache e, por cima, o que o provedor pede (o esforço). */
export function opcoesDoPedido(p: Pick<ProvedorPronto, "opcoesDoProvedor">) {
  return { anthropic: { ...CACHE_DA_CAUDA.anthropic, ...(p.opcoesDoProvedor?.anthropic ?? {}) } };
}

/** O system como vai ao provedor: a parte fixa com o ponto de cache; a variável depois, sem ponto. */
export function systemDoTurno(p: PromptDoVix): SystemModelMessage[] {
  const partes: SystemModelMessage[] = [{ role: "system", content: p.fixo, providerOptions: CACHE_DO_PREFIXO }];
  if (p.variavel.trim() !== "") partes.push({ role: "system", content: p.variavel });
  return partes;
}

export interface EntradaDoTurno {
  ctx: ContextoDoAssistente;
  conversaId: string;
  modo: Modo;
  system: PromptDoVix;
  /** O histórico curto e, por último, a mensagem nova do usuário. */
  mensagens: ModelMessage[];
  provedor: ProvedorPronto;
  ferramentasPorTurno: number;
  deps: DependenciasDoExecutor;
  /** Recebe o texto já mascarado, em pedaços. */
  aoEscrever: (pedaco: string) => void;
  aoCartao: (cartao: CartaoDoTurno) => void;
  /**
   * O guia de telas apontou uma tela que a pessoa PODE abrir. O endereço vem
   * do catálogo de navegação (a capacidade `telas_apontar` confere), nunca do
   * texto do modelo: é com ele que o painel desenha o botão de abrir.
   */
  aoApontarTela?: (tela: { nome: string; abrir: string; botao?: string }) => void;
  /**
   * O modelo foi consultar algo. Recebe só o NOME da ferramenta; o painel o
   * transforma na frase fixa de `andamento.ts` ("Lendo as etapas do funil…").
   * Nunca passa o que foi lido.
   */
  aoAndamento?: (ferramenta: string) => void;
}

export interface ResultadoDoTurno {
  /** O texto inteiro da resposta, já mascarado. Vazio quando falhou antes de escrever. */
  texto: string;
  cartoes: CartaoDoTurno[];
  /**
   * Tokens do turno. Quando o provedor falha no meio, é a soma dos passos que
   * TERMINARAM (o que o modelo já cobrou), nunca zero inventado.
   */
  uso: UsoDoTurno;
  chamadasDeFerramenta: number;
  /** Os nomes das ferramentas chamadas, na ordem, com repetição (para a medição). */
  ferramentas: string[];
  /** Presente quando o provedor falhou. */
  falha?: MotivoDeIndisponibilidade;
}

/** Tokens do turno. A entrada INCLUI o que foi lido ou gravado no cache. */
export interface UsoDoTurno {
  entrada: number;
  saida: number;
  cacheLeitura?: number;
  cacheEscrita?: number;
}

/** Emite o texto mascarado, segurando a cauda. */
function criarEmissor(aoEscrever: (pedaco: string) => void) {
  let acumulado = "";
  let emitido = 0;
  return {
    receber(delta: string) {
      acumulado += delta;
      const mascarado = mascararSegredos(acumulado);
      const limite = mascarado.length - CAUDA_RETIDA;
      if (limite <= emitido) return;
      // Corta num espaço: metade de uma palavra pode ser metade de uma chave.
      const corte = mascarado.lastIndexOf(" ", limite);
      if (corte <= emitido) return;
      aoEscrever(mascarado.slice(emitido, corte));
      emitido = corte;
    },
    fechar(): string {
      const mascarado = mascararSegredos(acumulado);
      if (mascarado.length > emitido) aoEscrever(mascarado.slice(emitido));
      emitido = mascarado.length;
      return mascarado;
    },
    escreveuAlgo: () => emitido > 0,
  };
}

/** A capacidade cujo resultado vira botão de abrir tela no painel. */
export const CAPACIDADE_DE_APONTAR_TELA = "telas_apontar";

const RECUSA_POR_LIMITE_DE_FERRAMENTAS =
  "Limite de consultas desta resposta atingido. Responda agora com o que você já tem e diga o que faltou conferir.";

export async function rodarTurno(e: EntradaDoTurno): Promise<ResultadoDoTurno> {
  const oferecidas = await capacidadesOferecidas(e.ctx, e.deps, e.modo);
  const cartoes: CartaoDoTurno[] = [];
  const ferramentasChamadas: string[] = [];
  let chamadas = 0;

  const ferramentas: ToolSet = {};
  for (const cap of oferecidas) {
    ferramentas[cap.nome] = tool({
      description: cap.descricao,
      // `loose`: campo a mais NÃO é descartado em silêncio pelo SDK. Ele chega ao
      // executor, que valida no modo estrito, recusa e audita (um argumento
      // nomeando outra empresa vira recusa registrada, não um campo ignorado).
      inputSchema: cap.entrada.loose(),
      execute: async (args: unknown) => {
        chamadas += 1;
        ferramentasChamadas.push(cap.nome);
        if (chamadas > e.ferramentasPorTurno) return RECUSA_POR_LIMITE_DE_FERRAMENTAS;
        e.aoAndamento?.(cap.nome);
        if (cap.nivel === "ler") {
          const r = await executarLeitura(cap.nome, args, e.ctx, e.deps);
          if (r.ok && cap.nome === CAPACIDADE_DE_APONTAR_TELA) {
            const d = r.dados as { pode_abrir?: unknown; nome?: unknown; abrir?: unknown; botao?: unknown } | null;
            if (d?.pode_abrir === true && typeof d.abrir === "string" && typeof d.nome === "string") {
              e.aoApontarTela?.({ nome: d.nome, abrir: d.abrir, ...(typeof d.botao === "string" ? { botao: d.botao } : {}) });
            }
          }
          return embrulharComoDado(
            cap.nome,
            r.ok
              ? r.dados
              : {
                  recusado: true,
                  motivo: r.motivo,
                  ...(r.motivo === "alcanca_cliente_final" ? { orientacao: ORIENTACAO_AO_MODELO_SOBRE_CLIENTE_FINAL } : {}),
                },
          );
        }
        const r = await proporEscrita(cap.nome, args, e.conversaId, e.ctx, e.deps);
        if (!r.ok) {
          return embrulharComoDado(cap.nome, {
            recusado: true,
            motivo: r.motivo,
            ...(r.motivo === "alcanca_cliente_final" ? { orientacao: ORIENTACAO_AO_MODELO_SOBRE_CLIENTE_FINAL } : {}),
          });
        }
        const cartao: CartaoDoTurno = {
          acaoId: r.acaoId,
          capacidade: cap.nome,
          nivel: r.nivel,
          resumo: r.resumo,
          itens: r.itens,
          expiraEm: r.expiraEm,
        };
        cartoes.push(cartao);
        e.aoCartao(cartao);
        return "Cartão criado e mostrado ao usuário. NADA foi alterado ainda: a ação só acontece se ele confirmar. Diga em uma frase o que o cartão fará e espere.";
      },
    });
  }

  const emissor = criarEmissor(e.aoEscrever);

  // O que os passos JÁ TERMINADOS consumiram: se o provedor cair no passo 3, os
  // passos 1 e 2 já foram cobrados e entram na medição (não zero).
  const usoDosPassos: UsoDoTurno = { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 };

  const tentar = async (
    model: LanguageModel,
  ): Promise<{ ok: true; uso: UsoDoTurno } | { ok: false; erro: unknown }> => {
    let erroDoStream: unknown = null;
    try {
      const resposta = streamText({
        model,
        system: systemDoTurno(e.system),
        messages: e.mensagens,
        tools: ferramentas,
        // O raciocínio do modelo conta como saída: a margem do provedor entra no teto de cada passo.
        maxOutputTokens: tetoDeSaida(oferecidas) + (e.provedor.margemDeRaciocinio ?? 0),
        // A cauda da conversa no cache: só vale com mais de um passo (o limite de ferramentas é sempre ≥ 1).
        // As opções do provedor (o esforço) vão junto, no mesmo objeto da Anthropic.
        providerOptions: opcoesDoPedido(e.provedor),
        // Um passo a mais que o limite: o modelo recebe a recusa e ainda fecha a resposta.
        stopWhen: stepCountIs(e.ferramentasPorTurno + 2),
        onStepFinish: ({ usage }) => {
          usoDosPassos.entrada += usage.inputTokens ?? 0;
          usoDosPassos.saida += usage.outputTokens ?? 0;
          usoDosPassos.cacheLeitura = (usoDosPassos.cacheLeitura ?? 0) + (usage.inputTokenDetails?.cacheReadTokens ?? 0);
          usoDosPassos.cacheEscrita = (usoDosPassos.cacheEscrita ?? 0) + (usage.inputTokenDetails?.cacheWriteTokens ?? 0);
        },
        onError: ({ error }) => {
          erroDoStream = error;
        },
      });
      for await (const delta of resposta.textStream) emissor.receber(delta);
      if (erroDoStream) return { ok: false, erro: erroDoStream };
      const uso = await resposta.totalUsage;
      return {
        ok: true,
        uso: {
          entrada: uso.inputTokens ?? 0,
          saida: uso.outputTokens ?? 0,
          cacheLeitura: uso.inputTokenDetails?.cacheReadTokens ?? 0,
          cacheEscrita: uso.inputTokenDetails?.cacheWriteTokens ?? 0,
        },
      };
    } catch (erro) {
      return { ok: false, erro: erroDoStream ?? erro };
    }
  };

  const tentativa = await tentar(e.provedor.model);

  if (!tentativa.ok) {
    return {
      texto: emissor.fechar(),
      cartoes,
      uso: usoDosPassos,
      chamadasDeFerramenta: chamadas,
      ferramentas: ferramentasChamadas,
      falha: e.provedor.classificarFalha(tentativa.erro),
    };
  }
  return {
    texto: emissor.fechar(),
    cartoes,
    uso: tentativa.uso,
    chamadasDeFerramenta: chamadas,
    ferramentas: ferramentasChamadas,
  };
}
