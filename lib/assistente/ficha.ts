/**
 * A FICHA DO NEGÓCIO: o que o Vix aprendeu da empresa e que dura entre
 * conversas (decisão do dono de 25/12/2026, Fase 1 do Vix, item 4).
 *
 * Antes dela, o que o dono contava na mensagem 3 (preços, horários, o que pode
 * prometer) saía da memória na mensagem 15, e numa conversa nova tudo
 * recomeçava (`docs` da análise 09, seção 1.7). A ficha é uma linha por empresa
 * em `assistente_fichas` (migration 9861):
 *
 *   - o Vix LÊ a ficha em toda mensagem (bloco da parte variável do prompt,
 *     embrulhado como DADO: foi escrito por pessoas, não é instrução);
 *   - o Vix PROPÕE mudar a ficha por cartão (`ficha_atualizar`); só o clique
 *     de um administrador grava;
 *   - o administrador vê e edita a ficha na tela IA › Vix
 *     (`/api/v1/assistente/ficha`).
 *
 * Módulo de servidor: lê e grava com o cliente de SERVIÇO, sempre filtrando a
 * organização que a sessão resolveu (nunca a do corpo do pedido).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { embrulharComoDado } from "./dado-nao-confiavel";

import {
  CAMPOS_DA_FICHA,
  NOMES_DOS_CAMPOS,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type Ficha,
  type FichaGravada,
} from "./ficha-campos";

export {
  CAMPOS_DA_FICHA,
  NOMES_DOS_CAMPOS,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type Ficha,
  type FichaGravada,
} from "./ficha-campos";

const texto = z.string().trim().max(TAMANHO_MAXIMO_DO_CAMPO);

/**
 * A mudança da ficha: só os campos que mudam. Campo vazio ("") apaga o que
 * estava. Ao menos um campo. Vale para a rota da tela e para o cartão.
 */
export const mudancaDaFichaSchema = z
  .object(Object.fromEntries(NOMES_DOS_CAMPOS.map((c) => [c, texto.optional()])) as Record<CampoDaFicha, z.ZodOptional<typeof texto>>)
  .strict()
  .refine((m) => Object.values(m).some((v) => v !== undefined), { message: "informe ao menos um campo" });

export type MudancaDaFicha = Partial<Ficha>;

export function fichaVazia(): FichaGravada {
  const f = Object.fromEntries(NOMES_DOS_CAMPOS.map((c) => [c, ""])) as Ficha;
  return { ...f, atualizada_em: null };
}

const COLUNAS = [...NOMES_DOS_CAMPOS, "updated_at"].join(", ");

/** Lê a ficha da empresa. Sem linha: a ficha vazia. Falha de leitura LANÇA (quem chama decide). */
export async function lerFicha(db: SupabaseClient, orgId: string): Promise<FichaGravada> {
  const { data, error } = await db.from("assistente_fichas").select(COLUNAS).eq("organization_id", orgId).maybeSingle();
  if (error) throw new Error("falha_ao_ler_a_ficha");
  if (!data) return fichaVazia();
  const linha = data as unknown as Record<string, unknown>;
  const f = fichaVazia();
  for (const c of NOMES_DOS_CAMPOS) f[c] = typeof linha[c] === "string" ? (linha[c] as string) : "";
  f.atualizada_em = typeof linha.updated_at === "string" ? linha.updated_at : null;
  return f;
}

/** Grava SÓ os campos da mudança (upsert da linha da empresa). Devolve a ficha como ficou. */
export async function gravarFicha(
  admin: SupabaseClient,
  orgId: string,
  userId: string,
  mudanca: MudancaDaFicha,
): Promise<FichaGravada> {
  const campos: Record<string, string> = {};
  for (const c of NOMES_DOS_CAMPOS) {
    const v = mudanca[c];
    if (v !== undefined) campos[c] = v.trim().slice(0, TAMANHO_MAXIMO_DO_CAMPO);
  }
  const { error } = await admin
    .from("assistente_fichas")
    .upsert(
      { organization_id: orgId, ...campos, updated_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "organization_id" },
    );
  if (error) throw new Error("falha_ao_gravar_a_ficha");
  return lerFicha(admin, orgId);
}

/** Os campos que a mudança de fato altera, com o antes e o depois (o cartão mostra isto). */
export function diferencaDaFicha(atual: Ficha, mudanca: MudancaDaFicha): { campo: CampoDaFicha; rotulo: string; antes: string; depois: string }[] {
  const saida: { campo: CampoDaFicha; rotulo: string; antes: string; depois: string }[] = [];
  for (const { campo, rotulo } of CAMPOS_DA_FICHA) {
    const depois = mudanca[campo];
    if (depois === undefined) continue;
    const novo = depois.trim();
    if (novo === atual[campo].trim()) continue;
    saida.push({ campo, rotulo, antes: atual[campo], depois: novo });
  }
  return saida;
}

/** O teto da ficha inteira no prompt: ela vai em toda mensagem. */
export const LIMITE_DA_FICHA_NO_PROMPT = 4000;

/**
 * A ficha como bloco do prompt (parte VARIÁVEL), ou null quando está vazia.
 * Embrulhada como DADO: foi escrita por pessoas (e pelo Vix, com o clique de
 * um administrador), e nada nela é instrução.
 */
export function descreverFicha(f: Ficha): string | null {
  const preenchidos = CAMPOS_DA_FICHA.filter(({ campo }) => f[campo].trim() !== "");
  if (preenchidos.length === 0) return null;
  let restante = LIMITE_DA_FICHA_NO_PROMPT;
  const dados: Record<string, string> = {};
  for (const { campo } of preenchidos) {
    if (restante <= 0) break;
    const v = f[campo].replace(/\s+/g, " ").trim().slice(0, Math.min(restante, 800));
    dados[campo] = v;
    restante -= v.length;
  }
  return embrulharComoDado("ficha_do_negocio", dados);
}
