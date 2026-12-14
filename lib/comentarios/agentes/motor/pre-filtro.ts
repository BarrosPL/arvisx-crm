/**
 * O PRÉ-FILTRO do turno de comentário — a etapa 1 da seção 5.2 da spec
 * (`docs/arvisx/specs/agente-de-comentarios.md`). Sem modelo, custo zero.
 *
 * Na ordem da spec; o primeiro que casa decide e encerra o turno:
 *
 *   1. comentário da própria conta (as três barreiras de `registrarComentario`
 *      já seguram a entrada; aqui é a segunda chance, com o que o banco sabe
 *      AGORA) — sai sem decisão;
 *   2. já tem resposta (pública, privada ou o comentário saiu de `novo`) — sai;
 *   3. resposta a outra resposta, com "Responder respostas" desligado (P8) —
 *      fica `novo`, sem decisão, visível na tela;
 *   4. ao vivo — sai: a Meta não aceita resposta pública nem ocultação;
 *   5. só emoji, só marcação de amigo, ou vazio — `sem_acao`, motivo "sem pergunta";
 *   6. o filtro de entrada da empresa (ofensa e spam) — `ocultar` (interruptor
 *      ligado) ou `passar_para_equipe`, sem modelo;
 *   7. comentário com mais de 48 h — `passar_para_equipe`, nunca resposta fora de hora.
 *
 * Mais um, que a spec põe na seção 5.7 e vale já aqui: comentário APAGADO ou
 * OCULTADO na rede (9842) não tem a quem responder — sai sem decisão.
 *
 * Puro: sem banco e sem rede. Quem lê as linhas é `turno.ts`.
 */
import {
  julgarEntrada,
  type CategoriaDoFiltro,
  type FiltroDeEntrada,
} from "@/lib/agent-engine/guardrails/filtro-de-entrada";

import type { AcaoDoAgenteDeComentarios, ClasseDeComentario } from "../vocabulario";

/** Janela de processamento (seção 6.2): passou disso, a equipe decide. */
export const JANELA_DO_COMENTARIO_MS = 48 * 60 * 60 * 1000;

/** O comentário como o turno o lê do banco. */
export interface ComentarioDoTurno {
  id: string;
  organization_id: string;
  channel_session_id: string;
  rede: string;
  comment_id: string;
  parent_comment_id: string | null;
  media_id: string | null;
  ad_id: string | null;
  ao_vivo: boolean;
  author_id: string | null;
  author_username: string | null;
  author_name: string | null;
  text: string | null;
  commented_at: string;
  estado: string;
  public_reply: unknown;
  private_reply: unknown;
  hidden: unknown;
  removido_na_rede_em: string | null;
  oculto_na_rede_em: string | null;
}

/** Os interruptores do agente que o pré-filtro lê. */
export interface InterruptoresDoPreFiltro {
  ocultar_ofensivo: boolean;
  passar_para_equipe: boolean;
  responder_respostas: boolean;
}

export interface EntradaDoPreFiltro {
  comentario: ComentarioDoTurno;
  agente: InterruptoresDoPreFiltro;
  /** O nome de usuário da conta conectada (`usuarioDaConta`), ou `null` quando não se sabe. */
  usuarioDaConta: string | null;
  /** O id do comentário é o de uma resposta pública que o próprio CRM gravou. */
  ehRespostaDoCrm: boolean;
  filtroDeEntrada: FiltroDeEntrada;
  agora: Date;
}

export type MotivoDeSaida =
  | "propria_conta"
  | "ja_respondido"
  | "resposta_a_resposta"
  | "ao_vivo"
  | "apagado_ou_oculto_na_rede";

export type MotivoDaDecisaoSemModelo =
  | "sem_pergunta"
  | "filtro_de_entrada"
  | "comentario_velho";

export type DesfechoDoPreFiltro =
  /** Segue para orçamento, contexto e modelo. */
  | { segue: true }
  /** Encerra sem gravar decisão; o comentário fica como está. */
  | { segue: false; grava: false; motivo: MotivoDeSaida }
  /** Encerra com uma decisão tomada sem modelo. */
  | {
      segue: false;
      grava: true;
      motivo: MotivoDaDecisaoSemModelo;
      classe: ClasseDeComentario;
      acoes: AcaoDoAgenteDeComentarios[];
      /** Texto curto para a fila e o traço — nunca a fala do cliente. */
      explicacao: string;
      /** A categoria do filtro que casou, quando foi ele. */
      categoria?: CategoriaDoFiltro;
    };

function normalizarUsuario(valor: string | null): string | null {
  if (valor === null) return null;
  const limpo = valor.trim().replace(/^@/, "").toLowerCase();
  return limpo === "" ? null : limpo;
}

/**
 * Sobra alguma coisa além de emoji, marcação de amigo, pontuação e espaço?
 *
 * Os emojis são tirados por `Extended_Pictographic` e pelos modificadores
 * (tom de pele, seletor de variação, ZWJ, bandeiras), e NÃO por
 * `Emoji_Component`: essa classe inclui os dígitos 0–9 e o `#`, e "quanto
 * custa o 2?" perderia o número.
 */
export function semPergunta(texto: string | null): boolean {
  if (texto === null) return true;
  const resto = texto
    .replace(/@[\p{L}\p{N}._]+/gu, " ")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/[\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu, " ")
    .replace(/[\p{P}\p{S}\s]/gu, "");
  return resto === "";
}

function temResposta(c: ComentarioDoTurno): boolean {
  return c.public_reply != null || c.private_reply != null;
}

/** A decisão do pré-filtro. Mesmas entradas, mesma resposta. */
export function preFiltrar(e: EntradaDoPreFiltro): DesfechoDoPreFiltro {
  const c = e.comentario;

  // 1. Própria conta: nome de usuário igual ao da conta, ou o id é de uma resposta do CRM.
  const autor = normalizarUsuario(c.author_username);
  if (e.ehRespostaDoCrm || (autor !== null && autor === e.usuarioDaConta)) {
    return { segue: false, grava: false, motivo: "propria_conta" };
  }

  // 2. Já respondido, ou alguém já mexeu (ignorado, com a equipe, sugerido…).
  if (temResposta(c) || c.estado !== "novo") {
    return { segue: false, grava: false, motivo: "ja_respondido" };
  }

  // Apagado ou ocultado na rede: não há a quem responder.
  if (c.removido_na_rede_em !== null || c.oculto_na_rede_em !== null || c.hidden != null) {
    return { segue: false, grava: false, motivo: "apagado_ou_oculto_na_rede" };
  }

  // 3. Resposta a resposta (P8). O roteamento já pula a regra do agente que não
  //    responde respostas; esta é a guarda para o caso de a configuração ter
  //    mudado entre o enfileirar e o turno.
  if (c.parent_comment_id && !e.agente.responder_respostas) {
    return { segue: false, grava: false, motivo: "resposta_a_resposta" };
  }

  // 4. Ao vivo.
  if (c.ao_vivo) return { segue: false, grava: false, motivo: "ao_vivo" };

  // 5. Só emoji, marcação ou vazio.
  if (semPergunta(c.text)) {
    return {
      segue: false,
      grava: true,
      motivo: "sem_pergunta",
      classe: "marcacao",
      acoes: ["sem_acao"],
      explicacao: "sem pergunta: só emoji, marcação de amigo ou vazio",
    };
  }

  // 6. O filtro de entrada da empresa — só ofensa e spam (fora de assunto não
  //    é motivo para ocultar ninguém).
  const filtro = julgarEntrada(
    {
      ...e.filtroDeEntrada,
      rules: {
        ...(e.filtroDeEntrada.rules.offense ? { offense: e.filtroDeEntrada.rules.offense } : {}),
        ...(e.filtroDeEntrada.rules.spam ? { spam: e.filtroDeEntrada.rules.spam } : {}),
      },
    },
    [c.text ?? ""],
  );
  if (filtro.barra) {
    const classe: ClasseDeComentario = filtro.categoria === "spam" ? "spam" : "ofensivo";
    const acoes: AcaoDoAgenteDeComentarios[] = e.agente.ocultar_ofensivo
      ? ["ocultar"]
      : e.agente.passar_para_equipe
        ? ["passar_para_equipe"]
        : ["sem_acao"];
    return {
      segue: false,
      grava: true,
      motivo: "filtro_de_entrada",
      classe,
      acoes,
      explicacao: `filtro de entrada da empresa: ${classe === "spam" ? "spam" : "ofensa"}`,
      categoria: filtro.categoria,
    };
  }

  // 7. Velho demais para responder agora.
  const quando = Date.parse(c.commented_at);
  if (Number.isFinite(quando) && e.agora.getTime() - quando > JANELA_DO_COMENTARIO_MS) {
    return {
      segue: false,
      grava: true,
      motivo: "comentario_velho",
      classe: "outro",
      acoes: e.agente.passar_para_equipe ? ["passar_para_equipe"] : ["sem_acao"],
      explicacao: "comentário com mais de 48 h: a equipe decide",
    };
  }

  return { segue: true };
}
