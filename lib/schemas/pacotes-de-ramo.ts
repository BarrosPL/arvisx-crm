/**
 * Entrada das rotas dos Modelos prontos (`/api/v1/pacotes-de-ramo/…`).
 *
 * As respostas às perguntas do Vix são texto da pessoa: teto de tamanho aqui,
 * e o mesmo tratamento do questionário da Equipe pronta quando entram no
 * prompt dos agentes.
 */
import { z } from "zod";

import { DECISOES } from "@/lib/pacotes-de-ramo/motor/planejar";
import { MODOS_DA_INSTALACAO } from "@/lib/pacotes-de-ramo/vocabulario";

const chaveDeDecisao = z.string().regex(/^[a-zA-Z]+:[a-z0-9][a-z0-9_:-]{0,120}$/);

export const respostasSchema = z.record(z.string().regex(/^[a-z_]{1,40}$/), z.string().trim().max(2000)).refine((r) => Object.keys(r).length <= 20, {
  message: "Respostas demais.",
});

export const decisoesSchema = z.record(chaveDeDecisao, z.enum(DECISOES)).refine((d) => Object.keys(d).length <= 300, {
  message: "Decisões demais.",
});

/**
 * "Ajustar antes de instalar": atalho e texto de uma resposta rápida do modelo,
 * trocados pela pessoa. Mesmas regras do modelo (atalho em minúsculas, texto até
 * 1000 caracteres). Chave que o modelo não tem é ignorada pelo motor.
 */
export const ajustesSchema = z
  .record(
    z.string().regex(/^respostas:[a-z0-9][a-z0-9_-]{0,60}$/),
    z.strictObject({
      atalho: z.string().trim().regex(/^\/[a-z0-9-]{1,39}$/, "atalho: /minusculas"),
      texto: z.string().trim().min(1).max(1000),
    }),
  )
  .refine((a) => Object.keys(a).length <= 20, { message: "Ajustes demais." });

export const instalarPacoteSchema = z.strictObject({
  modo: z.enum(MODOS_DA_INSTALACAO).default("tela"),
  respostas: respostasSchema.default({}),
  decisoes: decisoesSchema.default({}),
  ajustes: ajustesSchema.default({}),
});

export const desfazerItemSchema = z.strictObject({
  confirmar_editado: z.boolean().default(false),
});

export const desfazerTudoSchema = z.strictObject({
  palavra: z.string().max(40),
  confirmar_editados: z.boolean().default(false),
});

export const atualizarPacoteSchema = z.strictObject({
  decisoes: decisoesSchema.default({}),
  aplicar_mesmo_assim: z.array(z.string().uuid()).max(300).default([]),
});
