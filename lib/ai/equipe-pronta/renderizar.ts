/**
 * O RENDERIZADOR — papel + perfil + o que existe na organização → os campos da
 * versão do agente.
 *
 * PURO: sem banco, sem relógio, sem ambiente. A mesma entrada dá a mesma saída,
 * byte a byte — é o que deixa o hash servir de prova (`hashDosCampos`) e o que
 * deixa provar por teste que duas empresas de ramos diferentes recebem o MESMO
 * papel e só o bloco "## Esta empresa" muda.
 *
 * O texto final tem três partes, nesta ordem:
 *
 *   1. o PAPEL                 — igual para todas as empresas;
 *   2. as REGRAS COMUNS        — iguais para os quatro papéis;
 *   3. "## Esta empresa"       — GERADO aqui a partir do perfil e do contexto
 *                                (com a ficha do negócio, a seção "O que o dono
 *                                definiu" entra perto do fim do bloco).
 *
 * ⚠️ O BLOCO "ESTA EMPRESA" É DADO GERADO, NÃO TEXTO ESCRITO À MÃO. O tipo de
 * agenda entra com o id e o slug REAIS, resolvidos pelo instalador; a etapa do
 * funil entra com o id real. Ninguém digita identificador neste arquivo.
 *
 * ⚠️ PREÇO E HORÁRIO DE CATÁLOGO/AGENDA NÃO ENTRAM AQUI: o bloco diz ONDE
 * consultar. O que o dono escreveu em pagamento e perguntas frequentes vai para a
 * base de conhecimento (instalador) e, limitado, também para o texto do agente,
 * marcado como "o que o dono escreveu" — catálogo e agenda prevalecem.
 */
import { createHash } from "node:crypto";

import { CAMPOS_DA_FICHA } from "@/lib/assistente/ficha-campos";
import type { PerfilDoNegocio } from "@/lib/schemas/equipe-pronta";
import { DEFINICOES_DAS_ETAPAS, ETAPAS_DA_EQUIPE } from "./etapas";
import { pacoteDoTipo, secaoDoRamo, semCamposPorPreencher, type PacoteDeNicho } from "./nichos";
import { REGRAS_COMUNS } from "./papeis/comum";
import type { CamposDoAgente, ContextoDaInstalacao, PapelDaEquipe } from "./tipos";

/** O título do bloco gerado. Os testes de universalidade cortam o texto NELE. */
export const TITULO_DE_ESTA_EMPRESA = "## Esta empresa";

const TOM: Record<PerfilDoNegocio["atendente"]["tom"], string> = {
  caloroso: "caloroso e próximo",
  profissional: "profissional e cordial",
  direto: "direto e objetivo",
};

const IDIOMA: Record<PerfilDoNegocio["negocio"]["idioma"], string> = {
  "pt-BR": "português do Brasil",
  es: "espanhol",
  en: "inglês",
};

const PRIMEIRO_PASSO: Record<PerfilDoNegocio["primeiro_passo"]["tipo"], string> = {
  agendar: "marcar um compromisso na agenda",
  proposta: "preparar uma proposta",
  humano: "passar a conversa para uma pessoa da equipe",
};

function lista(itens: readonly string[]): string {
  return itens.map((item) => `- ${item}`).join("\n");
}

function secaoDaAgenda(contexto: ContextoDaInstalacao): string {
  if (contexto.agenda === null) {
    return "Agenda: esta empresa não marca compromisso pela conversa. Se a pessoa pedir para marcar, chame uma pessoa da equipe.";
  }
  // O id e o slug vão JUNTOS e literais: é a cópia deles que impede o modelo de
  // derivar um identificador a partir do nome do tipo.
  return [
    `Agenda: o tipo de atendimento desta empresa é "${contexto.agenda.nome}".`,
    `Nas ferramentas da agenda, use \`event_type_id\`: \`${contexto.agenda.id}\` (ou \`event_type_slug\`: \`${contexto.agenda.slug}\`). Copie exatamente; não use outro tipo.`,
  ].join("\n");
}

function secaoDoFunil(contexto: ContextoDaInstalacao): string {
  if (contexto.funil === null) {
    return "Funil: nenhum funil foi escolhido para a equipe. Não mova negócio de etapa.";
  }
  const { etapas } = contexto.funil;
  const linhas = [
    `Funil: "${contexto.funil.nome}" (\`pipeline_id\`: \`${contexto.funil.id}\`). Trabalhe só neste funil.`,
  ];
  // Todas as etapas da equipe, com o id real e quem move para cada uma: é a
  // mesma tabela que a ferramenta confere (`etapas.ts`).
  const mapeadas = ETAPAS_DA_EQUIPE.filter((chave) => etapas[chave] !== undefined);
  if (mapeadas.length > 0) linhas.push("Etapas da equipe, e quem move o negócio para cada uma:");
  for (const chave of mapeadas) {
    const etapa = etapas[chave]!;
    const def = DEFINICOES_DAS_ETAPAS[chave];
    linhas.push(
      `- ${def.nome}: etapa "${etapa.nome}" (\`to_stage_id\`: \`${etapa.id}\`). Quem move: ${def.quemMove}.`,
    );
  }
  if (etapas.perdido) {
    linhas.push(
      "Ao marcar o negócio como perdido, informe o motivo de perda (`lost_reason`) que a pessoa deu.",
    );
  }
  return linhas.join("\n");
}

function secaoDoPreco(perfil: PerfilDoNegocio): string {
  return perfil.oferta.informa_preco_por_mensagem
    ? "Preço: pode ser informado por mensagem — sempre o valor que o catálogo devolver, nunca outro."
    : "Preço: NÃO é informado por mensagem. Diga que o valor vem na proposta ou com a equipe.";
}

function secaoDoDesconto(perfil: PerfilDoNegocio): string {
  const { desconto } = perfil.regras;
  return desconto.modo === "nunca"
    ? "Desconto: esta empresa não dá desconto pela conversa. Se a pessoa pedir, chame uma pessoa da equipe."
    : `Desconto: pode existir, de até ${desconto.ate_percentual}%, e SEMPRE com aprovação de uma pessoa da equipe. Nunca prometa; diga que a equipe confirma.`;
}

function secaoDaProposta(perfil: PerfilDoNegocio): string {
  if (!perfil.proposta.usa) {
    return "Proposta: esta empresa não usa proposta pela conversa. Se a pessoa pedir, chame uma pessoa da equipe.";
  }
  const envio =
    perfil.proposta.envio_de_proposta === "direto"
      ? "Envio: você envia a proposta sozinho quando todos os itens são do catálogo, com o preço do catálogo e sem desconto. Com desconto ou condição diferente, a equipe aprova antes."
      : "Envio: a equipe aprova o rascunho, e depois da aprovação você envia.";
  return `Proposta: esta empresa usa proposta, com validade de ${perfil.proposta.validade_dias} dias. ${envio}`;
}

function secaoDaRecuperacao(perfil: PerfilDoNegocio, contexto: ContextoDaInstalacao): string {
  const r = perfil.recuperacao;
  return [
    ...(contexto.reguaDeFollowupId !== null
      ? [
          `Sequência de retomada desta empresa: \`flow_id\`: \`${contexto.reguaDeFollowupId}\`. Copie exatamente ao inscrever alguém nela.`,
        ]
      : []),
    `Retomada: uma conversa é considerada parada depois de ${r.dias_para_esfriar} dia(s) sem resposta.`,
    `No máximo ${r.toques_maximos} tentativa(s) de retomada, com ${r.intervalo_dias} dia(s) entre elas.`,
    `Contato parado há mais de ${r.limite_lead_frio_dias} dias: só com aprovação de uma pessoa da equipe.`,
  ].join(" ");
}

/**
 * O bloco "## Esta empresa". Exportado porque a tela de revisão o mostra, e
 * porque os testes de universalidade provam que é a ÚNICA parte que muda.
 *
 * `pacote` é o pacote de nicho do tipo de negócio (`nichos/`), e por padrão sai
 * da resposta do questionário. Sem pacote — `generico`, ou perfil anterior ao
 * campo — o bloco é o de sempre, byte a byte: nenhuma instalação existente
 * passa a aparecer como desatualizada por causa desta camada. Com pacote, as
 * regras do ramo entram no FIM do bloco, numa seção própria.
 */
export function blocoEstaEmpresa(
  perfil: PerfilDoNegocio,
  contexto: ContextoDaInstalacao,
  pacote: PacoteDeNicho | null = pacoteDoTipo(perfil.negocio.tipo_de_negocio),
): string {
  const ficha = secaoDoQueODonoDefiniu(contexto.fichaDoDono, perfil);
  const partes = [
    TITULO_DE_ESTA_EMPRESA,
    [
      `Empresa: ${perfil.negocio.nome}.`,
      `O que faz: ${perfil.negocio.o_que_faz}`,
      ...(perfil.negocio.cidade ? [`Onde: ${perfil.negocio.cidade}.`] : []),
    ].join("\n"),
    [
      `Você se apresenta como ${perfil.atendente.nome}, em tom ${TOM[perfil.atendente.tom]}.`,
      `Chame quem escreve de "${perfil.atendente.como_chamar}" quando precisar se referir a essa pessoa.`,
      `Converse em ${IDIOMA[perfil.negocio.idioma]}.`,
    ].join("\n"),
    `Primeiro passo desta empresa: ${PRIMEIRO_PASSO[perfil.primeiro_passo.tipo]}.`,
    secaoDaAgenda(contexto),
    secaoDoFunil(contexto),
    perfil.qualificacao.perguntas.length > 0
      ? `Perguntas de qualificação:\n${lista(perfil.qualificacao.perguntas)}`
      : "Perguntas de qualificação: nenhuma definida. Entenda o que a pessoa quer e siga para o primeiro passo.",
    secaoDoPreco(perfil),
    secaoDaProposta(perfil),
    secaoDoDesconto(perfil),
    perfil.humano.situacoes.length > 0
      ? `Chame uma pessoa da equipe quando:\n${lista(perfil.humano.situacoes)}`
      : "Chame uma pessoa da equipe sempre que a pessoa pedir.",
    secaoDaRecuperacao(perfil, contexto),
    perfil.ligacoes.pode_ligar
      ? "Ligações: a equipe pode ligar para a pessoa, se ela aceitar."
      : "Ligações: não ofereça ligação. O atendimento é por mensagem.",
    secaoDaBaseNoTexto(perfil, ficha !== null),
    ...(ficha !== null ? [ficha] : []),
    ...(pacote ? [secaoDoRamo(pacote)] : []),
  ];
  return partes.join("\n\n");
}

/** O título da seção da ficha. Os testes de universalidade procuram por ele. */
export const TITULO_DO_QUE_O_DONO_DEFINIU = "### O que o dono definiu";

/**
 * Teto da ficha no texto do agente (PR-B do "Vix implantador"). A ficha vai no
 * prefixo fixo (system prompt), que entra no cache do provedor: 4.000
 * caracteres (≈ 1.000 tokens) bastam para o que o dono conta numa entrevista,
 * e, com a base encolhida para `TETO_DA_BASE_COM_FICHA`, cabem no teto da
 * versão (20.000 caracteres, `versionCreateSchema`) no pior caso, em todo papel.
 */
export const TETO_DA_FICHA_NO_TEXTO = 4000;

/** As linhas não vazias de um texto, aparadas e sem marcador de lista. */
function linhasDe(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter((l) => l !== "");
}

/**
 * A seção "O que o dono definiu": a FICHA DO NEGÓCIO (`assistente_fichas`) no
 * texto do agente, ou `null` quando não há nada a dizer — e aí o bloco é o de
 * sempre, byte a byte (o teste de universalidade prova).
 *
 * "Quando chamar uma pessoa" que já está, linha por linha, na lista do
 * questionário (que `gravarPerfil` espelha) não se repete aqui.
 */
export function secaoDoQueODonoDefiniu(
  ficha: ContextoDaInstalacao["fichaDoDono"],
  perfil: PerfilDoNegocio,
): string | null {
  if (!ficha) return null;
  const situacoes = new Set(perfil.humano.situacoes.map((s) => s.trim().toLowerCase()));
  const linhas: string[] = [];
  for (const { campo, rotulo } of CAMPOS_DA_FICHA) {
    const valor = (ficha[campo] ?? "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (valor === "") continue;
    if (campo === "quando_chamar_humano" && linhasDe(valor).every((l) => situacoes.has(l.toLowerCase()))) continue;
    linhas.push(valor.includes("\n") ? `${rotulo}:\n${valor}` : `${rotulo}: ${valor}`);
  }
  if (linhas.length === 0) return null;
  const corpo = linhas.join("\n");
  const texto =
    corpo.length > TETO_DA_FICHA_NO_TEXTO
      ? `${corpo.slice(0, TETO_DA_FICHA_NO_TEXTO).trimEnd()}\n[...] O restante da ficha não coube aqui.`
      : corpo;
  return [
    TITULO_DO_QUE_O_DONO_DEFINIU,
    "O dono da empresa escreveu isto na ficha do negócio. Use para responder e siga o que ele definiu. Preço e horário: se o catálogo e a agenda disserem outra coisa, valem eles. O que não estiver aqui nem neles, não invente: diga que vai confirmar com a equipe.",
    texto,
  ].join("\n\n");
}

/**
 * O texto que o dono escreveu sobre pagamento e perguntas frequentes. Vai para a
 * fonte de conhecimento (instalar.ts) e, em cópia limitada, para o próprio texto
 * do agente: sem busca nos materiais (que depende de chave de embeddings) o
 * agente ainda responde o que o dono já disse. Vazio = o dono não respondeu.
 */
export function textoDaBase(perfil: PerfilDoNegocio): string {
  const partes: string[] = [];
  const pagamento = perfil.regras.formas_de_pagamento.trim();
  if (pagamento) partes.push(`## Formas de pagamento\n\n${pagamento}`);
  // O modelo de perguntas de um pacote de nicho traz campos a preencher: o item
  // que a empresa deixou em branco não vira "conhecimento" do agente.
  const faq = semCamposPorPreencher(perfil.faq.texto.trim());
  if (faq) partes.push(`## Perguntas frequentes e políticas\n\n${faq}`);
  return partes.join("\n\n");
}

/** Teto da cópia da base no texto do agente: o resto continua só na fonte de conhecimento. */
export const TETO_DA_BASE_NO_TEXTO = 6000;

/**
 * Com a ficha no texto, a cópia da base encolhe: ficha cheia (4.000) mais base
 * cheia (6.000) passavam do teto da versão no papel de Propostas (medido:
 * 20.472 caracteres). A base inteira continua na fonte de conhecimento. Sem
 * ficha, nada muda (o texto de antes, byte a byte).
 */
export const TETO_DA_BASE_COM_FICHA = 4000;

function secaoDaBaseNoTexto(perfil: PerfilDoNegocio, temFicha = false): string {
  const base = textoDaBase(perfil);
  if (base === "") {
    // Com a ficha no texto, a frase de sempre ("NÃO estão neste texto") mentiria.
    return temFicha
      ? "Preços e horários oficiais estão no catálogo e na agenda; políticas e perguntas frequentes, na base de conhecimento. O que o dono definiu está logo abaixo."
      : "Serviços, preços, horários, políticas e perguntas frequentes NÃO estão neste texto: consulte o catálogo, a agenda e a base de conhecimento.";
  }
  const teto = temFicha ? TETO_DA_BASE_COM_FICHA : TETO_DA_BASE_NO_TEXTO;
  const cortou = base.length > teto;
  const texto = cortou ? `${base.slice(0, teto).trimEnd()}\n[...] O restante está na base de conhecimento.` : base;
  return [
    "Informações que o dono da empresa escreveu (use para responder; se o catálogo, a agenda ou a base de conhecimento disserem outra coisa, valem eles, e se a pergunta não estiver aqui nem lá, não invente: diga que vai confirmar com a equipe):",
    texto,
  ].join("\n\n");
}

/** Sem repetição, na ordem em que apareceram, sem diferença de caixa. */
function semRepetir(itens: readonly string[]): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const item of itens) {
    const limpo = item.trim();
    const chave = limpo.toLowerCase();
    if (limpo === "" || vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(limpo);
  }
  return saida;
}

/** Teto de `handoff_keywords` no schema da versão (`lib/ai/agents/validation.ts`). */
const TETO_DE_PALAVRAS = 20;

export function renderizarAgente(
  papel: PapelDaEquipe,
  perfil: PerfilDoNegocio,
  contexto: ContextoDaInstalacao,
  pacote: PacoteDeNicho | null = pacoteDoTipo(perfil.negocio.tipo_de_negocio),
): CamposDoAgente {
  // A régua de silêncio e os fluxos dos gatilhos: quem os arma é o mesmo papel.
  const fluxos = papel.usaReguaDeFollowup
    ? [
        ...(contexto.reguaDeFollowupId !== null ? [contexto.reguaDeFollowupId] : []),
        ...(contexto.fluxosDeGatilho ?? []),
      ]
    : [];
  return {
    system_prompt: [papel.prompt, REGRAS_COMUNS, blocoEstaEmpresa(perfil, contexto, pacote)].join("\n\n"),
    tool_ids: [...papel.toolIds],
    handoff_keywords: semRepetir([...papel.handoffKeywordsPadrao, ...perfil.humano.palavras]).slice(
      0,
      TETO_DE_PALAVRAS,
    ),
    followup: {
      enabled: fluxos.length > 0,
      flow_pointer_ids: fluxos,
    },
    pipeline_ids: contexto.funil ? [contexto.funil.id] : [],
    knowledge_source_ids: [...contexto.knowledgeSourceIds],
    // O agente prepara a proposta como rascunho; como ela sai para o cliente é
    // decidido por `envio_de_proposta`, na ferramenta de envio. Com a empresa
    // dizendo que não usa proposta, a capacidade sai de todos os papéis.
    proposal_ai_draft_enabled: perfil.proposta.usa,
    cases_enabled: papel.abreCasoParaAEquipe === true,
  };
}

/**
 * A forma CANÔNICA dos campos que a equipe pronta decide — o que entra no hash.
 *
 * Só estes campos. Modelo, credencial, orçamento e janela de histórico são do
 * cliente: trocar o modelo do agente não é "editar à mão" o que a equipe pronta
 * instalou, e não pode travar a próxima instalação.
 *
 * Listas de identificadores são ORDENADAS: a ordem delas no banco não é
 * decisão de ninguém. O texto e as palavras de passagem conservam a ordem.
 */
export function camposCanonicos(campos: {
  system_prompt?: unknown;
  tool_ids?: unknown;
  handoff_keywords?: unknown;
  followup?: unknown;
  pipeline_ids?: unknown;
  knowledge_source_ids?: unknown;
  proposal_ai_draft_enabled?: unknown;
  cases_enabled?: unknown;
}): CamposDoAgente {
  const textos = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  const followup = (campos.followup ?? {}) as { enabled?: unknown; flow_pointer_ids?: unknown };
  return {
    system_prompt: typeof campos.system_prompt === "string" ? campos.system_prompt.trim() : "",
    tool_ids: textos(campos.tool_ids).sort(),
    handoff_keywords: textos(campos.handoff_keywords),
    followup: {
      enabled: followup.enabled === true,
      flow_pointer_ids: textos(followup.flow_pointer_ids).sort(),
    },
    pipeline_ids: textos(campos.pipeline_ids).sort(),
    knowledge_source_ids: textos(campos.knowledge_source_ids).sort(),
    proposal_ai_draft_enabled: campos.proposal_ai_draft_enabled !== false,
    cases_enabled: campos.cases_enabled === true,
  };
}

/**
 * O hash dos campos — de uma versão lida do banco OU do que o renderizador
 * gerou. Os dois passam pela MESMA forma canônica, então dá para comparar um
 * com o outro: é assim que "editado à mão" é decidido contra o que está
 * publicado de fato, e não só contra um hash guardado.
 */
export function hashDosCampos(campos: Parameters<typeof camposCanonicos>[0]): string {
  const c = camposCanonicos(campos);
  // Chaves em ordem fixa: `JSON.stringify` respeita a ordem de inserção.
  const ordenado = {
    system_prompt: c.system_prompt,
    tool_ids: c.tool_ids,
    handoff_keywords: c.handoff_keywords,
    followup: { enabled: c.followup.enabled, flow_pointer_ids: c.followup.flow_pointer_ids },
    pipeline_ids: c.pipeline_ids,
    knowledge_source_ids: c.knowledge_source_ids,
    proposal_ai_draft_enabled: c.proposal_ai_draft_enabled,
    // ⚠️ Só entra quando LIGADO. O campo é mais novo que o hash guardado nas
    // instalações anteriores: com ele sempre presente, a versão publicada de
    // quem instalou antes deixaria de bater com o hash guardado, e todo agente
    // apareceria como "editado à mão" sem ninguém ter tocado nele.
    ...(c.cases_enabled ? { cases_enabled: true } : {}),
  };
  return createHash("sha256").update(JSON.stringify(ordenado)).digest("hex");
}

export type SituacaoDoAgente =
  /** O que está publicado é o que o renderizador geraria agora. Nada a fazer. */
  | "em_dia"
  /** Está como o instalador deixou, mas o perfil ou o papel mudou: reaplicar é seguro. */
  | "desatualizado"
  /** Alguém mudou o agente fora da equipe pronta. Só sobrescreve com `forcar`. */
  | "editado_a_mao";

/**
 * EDITADO À MÃO?
 *
 * Três hashes, todos na forma canônica:
 *
 *   • `publicado` — os campos da versão PUBLICADA agora, lidos do banco;
 *   • `gerado`    — o que o renderizador geraria agora, com o perfil atual;
 *   • `instalado` — o que o instalador gravou da última vez (pode faltar).
 *
 * A decisão é contra o que está PUBLICADO DE FATO, não só contra o hash
 * guardado: se `publicado == gerado`, o agente está em dia e ponto — mesmo que
 * o hash guardado esteja velho ou ausente. Só é "editado à mão" quando o
 * publicado não bate com o que o instalador deixou NEM com o que ele geraria.
 *
 * Sem hash guardado e com o publicado diferente do gerado, não há como provar
 * que foi o instalador quem escreveu: fecha na dúvida, como edição à mão.
 */
export function situacaoDoAgente(hashes: {
  publicado: string;
  gerado: string;
  instalado: string | null;
}): SituacaoDoAgente {
  if (hashes.publicado === hashes.gerado) return "em_dia";
  if (hashes.instalado !== null && hashes.publicado === hashes.instalado) return "desatualizado";
  return "editado_a_mao";
}
