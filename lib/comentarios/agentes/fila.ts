/**
 * Fila de aprovação dos agentes de comentários — as regras puras (PR 5).
 *
 * Spec: `docs/arvisx/specs/agente-de-comentarios.md`, seções 5.7 e 9.2. Este
 * módulo não fala com banco nem com rede: a tela o importa para desenhar (prazo
 * da privada, ações permitidas) e o servidor (`./aprovacao.ts`) para decidir.
 * Uma régua só, para a tela nunca oferecer o que o servidor recusaria.
 */
import { z } from "zod";

import {
  ACOES_DO_AGENTE_DE_COMENTARIOS,
  INTERRUPTOR_DA_ACAO,
  type AcaoDoAgenteDeComentarios,
  type ClasseDeComentario,
  type EstadoDaDecisao,
  type RedeDeComentario,
} from "./vocabulario";

/**
 * O prazo da resposta privada: 7 dias a partir do comentário (regra da rede).
 * É o mesmo `JANELA_DA_RESPOSTA_PRIVADA_MS` de `lib/comentarios/acoes.ts` — a
 * tela não importa módulo de servidor; `fila.test.ts` confere que os dois são
 * iguais.
 */
export const PRAZO_DA_PRIVADA_MS = 7 * 24 * 60 * 60 * 1000;

/** O teto do texto editado: o mesmo de `TETO_DE_TRANSPORTE_DO_TEXTO`. */
export const TETO_DO_TEXTO_DA_SUGESTAO = 10_000;

/**
 * A ordem em que as ações saem (seção 5.6). A pública por último: se a privada
 * falhar, a pública "te chamei no direct" não sai.
 */
export const ORDEM_DE_EXECUCAO = [
  "ocultar",
  "passar_para_equipe",
  "criar_lead",
  "chamar_no_privado",
  "responder_publico",
] as const satisfies readonly AcaoDoAgenteDeComentarios[];
export type AcaoExecutavel = (typeof ORDEM_DE_EXECUCAO)[number];

/** Estados em que a sugestão ainda pode ser aprovada ou descartada. */
export const ESTADOS_ABERTOS_DA_SUGESTAO = ["aguardando", "vencida"] as const satisfies readonly EstadoDaDecisao[];

export function sugestaoAberta(estado: string): boolean {
  return (ESTADOS_ABERTOS_DA_SUGESTAO as readonly string[]).includes(estado);
}

/** Quando o prazo da privada acaba. */
export function fimDoPrazoDaPrivada(comentadoEm: string): Date {
  return new Date(Date.parse(comentadoEm) + PRAZO_DA_PRIVADA_MS);
}

/** O prazo da privada já passou? */
export function privadaVencida(comentadoEm: string, agora: Date): boolean {
  return agora.getTime() > fimDoPrazoDaPrivada(comentadoEm).getTime();
}

/** Os interruptores do agente, como `agentes_de_comentarios` os grava. */
export type InterruptoresDaFila = Record<Exclude<(typeof INTERRUPTOR_DA_ACAO)[AcaoDoAgenteDeComentarios], null>, boolean>;

/**
 * As ações que a pessoa pode deixar marcadas ao editar: as que o agente tem
 * ligadas (a edição troca "só entre as que o agente tem ligadas", seção 5.7),
 * mais `sem_acao`. Com o prazo vencido, a privada sai da lista.
 */
export function acoesPermitidas(
  interruptores: InterruptoresDaFila,
  vencida: boolean,
): AcaoDoAgenteDeComentarios[] {
  return ACOES_DO_AGENTE_DE_COMENTARIOS.filter((a) => {
    if (a === "chamar_no_privado" && vencida) return false;
    const coluna = INTERRUPTOR_DA_ACAO[a];
    return coluna === null || interruptores[coluna];
  });
}

/** As ações na ordem de execução, sem `sem_acao` e sem repetição. */
export function ordenarAcoes(acoes: readonly AcaoDoAgenteDeComentarios[]): AcaoExecutavel[] {
  return ORDEM_DE_EXECUCAO.filter((a) => acoes.includes(a));
}

/**
 * Confere a escolha final de ações e textos (a da decisão ou a editada) antes de
 * qualquer efeito. Devolve o primeiro problema, com o código que a rota usa, ou
 * `null` quando dá para aprovar.
 */
export function problemaDaEscolha(e: {
  acoes: readonly AcaoDoAgenteDeComentarios[];
  texto_publico: string | null;
  texto_privado: string | null;
  permitidas: readonly AcaoDoAgenteDeComentarios[];
  vencida: boolean;
}): { code: string; mensagem: string } | null {
  if (e.acoes.length === 0) return { code: "sem_acoes", mensagem: "Escolha pelo menos uma ação." };
  if (e.acoes.includes("sem_acao") && e.acoes.length > 1) {
    return { code: "sem_acao_com_outras", mensagem: "“Nenhuma ação” não combina com outras ações." };
  }
  if (e.acoes.includes("chamar_no_privado") && e.vencida) {
    return {
      code: "sugestao_vencida",
      mensagem: "O prazo da resposta privada (7 dias) já passou. Tire a resposta privada para aprovar o resto.",
    };
  }
  const fora = e.acoes.filter((a) => !e.permitidas.includes(a));
  if (fora.length > 0) {
    return { code: "acao_desligada", mensagem: "Uma das ações está desligada neste agente." };
  }
  if (e.acoes.includes("responder_publico") && !e.texto_publico?.trim()) {
    return { code: "texto_publico_vazio", mensagem: "Escreva a resposta pública ou tire essa ação." };
  }
  if (e.acoes.includes("chamar_no_privado") && !e.texto_privado?.trim()) {
    return { code: "texto_privado_vazio", mensagem: "Escreva a mensagem privada ou tire essa ação." };
  }
  return null;
}

/** O desfecho de uma ação executada na aprovação. */
export interface ResultadoDaAcao {
  acao: AcaoExecutavel | "sem_acao";
  ok: boolean;
  /** A resposta ficou só registrada (conexão em modo de registro). */
  simulada?: boolean;
  /** O código da recusa (`janela_de_7_dias`, `ja_respondido`…), quando falhou. */
  code?: string;
  mensagem?: string;
  /** A ação não rodou porque uma anterior falhou. */
  pulada?: boolean;
}

/**
 * O estado da decisão depois da execução, na régua da taxa de aprovação
 * (`taxaDeAprovacao` em `./tela.ts`):
 *  - tudo saiu e ninguém editou → `executada` (com `aprovada_por_user_id`, conta
 *    como "aprovada sem edição");
 *  - tudo saiu e a pessoa editou → fica `editada` (conta como "com edição");
 *  - alguma ação falhou → `falhou` (fora da taxa: a pessoa não pode ser medida
 *    pelo que a rede recusou).
 */
export function estadoDepoisDaExecucao(editada: boolean, resultados: readonly ResultadoDaAcao[]): EstadoDaDecisao {
  if (resultados.some((r) => !r.ok)) return "falhou";
  return editada ? "editada" : "executada";
}

/**
 * Executa as ações em ordem e para na primeira falha: as seguintes ficam
 * `pulada`. Parar é o que a seção 5.6 pede para a pública (não dizer "te chamei
 * no direct" se a privada não saiu) e é o seguro para o resto: a pessoa vê o que
 * aconteceu e decide, em vez de o sistema seguir no escuro.
 */
export async function executarEmOrdem(
  acoes: readonly AcaoExecutavel[],
  executar: (acao: AcaoExecutavel) => Promise<{ simulada?: boolean }>,
  lerRecusa: (erro: unknown) => { code: string; mensagem: string },
): Promise<ResultadoDaAcao[]> {
  const resultados: ResultadoDaAcao[] = [];
  let parou = false;
  for (const acao of acoes) {
    if (parou) {
      resultados.push({ acao, ok: false, pulada: true, code: "pulada" });
      continue;
    }
    try {
      const r = await executar(acao);
      resultados.push({ acao, ok: true, ...(r.simulada !== undefined ? { simulada: r.simulada } : {}) });
    } catch (erro) {
      const { code, mensagem } = lerRecusa(erro);
      resultados.push({ acao, ok: false, code, mensagem });
      parou = true;
    }
  }
  return resultados;
}

// ─── o que a tela recebe ────────────────────────────────────────────────────

/** Um aviso do texto editado (P10): a pessoa vê e pode seguir assim mesmo. */
export interface AvisoDaEdicao {
  campo: "texto_publico" | "texto_privado";
  tipo: "dado_pessoal" | "palavrao";
  /** O tipo de dado pessoal (`telefone`, `email`…) ou a palavra achada. */
  detalhe: string;
}

/** Uma sugestão do agente, como a fila a mostra. */
export interface Sugestao {
  id: string;
  revision: number;
  estado: EstadoDaDecisao;
  classe: ClasseDeComentario;
  acoes: AcaoDoAgenteDeComentarios[];
  texto_publico: string | null;
  texto_privado: string | null;
  motivo: string | null;
  veto: string | null;
  criada_em: string;
  agente: { id: string; nome: string | null };
  /** As ações que a pessoa pode deixar marcadas ao editar. */
  acoes_permitidas: AcaoDoAgenteDeComentarios[];
  privada_vencida: boolean;
  prazo_da_privada: string;
  comentario: {
    id: string;
    rede: RedeDeComentario;
    channel_session_id: string;
    autor: string | null;
    texto: string | null;
    comentado_em: string;
    estado: string;
    /** O motivo de ter ido para a equipe (sub-tela "Com a equipe"). */
    motivo_da_equipe: string | null;
    anuncio: { id: string; titulo: string | null } | null;
    apagado_na_rede: boolean;
  };
  publicacao: { legenda: string | null; link: string | null } | null;
}

// ─── entrada das rotas ──────────────────────────────────────────────────────

const revision = z.number().int().positive();
const textoEditado = z.string().max(TETO_DO_TEXTO_DA_SUGESTAO).nullable().optional();

export const aprovarSugestaoSchema = z
  .object({
    /** A revisão que a tela viu. Outra pessoa mexeu antes → 409. */
    revision,
    /** Presente = "Editar e aprovar". Campo ausente fica como o agente sugeriu. */
    edicao: z
      .object({
        acoes: z.array(z.enum(ACOES_DO_AGENTE_DE_COMENTARIOS)).min(1).max(ACOES_DO_AGENTE_DE_COMENTARIOS.length).optional(),
        texto_publico: textoEditado,
        texto_privado: textoEditado,
      })
      .strict()
      .optional(),
    /** A pessoa viu os avisos do texto editado (P10: aviso, não bloqueio) e segue. */
    confirmar_avisos: z.boolean().optional(),
  })
  .strict();
export type AprovarSugestao = z.infer<typeof aprovarSugestaoSchema>;

export const descartarSugestaoSchema = z.object({ revision }).strict();

export const FILAS_DE_SUGESTOES = ["aprovar", "equipe"] as const;
export type FilaDeSugestoes = (typeof FILAS_DE_SUGESTOES)[number];

export const filtrosDaFilaSchema = z.object({
  fila: z.enum(FILAS_DE_SUGESTOES).default("aprovar"),
  canal: z.string().uuid().optional(),
  limite: z.coerce.number().int().min(1).max(100).optional(),
});
