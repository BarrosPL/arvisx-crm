import { z } from "zod";

import { INTERVALOS, MOEDAS, RECURSOS, RECURSOS_DO_PLANO, type Moeda, type RecursoDoPlano } from "@/lib/cobranca/vocabulario";
import { formatCents } from "@/lib/money";
import { interfaceSettingsSchema } from "@/lib/navigation/interface";

/**
 * O plano de cobrança da instalação (`cobranca_planos`, spec da cobrança §2.2).
 * São os mesmos limites dos CHECKs da tabela, para a recusa sair com nome antes
 * do banco. A régua é a mesma na rota e no formulário de /admin/cobranca.
 * `moeda` é uma de `MOEDAS` (migrations 9801, 9332 e 9625); ausente na
 * criação, o default (BRL).
 *
 * Os campos de teto NÃO são digitados aqui: saem de `RECURSOS` (vocabulario.ts),
 * que declara a coluna e o piso de cada recurso. Um recurso novo entra no
 * vocabulário e aparece no schema sozinho — o contrário (schema sem o campo)
 * faria a rota aceitar o payload e o banco recusar o valor.
 */
const INT4_MAX = 2_147_483_647;

type ColunaDeRecurso = (typeof RECURSOS)[RecursoDoPlano]["coluna"];

/** O teto de um recurso: inteiro >= piso do CHECK, ou `null` (sem limite). */
const teto = (recurso: RecursoDoPlano) =>
  z.number().int().min(RECURSOS[recurso].minimo).max(INT4_MAX).nullable();

const TETOS = Object.fromEntries(
  RECURSOS_DO_PLANO.map((recurso) => [RECURSOS[recurso].coluna, teto(recurso)]),
) as { [C in ColunaDeRecurso]: z.ZodNullable<z.ZodNumber> };

const TETOS_OPCIONAIS = Object.fromEntries(
  RECURSOS_DO_PLANO.map((recurso) => [RECURSOS[recurso].coluna, teto(recurso).optional()]),
) as { [C in ColunaDeRecurso]: z.ZodOptional<z.ZodNullable<z.ZodNumber>> };

/**
 * As telas do plano (migration 9802): o MESMO `preset` + `destinos` do
 * `InterfaceEditor` e de `interfaceSettingsSchema`, e só eles —
 * `bloquearAteAssumir` e `compras_campos` são preferência da empresa, não do
 * plano, e o objeto estrito os recusa. As portas essenciais valem em todo plano
 * e não precisam (nem podem ser tiradas) aqui.
 */
export const interfaceDoPlanoSchema = z.strictObject({
  preset: interfaceSettingsSchema.shape.preset,
  destinos: interfaceSettingsSchema.shape.destinos,
});
export type InterfaceDoPlano = z.infer<typeof interfaceDoPlanoSchema>;

/** O piso do CHECK `preco_cents >= 500`: R$ 5,00 ou € 5,00, a mesma régua nas duas moedas. */
export const PRECO_MINIMO_CENTS = 500;

/** A recusa do preço abaixo do piso, escrita na moeda do plano. Sem moeda (edição parcial), a frase neutra. */
export function mensagemDoPrecoMinimo(moeda?: Moeda): string {
  if (moeda === undefined) return "O preço mínimo é 5,00 na moeda do plano.";
  const minimo = formatCents(PRECO_MINIMO_CENTS, moeda);
  return moeda === "BRL" ? `O preço mínimo é ${minimo}: abaixo disso o boleto não sai.` : `O preço mínimo é ${minimo}.`;
}

function precoNoPiso(v: { preco_cents?: number; moeda?: Moeda }, ctx: z.RefinementCtx): void {
  if (v.preco_cents !== undefined && v.preco_cents < PRECO_MINIMO_CENTS) {
    ctx.addIssue({ code: "custom", path: ["preco_cents"], message: mensagemDoPrecoMinimo(v.moeda) });
  }
}

/**
 * Os textos do plano (migration 9803), escritos pelo dono em /admin/cobranca: o
 * código não tem texto de plano fixo. Os tetos são os mesmos dos CHECKs. Texto
 * vazio vira `null` (o banco recusa string vazia); lista vazia também.
 */
export const TETOS_DOS_TEXTOS = {
  descricao_curta: 140,
  para_quem: 200,
  como_funciona: 600,
  destaques: { itens: 8, caracteres: 120 },
  limites: { itens: 5, caracteres: 200 },
} as const;

const textoOpcional = (max: number) =>
  z.string().trim().max(max).nullable().transform((v) => (v ? v : null));
const frasesOpcionais = (teto: { itens: number; caracteres: number }) =>
  z
    .array(z.string().trim().min(1).max(teto.caracteres))
    .max(teto.itens)
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const campos = {
  nome: z.string().trim().min(1).max(60),
  // O piso (500) é conferido em `precoNoPiso`, que conhece a moeda do corpo.
  preco_cents: z.number().int(),
  moeda: z.enum(MOEDAS),
  intervalo: z.enum(INTERVALOS),
  trial_dias: z.number().int().min(0).max(90),
  padrao_no_cadastro: z.boolean(),
  oferecido_ao_cliente: z.boolean(),
  interface_settings: interfaceDoPlanoSchema,
  descricao_curta: textoOpcional(TETOS_DOS_TEXTOS.descricao_curta),
  para_quem: textoOpcional(TETOS_DOS_TEXTOS.para_quem),
  destaques: frasesOpcionais(TETOS_DOS_TEXTOS.destaques),
  limites: frasesOpcionais(TETOS_DOS_TEXTOS.limites),
  como_funciona: textoOpcional(TETOS_DOS_TEXTOS.como_funciona),
  inclui_agentes_arvisx: z.boolean(),
  // Migration 9807: o plano não é vendido por Managed Payments (usa Stripe Tax).
  fora_do_managed_payments: z.boolean(),
  // Migration 9825: conversas com IA por ciclo, o que o cliente vê (IA-POR-PLANO.md).
  // Não é recurso de `fn_limite_do_plano` (fica fora de RECURSOS): o CHECK é
  // `>= 1`, e `null` = sem franquia (só o teto em dólar para a IA).
  franquia_conversas_ia: z.number().int().min(1).max(INT4_MAX).nullable(),
};

export const novoPlanoSchema = z.strictObject({
  nome: campos.nome,
  preco_cents: campos.preco_cents,
  moeda: campos.moeda.optional(),
  intervalo: campos.intervalo,
  trial_dias: campos.trial_dias,
  ...TETOS_OPCIONAIS,
  padrao_no_cadastro: campos.padrao_no_cadastro.optional(),
  oferecido_ao_cliente: campos.oferecido_ao_cliente.optional(),
  // Ausente na criação = o default da coluna (completa).
  interface_settings: campos.interface_settings.optional(),
  // Ausentes na criação = nulos (e o marcador, false): nenhum texto inventado.
  descricao_curta: campos.descricao_curta.optional(),
  para_quem: campos.para_quem.optional(),
  destaques: campos.destaques.optional(),
  limites: campos.limites.optional(),
  como_funciona: campos.como_funciona.optional(),
  inclui_agentes_arvisx: campos.inclui_agentes_arvisx.optional(),
  fora_do_managed_payments: campos.fora_do_managed_payments.optional(),
  franquia_conversas_ia: campos.franquia_conversas_ia.optional(),
  // Na criação, sem moeda vale o default da coluna (BRL): a frase já sai nela.
}).superRefine((v, ctx) => precoNoPiso({ ...v, moeda: v.moeda ?? "BRL" }, ctx));

export const edicaoDoPlanoSchema = z
  .strictObject({ ...campos, ...TETOS, arquivado: z.boolean() })
  .partial()
  .superRefine(precoNoPiso)
  .refine((v) => Object.keys(v).length > 0, "Nada para mudar.");

/**
 * O `SELECT` do plano inteiro — string LITERAL de propósito: o supabase-js só
 * tipa as colunas devolvidas quando o argumento é um literal (um `join()` vira
 * `string` e o retorno degrada para `GenericStringError`). As colunas dos tetos
 * são as do vocabulário, e `vocabulario.test.ts` reprova se uma delas faltar
 * aqui — a lista digitada não fica sem gate.
 */
export const COLUNAS_DO_PLANO =
  "id, nome, preco_cents, moeda, intervalo, trial_dias, max_assentos, max_canais, teto_ia_usd_cents, franquia_conversas_ia, padrao_no_cadastro, oferecido_ao_cliente, interface_settings, descricao_curta, para_quem, destaques, limites, como_funciona, inclui_agentes_arvisx, fora_do_managed_payments, arquivado_em, created_at, updated_at";
