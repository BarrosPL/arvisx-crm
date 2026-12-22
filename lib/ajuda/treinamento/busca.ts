/**
 * A busca do treinamento: título e texto de lição e de passo, e as histórias.
 *
 * Roda no servidor (o índice inteiro tem ~400 mil caracteres, que não vale
 * mandar ao navegador); cada resultado leva a `tela` do módulo para o cliente
 * recortar pelo que a pessoa vê no menu. História não tem tela: aparece para
 * todos, e os links dela para lições são recortados na própria página.
 */
import type { Treinamento } from "./conteudo";
import { regexDoSinonimo, termosDaConsulta, type TermoDaBusca } from "./sinonimos";

export const RAIZ_DO_TREINAMENTO = "/app/ajuda/treinamento";

export const hrefDoModulo = (modulo: string) => `${RAIZ_DO_TREINAMENTO}/${modulo}`;
export const ancoraDaLicao = (licao: string) => `licao-${licao}`;
export const ancoraDoPasso = (licao: string, passo: string) => `passo-${licao}-${passo}`;
export const hrefDaLicao = (modulo: string, licao: string) =>
  `${hrefDoModulo(modulo)}#${ancoraDaLicao(licao)}`;
export const hrefDoPasso = (modulo: string, licao: string, passo: string) =>
  `${hrefDoModulo(modulo)}#${ancoraDoPasso(licao, passo)}`;
export const hrefDoNicho = (nicho: string) => `${RAIZ_DO_TREINAMENTO}/historias/${nicho}`;
export const hrefDaJornada = (nicho: string, jornada: string) =>
  `${hrefDoNicho(nicho)}#historia-${jornada}`;

export interface EntradaDeBusca {
  tipo: "licao" | "passo" | "historia";
  titulo: string;
  /** Onde fica: "Módulo › Lição" ou "Histórias › Nicho". */
  caminho: string;
  href: string;
  /** Tela do módulo; ausente em história (vale para todos). */
  tela?: string;
  /** De qual módulo e lição vem (ausente em história): o Vix lê a lição inteira por aqui. */
  ids?: { modulo: string; licao: string };
  /** Texto e peso: título pesa mais que corpo. */
  campos: [string, number][];
}

export interface ResultadoDaBusca {
  tipo: EntradaDeBusca["tipo"];
  titulo: string;
  caminho: string;
  href: string;
  tela?: string;
  ids?: { modulo: string; licao: string };
  trecho: string;
}

/** Minúsculas e sem acento: "notificação" acha "notificacao" e vice-versa. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function indiceDeBusca(dados: Treinamento): EntradaDeBusca[] {
  const entradas: EntradaDeBusca[] = [];
  for (const m of dados.modulos) {
    for (const l of m.licoes) {
      entradas.push({
        tipo: "licao",
        titulo: l.titulo,
        caminho: m.titulo,
        href: hrefDaLicao(m.id, l.id),
        tela: m.tela,
        ids: { modulo: m.id, licao: l.id },
        campos: [
          [l.titulo, 5],
          // O trecho sai do primeiro campo depois do título: o objetivo lê melhor que as palavras-chave.
          [l.objetivo, 1],
          [l.busca.join(" "), 3],
          [m.titulo, 2],
        ],
      });
      l.passos.forEach((p, i) => {
        entradas.push({
          tipo: "passo",
          titulo: p.titulo,
          caminho: `${m.titulo} › ${l.titulo} › Passo ${i + 1}`,
          href: hrefDoPasso(m.id, l.id, p.id),
          tela: m.tela,
          ids: { modulo: m.id, licao: l.id },
          campos: [
            [p.titulo, 4],
            [p.texto, 1],
            [p.dica ?? "", 1],
            [(p.foto?.destaques ?? []).map((d) => d.rotulo).join(" "), 1],
          ],
        });
      });
    }
  }
  for (const n of dados.nichos) {
    for (const j of n.jornadas) {
      entradas.push({
        tipo: "historia",
        titulo: j.titulo,
        caminho: `Histórias › ${n.titulo}`,
        href: hrefDaJornada(n.id, j.id),
        campos: [
          [j.titulo, 5],
          [n.titulo, 3],
          [`${j.empresa} ${j.contexto} ${j.resultado}`, 1],
          [j.cenas.map((c) => `${c.titulo} ${c.cliente} ${c.operacao} ${c.valor}`).join(" "), 1],
        ],
      });
    }
  }
  return entradas;
}

function trecho(entrada: EntradaDeBusca, termos: string[]): string {
  const corpo = entrada.campos.slice(1).map(([t]) => t).filter(Boolean);
  for (const texto of corpo) {
    const n = normalizar(texto);
    const pos = Math.min(...termos.map((t) => n.indexOf(t)).filter((i) => i >= 0));
    if (Number.isFinite(pos)) {
      const ini = Math.max(0, pos - 60);
      const fim = Math.min(texto.length, pos + 120);
      return `${ini > 0 ? "…" : ""}${texto.slice(ini, fim).trim()}${fim < texto.length ? "…" : ""}`;
    }
  }
  const primeiro = corpo[0] ?? "";
  return primeiro.length > 180 ? `${primeiro.slice(0, 180).trim()}…` : primeiro;
}

/**
 * A tela do curso que corresponde à rota em que a pessoa está: a de endereço
 * mais longo que é a rota ou um prefixo dela ("/app/ai/agents/<id>" cai em
 * "/app/ai/agents"). Query e âncora da rota não contam. Sem nenhuma, null.
 */
export function telaDaRota(rota: string | null | undefined, telas: Iterable<string>): string | null {
  if (!rota) return null;
  const limpa = rota.split(/[?#]/)[0]!.replace(/\/+$/, "");
  let melhor: string | null = null;
  for (const tela of telas) {
    if ((limpa === tela || limpa.startsWith(`${tela}/`)) && (!melhor || tela.length > melhor.length)) melhor = tela;
  }
  return melhor;
}

/**
 * Bônus de ordenação de quem é da tela atual: vale um pouco mais que um termo casado
 * no título (5), e menos que o título igual à busca (+8 e +20). Só reordena: quem não
 * casou com os termos continua fora.
 */
export const BONUS_DA_TELA_ATUAL = 6;

export interface OpcoesDaBusca {
  /** A rota em que a pessoa está (o Vix manda; a caixa de busca do curso não). */
  telaAtual?: string | null;
}

/** Sinônimo casa com um pouco menos de peso que a palavra digitada: o que a pessoa escreveu vem primeiro. */
const PESO_DO_SINONIMO = 0.8;

interface TermoCompilado {
  texto: string;
  alternativas: RegExp[];
}

const compilar = (t: TermoDaBusca): TermoCompilado => ({
  texto: t.texto,
  alternativas: t.alternativas.map(regexDoSinonimo),
});

export interface ResultadoComNota extends ResultadoDaBusca {
  nota: number;
}

/**
 * Como `buscar`, com a nota de cada resultado. Aceita a consulta em texto ou
 * já quebrada em termos (o Vix tira palavras de ligação antes).
 */
export function buscarComNota(
  indice: readonly EntradaDeBusca[],
  consulta: string | readonly TermoDaBusca[],
  limite = 60,
  opcoes: OpcoesDaBusca = {},
): ResultadoComNota[] {
  const termosDaBusca = typeof consulta === "string" ? termosDaConsulta(consulta) : consulta;
  const termos = termosDaBusca.map(compilar);
  if (!termos.length) return [];
  const frase = typeof consulta === "string" ? normalizar(consulta).trim() : termos.map((t) => t.texto).join(" ");
  const telaBonus = opcoes.telaAtual
    ? telaDaRota(opcoes.telaAtual, new Set(indice.map((e) => e.tela).filter((t): t is string => !!t)))
    : null;
  const pontuados: { entrada: EntradaDeBusca; nota: number }[] = [];
  for (const entrada of indice) {
    const campos = entrada.campos.map(([t, peso]) => [normalizar(t), peso] as const);
    let nota = 0;
    let todos = true;
    for (const termo of termos) {
      let melhor = 0;
      for (const [t, peso] of campos) {
        if (t.includes(termo.texto)) melhor = Math.max(melhor, peso);
        else if (peso * PESO_DO_SINONIMO > melhor && termo.alternativas.some((re) => re.test(t))) {
          melhor = peso * PESO_DO_SINONIMO;
        }
      }
      if (melhor === 0) {
        todos = false;
        break;
      }
      nota += melhor;
    }
    if (!todos) continue;
    const titulo = normalizar(entrada.titulo);
    if (titulo === frase) nota += 20;
    else if (titulo.includes(frase)) nota += 8;
    if (telaBonus && entrada.tela === telaBonus) nota += BONUS_DA_TELA_ATUAL;
    pontuados.push({ entrada, nota });
  }
  const textos = termos.map((t) => t.texto);
  return pontuados
    .sort((a, b) => b.nota - a.nota)
    .slice(0, limite)
    .map(({ entrada, nota }) => ({
      tipo: entrada.tipo,
      titulo: entrada.titulo,
      caminho: entrada.caminho,
      href: entrada.href,
      ...(entrada.tela ? { tela: entrada.tela } : {}),
      ...(entrada.ids ? { ids: entrada.ids } : {}),
      trecho: trecho(entrada, textos),
      nota,
    }));
}

/**
 * Todos os termos precisam aparecer (em qualquer campo). Um termo com
 * sinônimos (`sinonimos.ts`) casa com qualquer um deles. A nota soma o peso
 * do campo por termo encontrado; o título inteiro igual à busca vai ao topo;
 * com `telaAtual`, as lições da tela em que a pessoa está ganham um bônus.
 */
export function buscar(
  indice: readonly EntradaDeBusca[],
  consulta: string | readonly TermoDaBusca[],
  limite = 60,
  opcoes: OpcoesDaBusca = {},
): ResultadoDaBusca[] {
  return buscarComNota(indice, consulta, limite, opcoes).map(({ nota: _nota, ...r }) => r);
}
