/**
 * OS PLANOS NA PÁGINA INICIAL PÚBLICA (ArvisX, tarefa 2 dos planos).
 *
 * A landing mostra os planos que o dono oferece às empresas (`cobranca_planos`
 * vivos e `oferecido_ao_cliente`), com o preço e os textos do CADASTRO do
 * plano (migration 9803) — o código não tem preço nem texto de plano. Com o
 * IVA pela Stripe Tax ligado (`cobraIva`), o preço diz "+ IVA".
 *
 * Só leitura de colunas públicas por natureza (é o que a vitrine anuncia), pelo
 * cliente de serviço porque `cobranca_planos` não tem policy para anon. Nunca
 * lança: falha de leitura, cobrança desligada ou nenhum plano = lista vazia, e
 * a landing mostra a seção sem cards (o teste grátis continua).
 */
import { telasDoPlanoNoSeletor } from "@/lib/cobranca/comparativo";
import { cobraIva } from "@/lib/cobranca/configuracao";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { logger } from "@/lib/logger";
import { formatCents } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PlanoDaVitrine {
  id: string;
  nome: string;
  preco_cents: number;
  moeda: string;
  intervalo: string;
  max_canais: number | null;
  max_assentos: number | null;
  /** Conversas com IA por mês (a franquia do plano); null = o cadastro não diz. */
  franquia_conversas_ia: number | null;
  descricao_curta: string | null;
  para_quem: string | null;
  destaques: string[];
  como_funciona: string | null;
  inclui_agentes_arvisx: boolean;
  /** Quantas telas o plano libera (para o "Mais completo"). */
  telas: string[];
}

export interface VitrineDePlanos {
  planos: PlanoDaVitrine[];
  iva: boolean;
}

export async function planosDaVitrine(): Promise<VitrineDePlanos> {
  try {
    const admin = createAdminClient();
    if (!(await moduloLigado(admin, "cobranca"))) return { planos: [], iva: false };
    const [lidos, iva] = await Promise.all([
      admin
        .from("cobranca_planos")
        .select(
          "id, nome, preco_cents, moeda, intervalo, max_canais, max_assentos, franquia_conversas_ia, descricao_curta, para_quem, destaques, como_funciona, inclui_agentes_arvisx, interface_settings",
        )
        .is("arquivado_em", null)
        .eq("oferecido_ao_cliente", true)
        .order("preco_cents"),
      cobraIva(),
    ]);
    if (lidos.error) throw new Error(lidos.error.code ?? "sem_codigo");
    const planos = ((lidos.data ?? []) as Array<Omit<PlanoDaVitrine, "telas" | "destaques"> & { destaques: string[] | null; interface_settings: unknown }>).map(
      ({ interface_settings, destaques, ...p }) => ({
        ...p,
        destaques: destaques ?? [],
        inclui_agentes_arvisx: p.inclui_agentes_arvisx === true,
        telas: telasDoPlanoNoSeletor(interface_settings),
      }),
    );
    return { planos, iva };
  } catch (e) {
    logger.warn("landing.planos_ilegiveis", { erro: e instanceof Error ? e.message : String(e) });
    return { planos: [], iva: false };
  }
}

/**
 * Um cartão da vitrine: o plano mensal e, quando existe, o anual que é o mesmo
 * plano cobrado por ano (chave Mensal | Anual da landing v2).
 */
export interface CartaoDaVitrine {
  mensal: PlanoDaVitrine;
  anual: PlanoDaVitrine | null;
  /** O anual custa exatamente 10× o mensal: a página pode dizer "2 meses grátis". */
  dezVezes: boolean;
}

export interface GradeDaVitrine {
  cartoes: CartaoDaVitrine[];
  /** Algum cartão tem par anual: só então a chave Mensal | Anual aparece. */
  temAnual: boolean;
  /** Todo par anual custa 10× o mensal ("pague 10 meses, use 12"). */
  todosDezVezes: boolean;
  /** O maior limite oferecido (para "Mais de N canais ou M pessoas?"); null = sem limite cadastrado. */
  maiorCanais: number | null;
  maiorPessoas: number | null;
}

const mesmosLimites = (a: PlanoDaVitrine, b: PlanoDaVitrine) =>
  a.moeda === b.moeda &&
  a.max_canais === b.max_canais &&
  a.max_assentos === b.max_assentos &&
  a.franquia_conversas_ia === b.franquia_conversas_ia;

const normalizado = (nome: string) => nome.trim().toLocaleLowerCase("pt-BR");

/** O nome do anual é o do mensal, sozinho ou seguido de mais palavras ("X", "X anual", "X (anual)"). */
const mesmoNome = (mensal: PlanoDaVitrine, anual: PlanoDaVitrine) => {
  const m = normalizado(mensal.nome);
  const a = normalizado(anual.nome);
  return a === m || a.startsWith(`${m} `);
};

/**
 * Monta os cartões da vitrine a partir dos planos oferecidos.
 *
 * O cartão é o plano MENSAL (tudo que não é `intervalo = 'ano'`). Um plano anual
 * vira o lado "Anual" do cartão do mensal que é o mesmo plano, sem coluna nova:
 *  1. mesma moeda e mesmos limites (canais, pessoas e conversas com IA por mês)
 *     — o que a landing mostra no cartão tem de ser igual nos dois lados;
 *  2. se mais de um mensal tem esses limites, desempata pelo nome (o do anual
 *     é o do mensal, sozinho ou com mais palavras);
 *  3. sem par pelos limites, vale o nome, com a mesma moeda.
 * Anual sem par único fica fora da vitrine (é melhor não mostrar do que mostrar
 * o preço anual no cartão errado). Cada mensal recebe no máximo um anual.
 */
export function gradeDaVitrine(planos: readonly PlanoDaVitrine[]): GradeDaVitrine {
  const mensais = planos.filter((p) => p.intervalo !== "ano");
  const anuais = planos.filter((p) => p.intervalo === "ano");
  const par = new Map<string, PlanoDaVitrine>();
  for (const anual of anuais) {
    const livres = mensais.filter((m) => !par.has(m.id));
    let candidatos = livres.filter((m) => mesmosLimites(m, anual));
    if (candidatos.length > 1) candidatos = candidatos.filter((m) => mesmoNome(m, anual));
    if (candidatos.length === 0) candidatos = livres.filter((m) => m.moeda === anual.moeda && mesmoNome(m, anual));
    if (candidatos.length === 1) par.set(candidatos[0]!.id, anual);
  }
  const cartoes = mensais.map((mensal) => {
    const anual = par.get(mensal.id) ?? null;
    return { mensal, anual, dezVezes: anual !== null && anual.preco_cents === mensal.preco_cents * 10 };
  });
  const comAnual = cartoes.filter((c) => c.anual);
  const maior = (valores: Array<number | null>) => {
    const numeros = valores.filter((v): v is number => typeof v === "number");
    return numeros.length ? Math.max(...numeros) : null;
  };
  const ofertados = mensais.filter((m) => !m.inclui_agentes_arvisx);
  return {
    cartoes,
    temAnual: comAnual.length > 0,
    todosDezVezes: comAnual.length > 0 && comAnual.every((c) => c.dezVezes),
    maiorCanais: maior(ofertados.map((m) => m.max_canais)),
    maiorPessoas: maior(ofertados.map((m) => m.max_assentos)),
  };
}

/**
 * O preço como a vitrine escreve: `formatCents` (a convenção da moeda) com duas
 * correções de vitrine — valor inteiro sem ",00" ("1.479 €") e milhar sempre
 * agrupado com o separador oposto ao decimal. O `pt-PT` do euro não agrupa
 * números de quatro dígitos ("1479,00 €"), e a página é lida em pt-BR e
 * espanhol, onde "1.479" é a leitura natural.
 */
export function precoDaVitrine(cents: number, moeda: string): string {
  const texto = formatCents(cents, moeda);
  return texto.replace(/\d[\d.,\s]*\d|\d/, (numero) => {
    // O separador decimal é o último "." ou "," seguido de 1 ou 2 dígitos no fim.
    const decimal = /([.,])(\d{1,2})$/.exec(numero);
    const sep = decimal ? decimal[1]! : null;
    const inteiro = (decimal ? numero.slice(0, decimal.index) : numero).replace(/\D/g, "");
    const fracao = decimal ? decimal[2]! : "";
    const agrupado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, sep === "." ? "," : ".");
    return /[1-9]/.test(fracao) ? `${agrupado}${sep}${fracao}` : agrupado;
  });
}
