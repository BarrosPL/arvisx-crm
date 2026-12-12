/**
 * Agentes de IA de comentários — a FORMA do que entra (migration 9841).
 *
 * Três schemas, um para cada porta que os PRs seguintes vão abrir:
 *
 *   - `configuracaoDoAgenteSchema`: o PATCH da operação do agente (autonomia,
 *     interruptores, funil, teto), com a `revision` que a tela viu;
 *   - `regraDeRoteamentoSchema`: uma regra de qual agente atende cada
 *     comentário de uma conexão (filtros ou padrão);
 *   - `decisaoDoModeloSchema`: a saída do modelo, ESTRITA — qualquer coisa
 *     fora do formato vira "passar para a equipe" no motor (seção 5.4 da spec).
 *
 * Os limites são os mesmos dos CHECKs da 9841, lidos de `vocabulario.ts`.
 */
import { z } from "zod";

import {
  ACOES_DO_AGENTE_DE_COMENTARIOS,
  AUTONOMIAS_DO_AGENTE,
  CLASSES_DE_COMENTARIO,
  PRIORIDADE_MAXIMA,
  PRIORIDADE_MINIMA,
  PRIORIDADE_PADRAO,
  TETO_DE_ITENS_POR_FILTRO,
  TETO_POR_HORA_MAXIMO,
  TETO_POR_HORA_MINIMO,
} from "@/lib/comentarios/agentes/vocabulario";

/** Teto prático de uma resposta do agente (a Meta não documenta limite; spec 5.5). */
export const TAMANHO_MAXIMO_DA_RESPOSTA = 1000;
/** O motivo é uma frase curta para a equipe. */
export const TAMANHO_MAXIMO_DO_MOTIVO = 300;
/** Um id de publicação/anúncio ou uma palavra-chave. */
export const TAMANHO_MAXIMO_DO_ITEM_DE_FILTRO = 200;

const itemDeFiltro = z.string().trim().min(1).max(TAMANHO_MAXIMO_DO_ITEM_DE_FILTRO);

/** Lista de filtro: itens aparados, sem repetidos, até o teto da 9841. */
const listaDeFiltro = z
  .array(itemDeFiltro)
  .max(TETO_DE_ITENS_POR_FILTRO)
  .default([])
  .transform((itens) => [...new Set(itens)]);

export const configuracaoDoAgenteSchema = z
  .object({
    revision: z.number().int().positive(),
    autonomia: z.enum(AUTONOMIAS_DO_AGENTE).optional(),
    responder_publico: z.boolean().optional(),
    chamar_no_privado: z.boolean().optional(),
    criar_lead: z.boolean().optional(),
    ocultar_ofensivo: z.boolean().optional(),
    passar_para_equipe: z.boolean().optional(),
    responder_respostas: z.boolean().optional(),
    preco_em_publico: z.boolean().optional(),
    tambem_em_anuncios: z.boolean().optional(),
    pipeline_id: z.string().uuid().nullable().optional(),
    stage_id: z.string().uuid().nullable().optional(),
    teto_por_hora: z.number().int().min(TETO_POR_HORA_MINIMO).max(TETO_POR_HORA_MAXIMO).optional(),
  })
  .strict()
  .refine((c) => !(c.criar_lead === true && c.pipeline_id === null), {
    message: "Para criar contato e negócio, escolha o funil.",
    path: ["pipeline_id"],
  })
  .refine((c) => !(c.stage_id && c.pipeline_id === null), {
    message: "A etapa precisa de um funil.",
    path: ["stage_id"],
  });
export type ConfiguracaoDoAgente = z.infer<typeof configuracaoDoAgenteSchema>;

export const regraDeRoteamentoSchema = z
  .object({
    channel_session_id: z.string().uuid(),
    padrao: z.boolean().default(false),
    prioridade: z.number().int().min(PRIORIDADE_MINIMA).max(PRIORIDADE_MAXIMA).default(PRIORIDADE_PADRAO),
    filtro_publicacoes: listaDeFiltro,
    filtro_anuncios: listaDeFiltro,
    filtro_palavras: listaDeFiltro,
  })
  .strict()
  .superRefine((r, ctx) => {
    const filtros = r.filtro_publicacoes.length + r.filtro_anuncios.length + r.filtro_palavras.length;
    if (r.padrao && filtros > 0) {
      ctx.addIssue({
        code: "custom",
        message: "O agente padrão atende o que nenhuma regra pegou: ele não tem filtro.",
        path: ["padrao"],
      });
    }
    if (!r.padrao && filtros === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Escolha ao menos uma publicação, um anúncio ou uma palavra — ou marque como agente padrão.",
        path: ["filtro_palavras"],
      });
    }
  });
export type RegraDeRoteamentoEntrada = z.infer<typeof regraDeRoteamentoSchema>;

export const decisaoDoModeloSchema = z
  .object({
    classe: z.enum(CLASSES_DE_COMENTARIO),
    acoes: z
      .array(z.enum(ACOES_DO_AGENTE_DE_COMENTARIOS))
      .min(1)
      .max(ACOES_DO_AGENTE_DE_COMENTARIOS.length)
      .refine((a) => new Set(a).size === a.length, { message: "ação repetida" }),
    texto_publico: z.string().trim().min(1).max(TAMANHO_MAXIMO_DA_RESPOSTA).nullable(),
    texto_privado: z.string().trim().min(1).max(TAMANHO_MAXIMO_DA_RESPOSTA).nullable(),
    motivo: z.string().trim().min(1).max(TAMANHO_MAXIMO_DO_MOTIVO),
  })
  .strict()
  .refine((d) => !d.acoes.includes("responder_publico") || d.texto_publico !== null, {
    message: "responder em público pede o texto público",
    path: ["texto_publico"],
  })
  .refine((d) => !d.acoes.includes("chamar_no_privado") || d.texto_privado !== null, {
    message: "chamar no privado pede o texto privado",
    path: ["texto_privado"],
  });
export type DecisaoDoModelo = z.infer<typeof decisaoDoModeloSchema>;
