/**
 * OS SINÔNIMOS DA BUSCA DA AJUDA — o vocabulário de quem usa x o do curso.
 *
 * O cliente pergunta com as palavras dele ("consulta", "online", "orçamento",
 * "mensagem pronta") e as lições usam as do produto ("tipo de agendamento",
 * "link de vídeo", "proposta", "resposta rápida"). Sem esta ponte a busca, que
 * exige todos os termos, não acha nada.
 *
 * Como vale: cada grupo é uma lista de termos equivalentes (palavra ou frase).
 * Um termo da consulta que está num grupo casa com QUALQUER termo do grupo (OU);
 * termos diferentes da consulta continuam todos obrigatórios (E). A palavra
 * digitada casa por trecho, como sempre; o sinônimo casa só no começo de uma
 * palavra (e, se tiver menos de 5 letras, só a palavra inteira), para "bot"
 * não achar "botão" nem "tag" achar "etapa".
 *
 * Mexeu aqui? Rode `lib/ajuda/treinamento/sinonimos.test.ts`: a tabela de
 * perguntas reais trava a lição que precisa aparecer e a explosão de
 * resultados. Evite palavra genérica demais ("ia", "sistema"): ela casa com
 * quase toda lição. Uma palavra pode estar em mais de um grupo; vale a união.
 */

export const GRUPOS_DE_SINONIMOS: readonly (readonly string[])[] = [
  // Agenda: o que o cliente chama de consulta, sessão ou horário.
  ["consulta", "consultas", "atendimento", "sessão", "sessões", "agendamento", "compromisso", "horário marcado", "procedimento", "aula"],
  ["agendar", "marcar horário", "marcar consulta", "marcar atendimento", "marcar sessão", "novo agendamento"],
  ["online", "on-line", "virtual", "remoto", "remota", "a distância", "videochamada", "vídeo chamada", "chamada de vídeo", "vídeo", "link de vídeo", "google meet", "meet", "teams", "zoom", "teleconsulta", "telemedicina"],
  ["presencial", "presencialmente", "pessoalmente", "endereço", "local"],
  ["agenda", "calendário"],
  ["horário de funcionamento", "horário de atendimento", "expediente", "jornada"],
  // Vendas.
  ["orçamento", "orçamentos", "cotação", "cotações", "proposta", "propostas"],
  ["lead", "leads", "cliente", "clientes", "paciente", "pacientes", "contato", "contatos", "aluno", "alunos"],
  ["negócio", "negócios", "negociação", "card", "cards", "oportunidade", "oportunidades", "lead", "leads"],
  ["etapa", "etapas", "coluna", "colunas", "fase", "fases", "estágio"],
  ["funil", "funis", "kanban", "pipeline", "quadro"],
  ["preço", "preços", "valor", "valores"],
  ["produto", "produtos", "catálogo", "tabela de preços", "lista de preços"],
  // IA e atendimento.
  ["agente", "agentes", "robô", "robôs", "bot", "chatbot", "atendente virtual", "assistente virtual"],
  ["whatsapp", "zap", "zapzap", "whats", "wpp", "whatsap"],
  ["instagram", "insta"],
  ["facebook", "face"],
  ["e-mail", "email"],
  ["mensagem pronta", "mensagens prontas", "resposta pronta", "respostas prontas", "resposta rápida", "respostas rápidas", "texto pronto", "textos prontos", "modelo de mensagem", "atalho de mensagem"],
  ["disparo", "disparos", "disparar", "envio em massa", "mensagem em massa", "disparo em massa", "lista de transmissão", "transmissão", "campanha", "campanhas", "mala direta"],
  ["etiqueta", "etiquetas", "tag", "marcador", "marcadores"],
  ["follow-up", "followup", "follow up", "retorno automático", "reengajar"],
  ["base de conhecimento", "conhecimento", "perguntas frequentes", "faq"],
  ["transferir", "encaminhar", "repassar", "passar para"],
  ["conectar", "conexão", "vincular", "parear"],
  ["caiu", "desconectou", "desconectado", "desconectar", "fora do ar", "offline"],
  ["chave", "token", "credencial", "api key"],
  ["notificação", "notificações", "notificar", "aviso", "avisos", "alerta", "alertas"],
  // Equipe e conta.
  ["usuário", "usuários", "funcionário", "funcionários", "colaborador", "colaboradores", "membro", "membros", "equipe"],
  ["relatório", "relatórios", "métricas", "desempenho", "indicadores", "dashboard", "estatísticas"],
  ["tarefa", "tarefas", "pendência", "pendências", "afazeres"],
  ["anúncio", "anúncios", "ads", "tráfego pago", "propaganda"],
  ["importar", "importação", "subir planilha", "carregar planilha"],
  ["exportar", "exportação", "baixar lista", "download"],
  // Verbos: o cliente conjuga ("mudo", "crio"); a lição usa o infinitivo.
  ["mudar", "mudo", "muda", "trocar", "troco", "troca", "alterar", "altero", "altera", "editar", "edito", "edita", "modificar"],
  ["criar", "crio", "cadastrar", "cadastro", "adicionar", "incluir", "registrar"],
  ["apagar", "apago", "excluir", "excluo", "deletar", "remover"],
  ["desativar", "desligar", "inativar"],
  ["duplicado", "duplicada", "duplicados", "repetido", "repetida", "repetidos", "mesmo nome", "nome igual", "nome repetido"],
];

/** Minúsculas e sem acento: o mesmo `normalizar` da busca (repetido aqui para não criar ciclo de import). */
const normalizar = (texto: string): string => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Um termo da consulta: o que a pessoa digitou e o que mais vale no lugar dele. */
export interface TermoDaBusca {
  /** Como veio (normalizado). Pode ser frase ("link de video"). */
  texto: string;
  /** Os outros termos do(s) grupo(s), normalizados; vazio quando a palavra não tem sinônimo. */
  alternativas: readonly string[];
}

let mapa: Map<string, string[]> | null = null;
let maiorFrase = 1;

/** Termo normalizado → todos os termos dos grupos em que ele aparece. Montado na primeira busca. */
function mapaDeSinonimos(): Map<string, string[]> {
  if (mapa) return mapa;
  const m = new Map<string, Set<string>>();
  for (const grupo of GRUPOS_DE_SINONIMOS) {
    const termos = grupo.map((t) => normalizar(t).trim());
    for (const t of termos) {
      maiorFrase = Math.max(maiorFrase, t.split(" ").length);
      const atual = m.get(t) ?? new Set<string>();
      for (const outro of termos) if (outro !== t) atual.add(outro);
      m.set(t, atual);
    }
  }
  mapa = new Map([...m].map(([k, v]) => [k, [...v]]));
  return mapa;
}

/** Os sinônimos de um termo já normalizado (vazio quando não há). */
export function sinonimosDe(termo: string): readonly string[] {
  return mapaDeSinonimos().get(termo) ?? [];
}

/** Tira pontuação das pontas da palavra ("online?" vira "online"), sem mexer no meio ("follow-up"). */
const limparPontas = (palavra: string) => palavra.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/**
 * Quebra a consulta em termos e liga cada um aos sinônimos. Frases do mapa
 * ("link de video", "mensagem pronta") viram UM termo, a mais longa primeiro.
 * Palavras com menos de 2 letras saem, como sempre saíram.
 */
export function termosDaConsulta(consulta: string): TermoDaBusca[] {
  const m = mapaDeSinonimos();
  const palavras = normalizar(consulta)
    .split(/\s+/)
    .map(limparPontas)
    .filter((p) => p.length > 0);
  const termos: TermoDaBusca[] = [];
  for (let i = 0; i < palavras.length; ) {
    let achou = false;
    for (let n = Math.min(maiorFrase, palavras.length - i); n >= 2; n--) {
      const frase = palavras.slice(i, i + n).join(" ");
      const alternativas = m.get(frase);
      if (alternativas) {
        termos.push({ texto: frase, alternativas });
        i += n;
        achou = true;
        break;
      }
    }
    if (achou) continue;
    const palavra = palavras[i]!;
    i += 1;
    if (palavra.length < 2) continue;
    termos.push({ texto: palavra, alternativas: m.get(palavra) ?? [] });
  }
  return termos;
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * O casamento de um sinônimo dentro de um texto normalizado: no começo de
 * palavra; com menos de 5 letras, só a palavra inteira (aceita plural).
 */
export function regexDoSinonimo(alternativa: string): RegExp {
  const corpo = escapar(alternativa);
  return alternativa.length < 5
    ? new RegExp(`(?:^|[^\\p{L}\\p{N}])${corpo}(?:s|es)?(?=$|[^\\p{L}\\p{N}])`, "u")
    : new RegExp(`(?:^|[^\\p{L}\\p{N}])${corpo}`, "u");
}
