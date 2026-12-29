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
  ORIGENS_DA_FICHA,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type Ficha,
  type FichaGravada,
  type MudancaNoHistorico,
  type OrigemDaFicha,
} from "./ficha-campos";

export {
  CAMPOS_DA_FICHA,
  NOMES_DOS_CAMPOS,
  ORIGENS_DA_FICHA,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type Ficha,
  type FichaGravada,
  type MudancaNoHistorico,
  type OrigemDaFicha,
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
  return fichaDaLinha(data as unknown as Record<string, unknown> | null);
}

/** A ficha a partir de uma linha lida (do Supabase ou do `pg`). Sem linha: a ficha vazia. */
function fichaDaLinha(linha: Record<string, unknown> | null): FichaGravada {
  const f = fichaVazia();
  if (!linha) return f;
  for (const c of NOMES_DOS_CAMPOS) f[c] = typeof linha[c] === "string" ? (linha[c] as string) : "";
  const quando = linha.updated_at;
  f.atualizada_em = typeof quando === "string" ? quando : quando instanceof Date ? quando.toISOString() : null;
  return f;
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

// ───────────────────────── o perfil: uma escrita só ─────────────────────────

/** O pedaço do `pg` que `gravarPerfil` usa (os testes passam um de mentira). */
export interface ConexaoDoPerfil {
  query(sql: string, valores?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  release(): void;
}
export interface PoolDoPerfil {
  connect(): Promise<ConexaoDoPerfil>;
}

/** Teto do questionário da Equipe pronta (`lib/schemas/equipe-pronta.ts`) para cada espelho. */
const TETO_DO_O_QUE_FAZ = 1000;
const TETO_DA_CIDADE = 120;
const SITUACOES_NO_MAXIMO = 10;
const TETO_DA_SITUACAO = 200;

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** As linhas não vazias de um texto, aparadas e sem marcador de lista. */
function linhas(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter((l) => l !== "");
}

/**
 * OS ESPELHOS NO QUESTIONÁRIO DA EQUIPE PRONTA (`equipe_pronta_perfis.respostas`),
 * puro: devolve as respostas novas, ou `null` quando nada muda.
 *
 * A ficha é a fonte dos FATOS do negócio; o questionário guarda os botões de
 * comportamento da equipe (tom, primeiro passo, desconto...), que nada perdem.
 * Onde os dois falam da mesma coisa:
 *
 *   - `o_que_vende` → `negocio.o_que_faz`, só se estiver vazio (semente);
 *   - `onde_atende` → `negocio.cidade`, só se estiver vazia (primeira linha);
 *   - `quando_chamar_humano` → `humano.situacoes` (uma situação por linha, até
 *     10): é o mesmo fato, e o renderizador não o repete na seção da ficha.
 *
 * Só os campos que MUDARAM agora espelham: um texto antigo da ficha nunca
 * sobrescreve o que a pessoa mudou depois na tela Equipe pronta.
 */
export function espelharNoQuestionario(respostas: unknown, ficha: Ficha, mudados: readonly CampoDaFicha[]): Record<string, unknown> | null {
  if (!ehObjeto(respostas)) return null;
  const novo: Record<string, unknown> = { ...respostas };
  let mudou = false;
  const negocio: Record<string, unknown> = ehObjeto(respostas.negocio) ? { ...respostas.negocio } : {};
  const vazio = (v: unknown) => typeof v !== "string" || v.trim() === "";

  if (mudados.includes("o_que_vende") && ficha.o_que_vende.trim() !== "" && vazio(negocio.o_que_faz)) {
    negocio.o_que_faz = ficha.o_que_vende.trim().slice(0, TETO_DO_O_QUE_FAZ);
    mudou = true;
  }
  const lugar = linhas(ficha.onde_atende)[0];
  if (mudados.includes("onde_atende") && lugar && vazio(negocio.cidade)) {
    negocio.cidade = lugar.slice(0, TETO_DA_CIDADE);
    mudou = true;
  }
  if (mudou) novo.negocio = negocio;

  const situacoes = linhas(ficha.quando_chamar_humano)
    .slice(0, SITUACOES_NO_MAXIMO)
    .map((l) => l.slice(0, TETO_DA_SITUACAO));
  if (mudados.includes("quando_chamar_humano") && situacoes.length > 0) {
    const humano: Record<string, unknown> = ehObjeto(respostas.humano) ? { ...respostas.humano } : {};
    if (JSON.stringify(humano.situacoes) !== JSON.stringify(situacoes)) {
      novo.humano = { ...humano, situacoes };
      mudou = true;
    }
  }
  return mudou ? novo : null;
}

export interface PerfilGravado {
  ficha: FichaGravada;
  /** Os campos que de fato mudaram, com o antes e o depois. */
  mudancas: ReturnType<typeof diferencaDaFicha>;
  /** A Equipe pronta está instalada? Então a ficha nova só chega a ela por `equipe_atualizar`. */
  equipeInstalada: boolean;
  /** O modo da equipe instalada (D3: em ensaio, atualizar é cartão simples; ativa, reforçado). */
  modoDaEquipe: "ensaio" | "ativo" | null;
}

/**
 * GRAVAR O PERFIL (PR-B do "Vix implantador"): a ÚNICA escrita da ficha. Numa
 * transação, com a linha da empresa travada:
 *
 *   1. grava só os campos que mudam em `assistente_fichas`;
 *   2. uma linha por campo em `assistente_fichas_historico` (o texto de antes e
 *      de depois, quem e por onde: o dono vê e volta pela tela);
 *   3. os espelhos no questionário da Equipe pronta (`espelharNoQuestionario`).
 *
 * A ficha entra no texto dos agentes da Equipe pronta (seção "O que o dono
 * definiu"), e por isso fica no hash: depois de gravar, a equipe instalada
 * aparece "desatualizada", e a mudança só chega aos clientes por
 * `equipe_atualizar` (decisão D2 do dono: por versão nova).
 *
 * `orgId` e `userId` vêm SEMPRE da sessão (rota ou cartão), nunca do corpo.
 */
export async function gravarPerfil(
  pool: PoolDoPerfil,
  orgId: string,
  userId: string,
  origem: OrigemDaFicha,
  mudanca: MudancaDaFicha,
): Promise<PerfilGravado> {
  const db = await pool.connect();
  let aberta = false;
  try {
    await db.query("begin");
    aberta = true;
    await db.query("insert into assistente_fichas (organization_id) values ($1) on conflict (organization_id) do nothing", [orgId]);
    const { rows } = await db.query(`select ${COLUNAS} from assistente_fichas where organization_id = $1 for update`, [orgId]);
    const atual = fichaDaLinha(rows[0] ?? null);
    const mudancas = diferencaDaFicha(atual, mudanca);
    const { rows: equipe } = await db.query(
      "select estado, modo, respostas from equipe_pronta_perfis where organization_id = $1 for update",
      [orgId],
    );
    const equipeInstalada = equipe[0]?.estado === "instalado";
    const modoDaEquipe = equipeInstalada ? (equipe[0]?.modo === "ativo" ? "ativo" : "ensaio") : null;
    if (mudancas.length === 0) {
      await db.query("commit");
      aberta = false;
      return { ficha: atual, mudancas, equipeInstalada, modoDaEquipe };
    }

    const depois: FichaGravada = { ...atual };
    for (const m of mudancas) depois[m.campo] = m.depois.slice(0, TAMANHO_MAXIMO_DO_CAMPO);
    const sets = mudancas.map((m, i) => `${m.campo} = $${i + 3}`).join(", ");
    const { rows: gravada } = await db.query(
      `update assistente_fichas set ${sets}, updated_by = $2, updated_at = now() where organization_id = $1 returning updated_at`,
      [orgId, userId, ...mudancas.map((m) => depois[m.campo])],
    );
    depois.atualizada_em = gravada[0]?.updated_at ? new Date(String(gravada[0].updated_at)).toISOString() : null;

    const valores: unknown[] = [orgId, userId, origem];
    const tuplas = mudancas.map((m) => {
      valores.push(m.campo, m.antes.slice(0, TAMANHO_MAXIMO_DO_CAMPO), depois[m.campo]);
      const n = valores.length;
      return `($1, $${n - 2}, $${n - 1}, $${n}, $3, $2)`;
    });
    await db.query(
      `insert into assistente_fichas_historico (organization_id, campo, antes, depois, origem, user_id) values ${tuplas.join(", ")}`,
      valores,
    );

    if (equipe[0]) {
      const espelho = espelharNoQuestionario(equipe[0].respostas, depois, mudancas.map((m) => m.campo));
      if (espelho) {
        await db.query(
          "update equipe_pronta_perfis set respostas = $2::jsonb, updated_by = $3, updated_at = now() where organization_id = $1",
          [orgId, JSON.stringify(espelho), userId],
        );
      }
    }

    await db.query("commit");
    aberta = false;
    return { ficha: depois, mudancas, equipeInstalada, modoDaEquipe };
  } catch (erro) {
    if (aberta) await db.query("rollback").catch(() => undefined);
    throw erro instanceof Error && erro.message.startsWith("falha_") ? erro : new Error("falha_ao_gravar_a_ficha");
  } finally {
    db.release();
  }
}

/** O histórico da ficha, do mais novo para o mais velho (a tela mostra e oferece voltar). */
export async function lerHistoricoDaFicha(db: SupabaseClient, orgId: string, limite = 30): Promise<MudancaNoHistorico[]> {
  const { data, error } = await db
    .from("assistente_fichas_historico")
    .select("id, campo, antes, depois, origem, created_at")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw new Error("falha_ao_ler_o_historico");
  const campos = new Set<string>(NOMES_DOS_CAMPOS);
  return ((data ?? []) as Record<string, unknown>[])
    .filter((l) => campos.has(String(l.campo)))
    .map((l) => ({
      id: String(l.id),
      campo: l.campo as CampoDaFicha,
      antes: typeof l.antes === "string" ? l.antes : "",
      depois: typeof l.depois === "string" ? l.depois : "",
      origem: (ORIGENS_DA_FICHA as readonly string[]).includes(String(l.origem)) ? (l.origem as OrigemDaFicha) : "tela",
      quando: String(l.created_at),
    }));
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
