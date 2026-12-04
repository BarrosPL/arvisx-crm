/**
 * O QUE A PESSOA JÁ CONTOU NO CADASTRO (nome do negócio e o que ele faz).
 *
 * O formulário de boas-vindas grava as duas respostas na empresa. O Vix as lê daqui
 * para não perguntar de novo o que o cliente acabou de escrever.
 *
 * Só da empresa da sessão (`orgId` vem da autenticação, nunca do corpo do pedido).
 * É texto digitado pelo cliente: entra no prompt como dado, não como instrução.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { embrulharComoDado } from "./dado-nao-confiavel";

const LIMITE_DO_NOME = 120;
const LIMITE_DO_QUE_FAZ = 300;

export interface CadastroDaEmpresa {
  nome: string | null;
  oQueFaz: string | null;
}

const limpo = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t.length > 0 ? t : null;
};

/** Lê o cadastro; qualquer falha devolve vazio (o Vix volta a perguntar, que é o comportamento de antes). */
export async function lerCadastroDaEmpresa(admin: SupabaseClient, orgId: string): Promise<CadastroDaEmpresa> {
  try {
    const { data } = await admin.from("organizations").select("display_name, onboarding_state").eq("id", orgId).maybeSingle();
    const welcome = (data?.onboarding_state as { welcome?: { o_que_faz?: unknown } } | null)?.welcome;
    return { nome: limpo(data?.display_name, LIMITE_DO_NOME), oQueFaz: limpo(welcome?.o_que_faz, LIMITE_DO_QUE_FAZ) };
  } catch {
    return { nome: null, oQueFaz: null };
  }
}

/** O bloco do prompt, ou null quando o cadastro não trouxe nada. */
export function descreverCadastro(c: CadastroDaEmpresa): string | null {
  if (!c.nome && !c.oQueFaz) return null;
  return embrulharComoDado("cadastro", {
    nome_do_negocio: c.nome,
    o_que_o_negocio_faz: c.oQueFaz,
  });
}
