/**
 * A BUSCA DA AJUDA DO VIX: da pergunta, com as palavras do cliente, às lições
 * do curso (`content/ajuda-curso/`).
 *
 * Usada pela capacidade `ajuda_buscar` e pela PISTA que acompanha o prompt do
 * turno quando a mensagem parece uma dúvida de uso. A busca em si é a do curso
 * (`lib/ajuda/treinamento/busca.ts`, com os sinônimos de `sinonimos.ts`); aqui
 * fica só o que é da conversa: tirar palavras de ligação e afrouxar a busca
 * quando a pergunta inteira não casa.
 */
import { buscarComNota, indiceDeBusca, type OpcoesDaBusca } from "@/lib/ajuda/treinamento/busca";
import { treinamento } from "@/lib/ajuda/treinamento/conteudo";
import { termosDaConsulta, type TermoDaBusca } from "@/lib/ajuda/treinamento/sinonimos";

const semAcento = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Palavras de ligação: a busca da ajuda exige TODOS os termos, e elas nunca estão nos títulos. */
const PALAVRAS_DE_LIGACAO = new Set(
  "a o as os um uma uns umas de da do das dos em no na nos nas por pelo pela para pra com sem que e ou eu me meu minha meus minhas seu sua como qual quais onde quando quero preciso posso fazer faco faço ter tenho tem vou ser esta está sao são isso isto mais muito aqui la lá nao não consigo consegue conseguir consegui alguem alguém algum alguma dar fiz faz favor".split(
    " ",
  ).map(semAcento),
);

function combinacoes<T>(itens: readonly T[], tamanho: number): T[][] {
  if (tamanho === 0) return [[]];
  if (itens.length < tamanho) return [];
  const [primeiro, ...resto] = itens as [T, ...T[]];
  return [...combinacoes(resto, tamanho - 1).map((c) => [primeiro, ...c]), ...combinacoes(resto, tamanho)];
}

type Achado = ReturnType<typeof buscarComNota>[number];

/** Junta os achados de várias buscas: quem apareceu em mais delas primeiro; no empate, a maior nota. */
function juntarAchados(listas: readonly Achado[][], limite: number): Achado[] {
  const pontos = new Map<string, { r: Achado; n: number }>();
  for (const lista of listas) {
    for (const r of lista) {
      const atual = pontos.get(r.href);
      if (!atual) pontos.set(r.href, { r, n: 1 });
      else {
        atual.n += 1;
        if (r.nota > atual.r.nota) atual.r = r;
      }
    }
  }
  return [...pontos.values()]
    .sort((a, b) => b.n - a.n || b.r.nota - a.r.nota)
    .slice(0, limite)
    .map((x) => x.r);
}

/**
 * A busca da ajuda exige todos os termos (com os sinônimos de cada um, em
 * `lib/ajuda/treinamento/sinonimos.ts`). Uma pergunta inteira ("como eu
 * conecto o WhatsApp da minha empresa") nunca casa, e o Vix responderia "a
 * ajuda não trouxe nada". Tira as palavras de ligação ("como", "do": como
 * trecho, elas casam com quase tudo e deixam de fora a lição certa) e busca;
 * sem resultado, tira uma palavra por vez; por fim, junta
 * o que cada palavra-chave achou. A tela atual dá bônus em todas as etapas.
 */
export function buscarNaAjuda(
  indice: ReturnType<typeof indiceDeBusca>,
  consulta: string,
  limite: number,
  opcoes: OpcoesDaBusca = {},
): Achado[] {
  const chaves: TermoDaBusca[] = termosDaConsulta(consulta)
    // Frase do mapa ("mensagem pronta") fica sempre; palavra solta, só a que diz alguma coisa.
    .filter((t) => t.texto.includes(" ") || (t.texto.length >= 3 && !PALAVRAS_DE_LIGACAO.has(t.texto)))
    // Radical: "conecto" e "conectar" são a mesma busca. Quem tem sinônimo fica inteiro: o mapa já cobre a variação.
    .map((t) => (t.alternativas.length === 0 && t.texto.length >= 7 ? { ...t, texto: t.texto.slice(0, 6) } : t));
  // Só palavras de ligação ("como faço"): a consulta como veio é tudo o que há.
  if (chaves.length === 0) return buscarComNota(indice, consulta, limite, opcoes);
  const sem = buscarComNota(indice, chaves, limite, opcoes);
  if (sem.length > 0) return sem;
  // Tira uma palavra por vez (a mais genérica costuma ser a que atrapalha), do maior grupo para o menor.
  for (let tamanho = chaves.length - 1; tamanho >= 2; tamanho--) {
    const listas = combinacoes(chaves, tamanho).map((grupo) => buscarComNota(indice, grupo, limite, opcoes));
    if (listas.some((l) => l.length > 0)) return juntarAchados(listas, limite);
  }
  return juntarAchados(
    chaves.map((t) => buscarComNota(indice, [t], 20, opcoes)),
    limite,
  );
}

let indiceEmMemoria: { dados: ReturnType<typeof treinamento>; indice: ReturnType<typeof indiceDeBusca> } | null = null;

/** O índice da busca, montado uma vez por carga do treinamento (são ~2 mil entradas). */
export function indiceDoTreinamento(): ReturnType<typeof indiceDeBusca> {
  const dados = treinamento();
  if (indiceEmMemoria?.dados !== dados) indiceEmMemoria = { dados, indice: indiceDeBusca(dados) };
  return indiceEmMemoria.indice;
}

const PARECE_DUVIDA_DE_USO =
  /(^|[^\p{L}])(como|onde|cad[eê]|n[aã]o consigo|n[aã]o acho|n[aã]o aparece|tem como|d[aá] pra|d[aá] para|pra que serve|para que serve|o que [eé])([^\p{L}]|$)/iu;

/** Quantas lições a pista cita, e o tamanho máximo da pergunta que vale buscar antes do turno. */
const LICOES_NA_PISTA = 3;
const TAMANHO_MAXIMO_DA_PERGUNTA = 240;

/**
 * A PISTA DA AJUDA: quando a mensagem parece "como faço", as lições que a busca
 * acha para ela, só pelo título ("Módulo › Lição"). Vai no prompt do turno
 * para o modelo chamar `ajuda_buscar` com o nome certo, em vez de chutar
 * palavras ou responder de memória (no modo Hermes, as ferramentas chegam como
 * texto e o modelo às vezes pula a busca). Não traz passo a passo: quem traz
 * é a capacidade. Nunca lança; sem dúvida de uso ou sem achado, lista vazia.
 */
export function pistaDaAjuda(pergunta: string, telaAtual: string | null): string[] {
  const texto = pergunta.trim();
  if (texto.length < 6 || texto.length > TAMANHO_MAXIMO_DA_PERGUNTA || !PARECE_DUVIDA_DE_USO.test(texto)) return [];
  try {
    const dados = treinamento();
    const vistas = new Set<string>();
    const titulos: string[] = [];
    for (const r of buscarNaAjuda(indiceDoTreinamento(), texto, 16, { telaAtual })) {
      if (!r.ids || titulos.length >= LICOES_NA_PISTA) continue;
      const chave = `${r.ids.modulo}/${r.ids.licao}`;
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      const modulo = dados.modulos.find((m) => m.id === r.ids?.modulo);
      const licao = modulo?.licoes.find((l) => l.id === r.ids?.licao);
      if (modulo && licao) titulos.push(`${modulo.titulo} › ${licao.titulo}`);
    }
    return titulos;
  } catch {
    return [];
  }
}
