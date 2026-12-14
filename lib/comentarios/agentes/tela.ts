/**
 * A TELA DO AGENTE DE COMENTÁRIOS (entrega 4 da spec
 * `docs/arvisx/specs/agente-de-comentarios.md`, seção 9.1): as abas, os textos
 * fixos e as contas que a tela mostra. Puro: roda no servidor, no cliente e nos
 * testes, sem banco.
 *
 * Onde mora cada coisa (DECISÕES DO DONO no topo da spec):
 *  - instruções, modelo e conhecimento → a VERSÃO do agente (`ai_agent_versions`),
 *    que tem rascunho e publicação;
 *  - autonomia, os cinco interruptores, funil e etapa, responder respostas, preço
 *    em público, também em anúncios e teto por hora → a OPERAÇÃO
 *    (`agentes_de_comentarios`), que vale na hora, sem republicar;
 *  - quais conexões ele atende, com filtros e prioridade → as REGRAS
 *    (`agentes_de_comentarios_canais`).
 */
import type { AcaoDoAgenteDeComentarios, AutonomiaDoAgente } from "./vocabulario";

/** As sub-telas do editor, cada uma com endereço próprio (`/app/ai/agents/<id>/comentarios/<aba>`). */
export const ABAS_DO_AGENTE_DE_COMENTARIOS = [
  { id: "instrucoes", rotulo: "Instruções" },
  { id: "conhecimento", rotulo: "Conhecimento" },
  { id: "redes", rotulo: "Redes" },
  { id: "acoes", rotulo: "Ações" },
  { id: "autonomia", rotulo: "Autonomia" },
  { id: "limites", rotulo: "Limites" },
  { id: "testar", rotulo: "Testar" },
] as const;

export type AbaDoAgenteDeComentarios = (typeof ABAS_DO_AGENTE_DE_COMENTARIOS)[number]["id"];

export const ABA_INICIAL: AbaDoAgenteDeComentarios = "instrucoes";

export function ehAbaDoAgenteDeComentarios(valor: string): valor is AbaDoAgenteDeComentarios {
  return ABAS_DO_AGENTE_DE_COMENTARIOS.some((a) => a.id === valor);
}

export function enderecoDaAba(agentId: string, aba: AbaDoAgenteDeComentarios): string {
  return `/app/ai/agents/${agentId}/comentarios/${aba}`;
}

/**
 * O texto com que o agente nasce (seção 9.1: "sugestão inicial preenchida pela
 * plataforma"). As regras de segurança NÃO estão aqui: elas moram no bloco da
 * plataforma (`lib/comentarios/agentes/motor/prompt.ts`), que a empresa não edita.
 */
export const INSTRUCOES_INICIAIS = [
  "Tom de voz: simpático, direto e educado, como a equipe falaria com um cliente.",
  "",
  "Responda em poucas frases. Agradeça elogios. Para dúvidas, responda com o que a empresa já informou e convide a pessoa a chamar no privado quando precisar de detalhes.",
  "Não prometa prazos, descontos ou condições que não estejam no conhecimento da empresa.",
].join("\n");

/** O que cada interruptor faz, na língua do cliente (seção 9.1, aba Ações). */
export const INTERRUPTORES_DA_TELA = [
  {
    campo: "responder_publico",
    acao: "responder_publico",
    rotulo: "Responder em público",
    frase: "O agente sugere uma resposta curta, vista por todos, embaixo do comentário.",
  },
  {
    campo: "chamar_no_privado",
    acao: "chamar_no_privado",
    rotulo: "Chamar no privado",
    frase:
      "O agente sugere uma mensagem privada para quem comentou. Se a IA do canal de mensagens daquela rede estiver pausada, a conversa fica com a equipe.",
  },
  {
    campo: "criar_lead",
    acao: "criar_lead",
    rotulo: "Criar contato e negócio",
    frase: "Quem mostra interesse vira contato e negócio no funil escolhido abaixo.",
  },
  {
    campo: "ocultar_ofensivo",
    acao: "ocultar",
    rotulo: "Ocultar ofensivo ou spam e avisar",
    frase: "Comentário ofensivo ou spam é ocultado e a equipe é avisada.",
  },
  {
    campo: "passar_para_equipe",
    acao: "passar_para_equipe",
    rotulo: "Passar para a equipe",
    frase: "Reclamação, assunto delicado ou dúvida sem resposta vai para a equipe decidir.",
  },
] as const satisfies ReadonlyArray<{
  campo: string;
  acao: AcaoDoAgenteDeComentarios;
  rotulo: string;
  frase: string;
}>;

export type CampoDoInterruptor = (typeof INTERRUPTORES_DA_TELA)[number]["campo"];

export const ROTULO_DA_AUTONOMIA: Record<AutonomiaDoAgente, string> = {
  sugerir: "Só sugerir",
  sozinho: "Responder sozinho",
};

/** A frase da confirmação ao trocar para "Responder sozinho" (seção 9.1, aba Autonomia). */
export const CONFIRMACAO_DO_RESPONDER_SOZINHO =
  "A partir daqui o agente publica respostas sem ninguém aprovar, nas conexões em Ativo.";

export const ROTULO_DA_ACAO: Record<AcaoDoAgenteDeComentarios, string> = {
  responder_publico: "Responder em público",
  chamar_no_privado: "Chamar no privado",
  criar_lead: "Criar contato e negócio",
  ocultar: "Ocultar",
  passar_para_equipe: "Passar para a equipe",
  sem_acao: "Nenhuma ação",
};

/** Uma decisão dos últimos 7 dias, como a conta da aprovação a lê. */
export interface DecisaoParaATaxa {
  estado: string;
  decidida_por: string;
  aprovada_por_user_id: string | null;
}

export interface TaxaDeAprovacao {
  /** Sugestões do agente que alguém já olhou (aprovou, editou ou descartou). */
  revisadas: number;
  semEdicao: number;
  comEdicao: number;
  descartadas: number;
  /** 0..100, arredondado; `null` sem nenhuma revisada (não há o que dizer). */
  percentual: number | null;
}

/**
 * Quantas sugestões do agente foram aprovadas SEM edição (P6: sem trava, só o
 * dado). Conta só o que o agente decidiu e uma pessoa revisou:
 *  - `aprovada`, ou `executada` com quem aprovou → sem edição;
 *  - `editada` → com edição;
 *  - `descartada` → descartada.
 * `aguardando`, `vencida`, `invalidada`, `falhou` e o `executada` sem pessoa (o
 * `sem_acao` que nasce executado) ficam fora: ninguém revisou.
 */
export function taxaDeAprovacao(decisoes: readonly DecisaoParaATaxa[]): TaxaDeAprovacao {
  let semEdicao = 0;
  let comEdicao = 0;
  let descartadas = 0;
  for (const d of decisoes) {
    if (d.decidida_por !== "agente") continue;
    if (d.estado === "aprovada" || (d.estado === "executada" && d.aprovada_por_user_id !== null)) semEdicao += 1;
    else if (d.estado === "editada") comEdicao += 1;
    else if (d.estado === "descartada") descartadas += 1;
  }
  const revisadas = semEdicao + comEdicao + descartadas;
  return {
    revisadas,
    semEdicao,
    comEdicao,
    descartadas,
    percentual: revisadas === 0 ? null : Math.round((semEdicao / revisadas) * 100),
  };
}

/** Uma regra da conexão, com o agente dela, como o cartão de Conexões lê. */
export interface AgenteNaConexao {
  agent_id: string;
  nome: string;
  autonomia: AutonomiaDoAgente;
  padrao: boolean;
  prioridade: number;
  no_ar: boolean;
}

/**
 * O agente que o cartão da conexão mostra (seção 9.3): o da regra padrão, ou o
 * de maior prioridade; e quantos outros também atendem a conexão.
 */
export function agentePrincipalDaConexao(
  agentes: readonly AgenteNaConexao[],
): { principal: AgenteNaConexao; outros: number } | null {
  if (agentes.length === 0) return null;
  const ordenados = [...agentes].sort((a, b) => {
    if (a.padrao !== b.padrao) return a.padrao ? -1 : 1;
    return a.prioridade - b.prioridade;
  });
  return { principal: ordenados[0]!, outros: ordenados.length - 1 };
}

/**
 * Um item por linha, sem vazio e sem repetido — o formato que a tela usa para
 * as listas dos filtros (publicações, anúncios, palavras).
 */
export function linhasDaLista(texto: string): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const bruto of texto.split(/\r?\n|,/)) {
    const item = bruto.trim();
    if (item === "" || vistos.has(item)) continue;
    vistos.add(item);
    saida.push(item);
  }
  return saida;
}

export const ROTULO_DA_CLASSE: Record<string, string> = {
  duvida: "Dúvida",
  interesse: "Interesse",
  elogio: "Elogio",
  reclamacao: "Reclamação",
  delicado: "Assunto delicado",
  ofensivo: "Ofensivo",
  spam: "Spam",
  marcacao: "Só marcou alguém",
  outro: "Outro",
};

/** Por que o roteamento não mandou o comentário a ninguém (`rotearComentario`). */
export const ROTULO_DO_ROTEAMENTO_VAZIO: Record<string, string> = {
  sem_regra_na_conexao: "Esta conexão não tem regra de agente de comentários.",
  nenhuma_regra_atende: "Nenhuma regra desta conexão pega este comentário.",
};

/** O que cada veto dos guardrails quer dizer, para o resultado do Testar. */
export const ROTULO_DO_VETO: Record<string, string> = {
  formato_invalido: "O modelo respondeu fora do formato; o comentário iria para a equipe.",
  jailbreak: "O comentário tenta mudar as regras do agente; iria para a equipe.",
  vazamento_interno: "A resposta repetia as instruções internas; foi barrada.",
  lastro_comercial: "A resposta citava preço ou condição que não está no catálogo nem no conhecimento; foi barrada.",
  preco_em_publico: "A resposta dizia preço em público, e isso está desligado; foi barrada.",
  dado_pessoal_em_publico: "A resposta pública tinha dado pessoal; foi barrada.",
  palavrao: "A resposta tinha palavra imprópria; foi barrada.",
  repeticao: "A resposta repetia outra recente; foi barrada.",
};
