"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import { useT } from "@/hooks/i18n/useT";
import { Check, Robot, Sparkle } from "@/lib/ui/icons";
import { ChannelLogo } from "@/components/inbox/ChannelLogo";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { RotuloDoCanal } from "@/components/channels/RotuloDoCanal";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { BolinhaDoResponsavel, DiscoDoResponsavel } from "@/components/inbox/BolinhaDoResponsavel";
import {
  comandoDaConversa,
  esperaDaConversa,
  rotuloCurtoDaEspera,
  rotuloDaEspera,
  ROTULO_DO_COMANDO,
  STATUS_ENCERRADOS,
} from "@/lib/inbox/comando-da-conversa";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { partesDoTrecho } from "@/lib/inbox/busca-em-mensagens";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloDoCanalDaConversa } from "@/lib/channels/estado";
/**
 * A régua do "quando" mora em `lib/i18n/hora-curta.ts` desde que o card do funil
 * precisou da MESMA resposta para a última mensagem do negócio. Aqui ela era
 * privada; duas cópias divergiriam no primeiro ajuste.
 */
import { horaCurta as relativeTime } from "@/lib/i18n/hora-curta";

interface Props {
  conversation: ConversationWithContact;
  isSelected: boolean;
  onSelect: (id: string) => void;
  ocultarPrevia?: boolean;
  /** Posição 1-based na fila (G5-03). Presente só na visão Fila. */
  queuePosition?: number;
  /**
   * OBSOLETO na rodada de fidelidade (21/12/2026): o protótipo escreve "Entrou
   * por <canal>" em TODA linha, então o chip F1 do canal aparece sempre que a
   * conversa tem canal, com um número conectado ou com vários. A prop fica só
   * para não quebrar quem ainda a passa; ela não esconde mais nada.
   */
  mostrarCanal?: boolean;
  /**
   * Mostrar QUEM está no comando de cada conversa.
   *
   * Mesma regra do canal, e pelo mesmo motivo: só quando o rótulo DISCRIMINA. Nas
   * abas "Fila" (todas sem dono), "Minhas" (todas do mesmo dono) e "IA" o badge
   * seria a mesma palavra em toda linha — ruído que ensina o olho a ignorar a
   * área onde vivem os avisos que importam. Quem decide é a lista, que é quem
   * sabe quantos donos distintos ela tem.
   *
   * ⚠️ O rodapé "F1 · Duas pontas", escolhido pelo dono, mostra o responsável
   * em TODA linha (ou "Sem responsável") — a régua acima deixou de esconder a
   * bolinha. A prop continua aceita para não quebrar quem a passa; a linha não
   * a lê.
   */
  mostrarAtendente?: boolean;
  /**
   * O nome do RESPONSÁVEL DO NEGÓCIO aberto do contato (migration 9846), quando
   * a conversa não tem atendente — quem acompanha o cliente sem atender: não
   * cala a IA e não tira da Fila, por isso o selo diz "pelo negócio". A lista
   * resolve o nome (uma leitura de membros para a página inteira) e decide
   * quando há o que mostrar (`responsavelDoNegocioAExibir`).
   */
  nomeDoResponsavelDoNegocio?: string | null;
  /**
   * Mostrar o ícone de robô na prévia da mensagem, quando quem manda é o
   * automático. Mesma regra dos dois badges acima: só quando DISCRIMINA. Na
   * aba "Automático" toda linha já é robô, e o ícone repetido em cada uma vira
   * ruído. Ausente ou `true` = mostra (comportamento anterior, seguro para o
   * teste que não passa esta prop).
   */
  mostrarAutomatico?: boolean;
  /**
   * A org tem atendimento automático de pé? Vem por PROP e não por hook: um hook
   * por linha faria 50 assinaturas de query na mesma lista para responder a MESMA
   * pergunta org-wide. `undefined` = "não sei", e a função trata isso como "não
   * afirme nada".
   */
  automaticoDaOrg?: boolean;
  /**
   * Marca esta linha no lote (#2484, F1). Presente só quando a seleção
   * múltipla está ligada — sem ela a caixa não aparece, e a lista continua
   * sendo o que era.
   */
  selecionado?: boolean;
  /**
   * Liga o modo de seleção: com esta prop a linha ganha a caixa de marcação.
   * A ação da caixa é SEPARADA do clique na linha — quem marca não abre a
   * conversa, e quem abre não marca.
   */
  onAlternarSelecao?: (id: string) => void;
  /**
   * Marca (ou desmarca) ESTA conversa como exemplo para o agente aprender
   * (#3006). Presente = a linha monta o controle; AUSENTE = a linha é
   * exatamente a que era, sem controle nenhum e sem selo — é o que mantém os
   * testes que renderizam a linha sozinha, e a lista que não oferece a ação.
   *
   * A CHAMADA À ROTA NÃO MORA AQUI, e isso é de propósito. Vem por prop, como
   * o `automaticoDaOrg`: uma resposta por lista, não por linha — e, medido, a
   * linha é renderizada sem `QueryClientProvider` em vários testes do repo, o
   * que faria um `useQueryClient()` aqui dentro derrubar todos eles com "No
   * QueryClient set". Quem faz o `POST .../usable-for-rag` é a lista.
   */
  onAlternarExemplo?: (id: string, enabled: boolean) => void;
  /**
   * Menu do botão direito: marcar a conversa como não lida (ou como lida).
   * Sem a prop, a linha deixa o menu do navegador como sempre foi.
   */
  onMarcarLeitura?: (id: string, naoLida: boolean) => void;
  /**
   * Esta conversa tem uma menção PENDENTE para quem está olhando a lista
   * (#2372). Vem da lista (uma marca só, compartilhada) e não de hook por
   * linha, pela mesma razão do `automaticoDaOrg`.
   *
   * Ausente = sem marca, e é o default de todo teste que renderiza a linha
   * sozinha: o selo só aparece com `true` porque afirmar o contrário seria pior.
   */
  mencionado?: boolean;
  /**
   * O TERMO DA BUSCA DO INBOX (#1355). Chega quando a lista está filtrada por
   * `?search=`: é ele que decide o destaque do trecho casado da mensagem. Vazio
   * = o trecho (se houver) aparece sem destaque — adivinhar palavra seria pior.
   */
  termoDaBusca?: string;
  /**
   * TOQUE LONGO no cartão (#5589). Presente no celular, liga o modo seleção e
   * marca ESTA conversa — o gesto que substitui a caixa sempre visível.
   *
   * Vem por prop (e não de um estado interno) porque quem manda na seleção é a
   * lista/layout, que é quem conhece `selecionados` e desenha a barra de lote.
   * Ausente = a linha não reage a toque longo, como era.
   */
  onToqueLongo?: (id: string) => void;
  /**
   * Há seleção em curso na lista (≥1 conversa marcada). Com ela, o TOQUE curto
   * no cartão alterna a marca em vez de abrir — o padrão do modo seleção no
   * celular, onde a caixa de 16 px é alvo pequeno demais (#5589). O clique de
   * MOUSE e o Enter do teclado continuam abrindo: lá quem marca é a caixa.
   */
  emModoSelecao?: boolean;
  /**
   * O id de quem olha a lista: é o que deixa a pílula dizer "Com você" em vez
   * do próprio nome. Ausente (linha montada sozinha em teste), a pílula diz o
   * nome de quem atende, como para qualquer colega.
   */
  idDeQuemOlha?: string | null;
  /**
   * DESLIZAR A LINHA NO CELULAR (protótipo `mobile-novo`, `bindSwipe`): para a
   * direita aparece "Assumir"; para a esquerda, "Lida" e "Arquivar". São atalhos
   * de gesto das MESMAS ações que o computador tem (Assumir conversa, Marcar
   * como lida, Arquivar). Só toque (dedo); mouse e teclado não deslizam.
   * Ausente = a linha não desliza. A ação ausente não aparece.
   */
  acoesDoDeslize?: { assumir?: () => void; lida?: () => void; arquivar?: () => void };
  /**
   * O instante da tela (#6512), do layout por prop: o primeiro render tem de
   * bater com o HTML do servidor, então o relógio do navegador não decide
   * "Aguardando há…" nem a hora do canto antes de hidratar. Ausente = relógio
   * local (teste que renderiza a linha sozinha).
   */
  agora?: Date;
}

/** Largura de cada ação atrás da linha (`.row-act`: 84px). */
const LARGURA_DA_ACAO = 84;

/**
 * A PÍLULA DE QUEM ESTÁ NO COMANDO (o `.who` do protótipo aprovado).
 *
 * Antes era uma bolinha colorida no canto do avatar, com a palavra só no
 * `title`. O protótipo escreve a palavra na linha: "Esperando a equipe",
 * "Com você", "Com Bia". O tom sai de QUEM MANDA, não do status — a mesma
 * régua de `comandoDaConversa` que o cabeçalho usa (o `ai_handling` era um
 * proxy ruim, ver o comentário de `comando` abaixo).
 *
 *   automatico → o tom de destaque da paleta (`.who--ia`, com a órbita);
 *   aguardando → alerta (`.who--espera`), também com a órbita;
 *   comigo     → informação (`.who--voce`);
 *   neutro     → o colega, sem atendente e a encerrada (`.who--equipe`).
 */
type TomDaPilula = "automatico" | "aguardando" | "comigo" | "neutro";

const CLASSE_DA_PILULA: Record<TomDaPilula, string> = {
  automatico: "bg-ouro-fundo text-ouro-texto",
  // No celular, o `.who--espera` do protótipo `mobile-novo` é o tom de aviso.
  aguardando: "bg-error-bg text-error-fg max-md:bg-warning-bg max-md:text-warning",
  comigo: "bg-info-bg text-info-fg",
  neutro: "bg-surface-elevated text-text-muted",
};

/**
 * AS ETIQUETAS SAÍRAM DO CARTÃO (passada 2 do visual, 16/12/2026): o protótipo
 * aprovado não as tem na lista. Elas continuam no cabeçalho da conversa (ao lado
 * do nome, decisão de 21/12), no painel do contato e no filtro da lista.
 */

function initials(name: string | null | undefined, fallback: string): string {
  const v = (name ?? "").trim();
  if (!v) return fallback.slice(0, 2).toUpperCase();
  const parts = v.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  if (parts.length === 1) return (parts[0] ?? "").slice(0, 2).toUpperCase();
  const first = parts[0]?.[0] ?? "";
  const last = parts[parts.length - 1]?.[0] ?? "";
  return (first + last).toUpperCase();
}


/**
 * "Aguardando há 5 min" — desde quando o cliente ESPERA.
 *
 * A régua é `esperaDaConversa`, a mesma `awaiting_since` que ordena a Fila
 * (#990): `last_inbound_at` é a ÚLTIMA mensagem do cliente, então a pílula de
 * quem insistia voltava para "há 1 min" a cada mensagem dele — o tempo na linha
 * contradizia a posição do lado e a ordem da lista. O fallback segue sendo a
 * criação, para a conversa que nunca recebeu mensagem.
 */
function waitingLabel(
  conversation: ConversationWithContact,
  t: (texto: string) => string = (texto) => texto, locale: Locale,
  agora: Date = new Date(),
): string {
  // O texto mora em `rotuloDaEspera`, ao lado da régua (`esperaDaConversa`):
  // enquanto ele era escrito aqui, privado, a pílula só podia ser provada
  // renderizando a linha inteira — e a #990 ficou sem teste vermelho por isso.
  return rotuloDaEspera(esperaDaConversa(conversation), agora, t, locale);
}

export function ConversationListItem({
  conversation,
  isSelected,
  onSelect,
  ocultarPrevia = false,
  queuePosition,
  nomeDoResponsavelDoNegocio: nomeDoResponsavelDoNegocioProp,
  mostrarAutomatico = true,
  automaticoDaOrg,
  selecionado = false,
  onAlternarSelecao,
  onAlternarExemplo,
  onMarcarLeitura,
  mencionado = false,
  termoDaBusca = "",
  onToqueLongo,
  emModoSelecao = false,
  idDeQuemOlha = null,
  acoesDoDeslize,
  agora: agoraDaTela,
}: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  // #6512: o relógio vem do layout (instante do servidor na hidratação, do
  // navegador depois); só sem a prop — linha isolada em teste — usa o local.
  const agora = agoraDaTela ?? new Date();
  const c = conversation.contacts ?? null;
  const displayName = rotuloParaAEquipe(c, t);
  const phoneFallback = c?.phone_number ? phoneForDisplay(c.phone_number) : "??";
  const preview = ocultarPrevia ? "" : conversation.last_message_preview?.trim() || t("Sem mensagens");
  const truncated = preview.length > 60 ? `${preview.slice(0, 60)}…` : preview;
  const naFila = queuePosition !== undefined;
  /**
   * A HORA DO CANTO RESPONDE À MESMA PERGUNTA QUE ORDENA A LISTA.
   *
   * Na Fila a lista sai por TEMPO DE ESPERA (`ORDEM_DA_ESPERA`: `awaiting_since`
   * crescente — a mensagem mais antiga sem resposta, #990), mas a hora do canto era
   * sempre a da última mensagem de QUALQUER lado. Bastava o atendente responder para o número daquela linha pular para
   * agora sem que a linha saísse do lugar: lida de cima para baixo, a coluna de
   * horas saía fora de ordem (#464 — "a lista parece aleatória") embaixo de uma
   * lista que estava certa.
   *
   * Fora da Fila a ordem é por atividade recente, e aí a última mensagem de
   * qualquer lado É a resposta certa — a régua do relógio segue a régua da lista.
   *
   * A origem é a MESMA da pílula "Aguardando há…" (`waitingLabel`), inclusive no
   * fallback: duas respostas para o mesmo "desde quando?" na mesma linha, a 40px
   * de distância, seriam a próxima divergência.
   */
  const horaDaOrdem = naFila
    ? esperaDaConversa(conversation)
    : conversation.last_message_at;
  const time = relativeTime(horaDaOrdem, localeDaData, agora);
  const unread = conversation.unread_count_for_assignee ?? 0;

  /**
   * TOQUE LONGO (#5589): ~450 ms com o dedo parado no cartão entra no modo
   * seleção e marca ESTA conversa, sem abrir.
   *
   * O clique disparado no fim do toque tem de ser engolido: sem o `ref`
   * `toqueLongoDisparado`, soltar o dedo abria a conversa que a pessoa acabou
   * de marcar. O `pointerType === "mouse"` é o que deixa o computador como
   * estava: lá o gesto de marcar continua sendo a caixa e o atalho de teclado.
   * `pointerType` indefinido (navegador sem PointerEvent) entra no toque — a
   * ausência não pode desligar a função no celular.
   */
  const timerDoToque = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toqueLongoDisparado = useRef(false);
  /** O ponteiro que começou o gesto: o `click` sozinho não diz se foi dedo ou mouse. */
  const ponteiroDoGesto = useRef<string | null>(null);

  const cancelarToqueLongo = useCallback(() => {
    if (timerDoToque.current !== null) {
      clearTimeout(timerDoToque.current);
      timerDoToque.current = null;
    }
  }, []);

  useEffect(() => cancelarToqueLongo, [cancelarToqueLongo]);

  const iniciarToqueLongo = useCallback(
    (evento: ReactPointerEvent<HTMLButtonElement>) => {
      ponteiroDoGesto.current = evento.pointerType;
      if (!onToqueLongo || evento.pointerType === "mouse") return;
      cancelarToqueLongo();
      toqueLongoDisparado.current = false;
      timerDoToque.current = setTimeout(() => {
        timerDoToque.current = null;
        toqueLongoDisparado.current = true;
        onToqueLongo(conversation.id);
      }, 450);
    },
    [onToqueLongo, conversation.id, cancelarToqueLongo],
  );

  // ─── O DESLIZE (`bindSwipe` do protótipo de celular) ─────────────────────
  const temAssumir = !!acoesDoDeslize?.assumir;
  const temEsquerda = !!(acoesDoDeslize?.lida || acoesDoDeslize?.arquivar);
  const larguraDaEsquerda =
    (acoesDoDeslize?.lida ? LARGURA_DA_ACAO : 0) + (acoesDoDeslize?.arquivar ? LARGURA_DA_ACAO : 0);
  const [deslize, setDeslize] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const gesto = useRef<{ x0: number; y0: number; dx: number; travado: boolean | null; ativo: boolean; base: number }>({
    x0: 0,
    y0: 0,
    dx: 0,
    travado: null,
    ativo: false,
    base: 0,
  });
  const fecharDeslize = useCallback(() => setDeslize(0), []);
  const aoTocar = (e: ReactPointerEvent) => {
    if (!acoesDoDeslize || e.pointerType !== "touch" || emModoSelecao) return;
    gesto.current = { x0: e.clientX, y0: e.clientY, dx: 0, travado: null, ativo: true, base: deslize };
  };
  const aoMover = (e: ReactPointerEvent) => {
    const g = gesto.current;
    if (!g.ativo) return;
    const mx = e.clientX - g.x0;
    const my = e.clientY - g.y0;
    if (g.travado === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
      g.travado = Math.abs(mx) > Math.abs(my);
      if (g.travado) {
        cancelarToqueLongo();
        setArrastando(true);
      }
    }
    if (!g.travado) return;
    g.dx = mx;
    setDeslize(Math.max(-larguraDaEsquerda, Math.min(temAssumir ? LARGURA_DA_ACAO : 0, g.base + mx)));
  };
  const aoSoltar = () => {
    const g = gesto.current;
    if (!g.ativo) return;
    g.ativo = false;
    setArrastando(false);
    if (!g.travado) return;
    setDeslize((x) => (x < -60 && temEsquerda ? -larguraDaEsquerda : x > 50 && temAssumir ? LARGURA_DA_ACAO : 0));
  };
  // O toque que termina um deslize (ou que fecha a linha aberta) não abre a conversa.
  const aoClicarCaptura = (e: ReactMouseEvent) => {
    const g = gesto.current;
    if (Math.abs(g.dx) > 8 || deslize !== 0) {
      e.preventDefault();
      e.stopPropagation();
      g.dx = 0;
      if (!g.ativo) fecharDeslize();
    }
  };
  const agir = (acao?: () => void) => () => {
    fecharDeslize();
    acao?.();
  };


  /**
   * Quem manda, pela MESMA regra do cabeçalho.
   *
   * `status === 'ai_handling'` era um proxy ruim e foi medido: o único escritor
   * desse status em produção é o botão "Devolver ao automático", então o ícone de
   * robô aparecia só em conversa que já tinha sido escalada E devolvida — nunca
   * na que o automático atendeu do começo ao fim, que é a maioria.
   */
  const { comando } = comandoDaConversa({
    status: conversation.status,
    assigned_to_user_id: conversation.assigned_to_user_id,
    assigned_to_user_name: conversation.assigned_to_user_name ?? null,
    assignee_kind: conversation.assignee_kind ?? null,
    bot_silenced_until: conversation.bot_silenced_until ?? null,
    last_handoff_reason: conversation.last_handoff_reason ?? null,
    force_human: c?.force_human ?? null,
    is_blocked: c?.is_blocked ?? null,
    is_group: conversation.is_group ?? false,
    automaticoDaOrg,
    // O fato por NÚMERO (#4012) vem no próprio registro — nada de uma consulta
    // por linha. Ausente em cache antigo, e aí a regra cai no org-wide.
    automaticoDaConversa: conversation.automatico_da_conversa ?? undefined,
  });
  // O RESPONSÁVEL DO NEGÓCIO (9846): o nome chega resolvido pela lista (ver a
  // prop). Normaliza vazio para `null`, para o selo não nascer sem texto.
  const nomeDoResponsavelDoNegocio =
    nomeDoResponsavelDoNegocioProp && nomeDoResponsavelDoNegocioProp.trim()
      ? nomeDoResponsavelDoNegocioProp
      : null;
  const isAi = comando.quem === "automatico";
  // A cor sozinha não se explica: quem não decorou a tabela perguntava o que
  // cada bolinha queria dizer. A palavra é a de ROTULO_DO_COMANDO, o rótulo que
  // o produto já define para cada estado, no passar do mouse e no leitor de
  // tela — antes ela era `aria-hidden`.
  //
  // Encerrada vence `humano` só na PALAVRA. Fechar não solta o dono
  // (`fn_service_status`), e `comandoDaConversa` segue dizendo `humano` para
  // nomear quem atendeu — a cor acompanha isso e fica como estava. Mas escrever
  // "Em atendimento" numa conversa fechada afirmaria no presente um atendimento
  // que acabou.
  const rotuloDoComando = t(
    STATUS_ENCERRADOS.has(conversation.status)
      ? ROTULO_DO_COMANDO.encerrada
      : (ROTULO_DO_COMANDO[comando.quem] ?? ROTULO_DO_COMANDO.ninguem),
  );

  // A PALAVRA DA PÍLULA (protótipo `whoPill`). A encerrada vence o resto, como
  // no `rotuloDoComando`; com dono, "Com você" para quem olha e "Com <primeiro
  // nome>" para o colega; sem nome conhecido, a palavra do produto.
  const encerrada = STATUS_ENCERRADOS.has(conversation.status);
  const primeiroNome =
    comando.quem === "humano" ? (comando.nome ?? "").trim().split(/\s+/)[0] ?? "" : "";
  const pilula: { texto: string; tom: TomDaPilula; orbita: boolean } = encerrada
    ? { texto: rotuloDoComando, tom: "neutro", orbita: false }
    : comando.quem === "automatico"
      ? { texto: rotuloDoComando, tom: "automatico", orbita: true }
      : comando.quem === "aguardando"
        ? { texto: t("Esperando a equipe"), tom: "aguardando", orbita: true }
        : comando.quem === "humano"
          ? idDeQuemOlha != null && comando.userId === idDeQuemOlha
            ? { texto: t("Com você"), tom: "comigo", orbita: false }
            : primeiroNome
              ? { texto: t("Com {nome}").replace("{nome}", primeiroNome), tom: "neutro", orbita: false }
              : { texto: rotuloDoComando, tom: "neutro", orbita: false }
          : { texto: rotuloDoComando, tom: "neutro", orbita: false };
  // "aguardando 18 min" (o `.conv__wait` do protótipo): na Fila e em toda
  // conversa que espera alguém da equipe, nas outras abas também.
  const mostrarEspera = naFila || (!encerrada && comando.quem === "aguardando");

  // QUEM MANDA ESTA CONVERSA — o número DA EMPRESA por onde ela chegou, não o
  // do cliente. Com dois canais é o que decide o tom da resposta e qual número
  // a pessoa vê respondendo.
  //
  // #2383: quando o canal tem nome ou número, o texto é o MESMO do card da tela
  // de canais (`/app/connections`), com o nome amigável na frente — antes o
  // número vencia o nome, e um canal chamado "Peças" saía na lista como o
  // número cru. Sem canal associado (grupo, conversa sem sessão, não-WA) e sem
  // nome E sem número o badge continua não existindo, como estava.
  const canal = conversation.channel_sessions ?? null;
  const rotuloCanal = rotuloDoCanalDaConversa(canal, t);

  /**
   * A CONVERSA MARCADA COMO EXEMPLO PARA O AGENTE (#3006).
   *
   * `usable_for_rag` é a coluna que a rota `usable-for-rag` liga; quem a traz
   * para cá é o `SELECT_COLS` da lista. Os dois rótulos são literais `t()`
   * separados — a cerca de espanhol cobra chave por chave, e uma escolha
   * ternária dentro do `t()` ficaria invisível para ela.
   */
  const exemploMarcado = Boolean(conversation.usable_for_rag);
  const rotuloExemplo = exemploMarcado
    ? t("Deixar de usar como exemplo")
    : t("Usar como exemplo para a IA");

  /**
   * O RESPONSÁVEL do rodapé (F1): o atendente atual da conversa. A régua é a
   * mesma do cabeçalho (`comandoDaConversa`) — com dono, o nome dele (a
   * conversa fechada continua nomeando quem atendeu); sem dono, `null`, que a
   * bolinha desenha como "Sem responsável".
   */
  const nomeDoAtendente =
    comando.quem === "humano" ? (comando.nome?.trim() || t("Atendente")) : null;
  // O responsável pelo negócio só ganha a segunda bolinha quando é OUTRA
  // pessoa: igual ao atendente, a bolinha repetiria o mesmo rosto.
  const mostrarResponsavelDoNegocio =
    nomeDoResponsavelDoNegocio !== null && nomeDoResponsavelDoNegocio.trim() !== (nomeDoAtendente ?? "");

  const [menuEm, setMenuEm] = useState<{ x: number; y: number } | null>(null);
  // No dedo, segurar a linha já é a seleção (#5589), e o Android dispara
  // `contextmenu` junto: sem isto os dois gestos abririam ao mesmo tempo.
  const ultimoPonteiro = useRef("mouse");

  const linha = (
    <div
      style={acoesDoDeslize && deslize ? { transform: `translateX(${deslize}px)` } : undefined}
      onPointerDown={acoesDoDeslize ? aoTocar : undefined}
      onPointerMove={acoesDoDeslize ? aoMover : undefined}
      onPointerUp={acoesDoDeslize ? aoSoltar : undefined}
      onPointerCancel={acoesDoDeslize ? aoSoltar : undefined}
      onClickCapture={acoesDoDeslize ? aoClicarCaptura : undefined}
      className={cn(
        // A linha que desliza é opaca e só deixa rolar na vertical; o
        // horizontal é do gesto (`.conv { touch-action: pan-y }`).
        acoesDoDeslize && "relative z-[1] bg-surface touch-pan-y max-md:transition-transform max-md:duration-[220ms]",
        acoesDoDeslize && arrastando && "max-md:transition-none",
        // `group/linha`: a caixa de seleção só aparece com o ponteiro sobre o
        // cartão, com foco de teclado dentro dele, ou marcada (#5472). Ver a
        // classe da própria caixa para as saídas de teclado e de toque.
        "group/linha relative flex w-full items-start border-b border-border",
        // Aberta, o fundo ouro cobre a LINHA inteira (o `.conv.is-open` do
        // protótipo vai de borda a borda), inclusive a faixa do botão de
        // exemplo à direita. `ouro-fundo` é opaco nos dois temas: pintar o
        // botão por cima não soma tom.
        (selecionado || isSelected) && "bg-ouro-fundo",
      )}
      onPointerDownCapture={(e) => {
        ultimoPonteiro.current = e.pointerType;
      }}
      onContextMenu={
        onMarcarLeitura
          ? (e) => {
              if (onToqueLongo && ultimoPonteiro.current === "touch") return;
              e.preventDefault();
              const caixa = e.currentTarget.getBoundingClientRect();
              setMenuEm({ x: e.clientX - caixa.left, y: e.clientY - caixa.top });
            }
          : undefined
      }
    >
      {onMarcarLeitura && menuEm && (
        <DropdownMenu open onOpenChange={(aberto) => !aberto && setMenuEm(null)}>
          {/* Âncora sem tamanho no ponto do clique: o menu nasce onde o mouse está. */}
          <DropdownMenuTrigger asChild>
            <span
              aria-hidden
              className="pointer-events-none absolute h-0 w-0"
              style={{ left: menuEm.x, top: menuEm.y }}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
            <DropdownMenuItem onSelect={() => onMarcarLeitura(conversation.id, unread === 0)}>
              {unread === 0 ? t("Marcar como não lida") : t("Marcar como lida")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {/*
        A CAIXA DE SELEÇÃO (#2484, F1) — fora do botão da linha, de propósito:
        controle interativo dentro de `<button>` é HTML inválido, e o clique na
        caixa NÃO pode abrir a conversa. Marcar e abrir são gestos diferentes.
      */}
      {onAlternarSelecao && (
        <button
          type="button"
          role="checkbox"
          aria-checked={selecionado}
          aria-label={t("Selecionar conversa")}
          title={t("Selecionar conversa")}
          data-testid={`selecao-em-lote-${conversation.id}`}
          onClick={() => onAlternarSelecao(conversation.id)}
          className={cn(
            "ds-alvo-44-na-selecao flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-[opacity,background-color]",
            // FORA do modo seleção a caixa não ocupa lugar: flutua sobre o canto
            // do avatar e só aparece ao passar o ponteiro — o cartão do
            // protótipo começa no avatar, sem coluna vazia à esquerda. Com
            // "Selecionar várias" ligado (ou algo marcado) ela entra na linha.
            emModoSelecao || selecionado ? "mt-3 ml-2" : "absolute top-2 left-2 z-10",
            // SÓ AO PASSAR O PONTEIRO OU NO MODO SELEÇÃO (#5472, revisto no
            // #5589): a caixa em todo cartão de celular dava à lista o peso de
            // formulário que a fatia 2 tirou. As saídas continuam sendo foco de
            // teclado (`focus-visible`), hover e seleção em curso — no celular
            // quem liga a seleção é o toque longo, que publica
            // `data-selecionando` na lista. O tablet (`md:` para cima, sem
            // hover) segue com a caixa à vista, como o #5472 pediu: a fatia é
            // só do celular. `opacity` e não `hidden`: o Tab segue chegando.
            "opacity-0 group-hover/linha:opacity-100 focus-visible:opacity-100 md:pointer-coarse:opacity-100 group-data-[selecionando]/lista:opacity-100",
            selecionado && "opacity-100",
            "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent",
            selecionado
              ? "border-accent bg-accent text-accent-foreground"
              : "border-muted-foreground bg-background hover:bg-surface-elevated",
          )}
        >
          {selecionado && <Check size={12} weight="bold" aria-hidden />}
        </button>
      )}
      <button
        type="button"
        data-conversation-id={conversation.id}
        onClick={() => {
          // O clique que fecha um toque longo não abre (#5589): marcar e abrir
          // são gestos diferentes, e o dedo solto não escolheu o segundo.
          const ponteiro = ponteiroDoGesto.current;
          ponteiroDoGesto.current = null;
          if (toqueLongoDisparado.current) {
            toqueLongoDisparado.current = false;
            return;
          }
          // Com seleção em curso, o toque curto alterna a marca e não abre. Só o
          // toque: sem `pointerdown` (teclado) ou com mouse, abre como sempre.
          if (emModoSelecao && onAlternarSelecao && ponteiro !== null && ponteiro !== "mouse") {
            onAlternarSelecao(conversation.id);
            return;
          }
          onSelect(conversation.id);
        }}
        onPointerDown={iniciarToqueLongo}
        onPointerUp={cancelarToqueLongo}
        onPointerLeave={cancelarToqueLongo}
        onPointerCancel={cancelarToqueLongo}
        className={cn(
          // Design "Órbita": a linha do protótipo (`.conv`) — 14px de respiro,
          // 76px de altura mínima, e a aberta em ouro (fundo e fio de 3px).
          "group relative flex min-h-[76px] min-w-0 flex-1 items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-elevated",
          "focus-visible:outline-hidden focus-visible:bg-surface-elevated",
          // `accent-soft`, e não um degrau fixo da rampa: os degraus têm o MESMO
          // hex nos dois temas, e o `accent-50` (quase branco) no escuro deixava o
          // nome — `text-text`, claro no escuro — branco sobre branco.
          // Marcada no lote, quem pinta é o wrapper: no escuro o `accent-soft` é
          // translúcido, e pintar os dois o somava (prévia a 3,2:1). O botão fica
          // transparente também no hover/foco, senão o cinza do hover cobria só ele
          // e a linha ficava em dois tons; o foco vira anel, como o da caixa.
          isSelected &&
            (selecionado
              ? "hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              : "bg-ouro-fundo hover:bg-ouro-fundo"),
        )}
        aria-current={isSelected ? "true" : undefined}
      >
      {isSelected && (
        <span className="absolute inset-y-0 left-0 w-[3px] bg-ouro" aria-hidden />
      )}
      {/* O AVATAR DO PROTÓTIPO (`.avatar` 36px com o selo do canal no canto).
          Quem está no comando saiu da bolinha do avatar e virou a pílula da
          linha de baixo — a palavra que o protótipo escreve. */}
      <div className="relative shrink-0">
        {/* No celular, o `.av` de 48px do protótipo `mobile-novo`. */}
        <Avatar className="h-9 w-9 max-md:h-12 max-md:w-12">
          {/* Só monta a <img> quando existe arquivo: sem isso o browser pediria
              a rota para TODO contato da lista e levaria 404 em cada um sem
              foto — que é a maioria. O AvatarFallback do Radix já cobre o caso
              de a imagem não carregar, então as iniciais nunca somem. */}
          {c?.avatar_storage_path && !c?.is_anonymized ? (
            <AvatarImage
              src={`/api/v1/contacts/${c.id}/avatar`}
              alt=""
              className="object-cover"
            />
          ) : null}
          <AvatarFallback
            className="bg-surface-elevated font-display text-[13px] font-semibold text-text-muted max-md:text-[17px]"
            style={estiloDoAvatar(c?.is_anonymized ? null : c?.id)}
          >
            {initials(displayName, phoneFallback)}
          </AvatarFallback>
        </Avatar>
        <ChannelLogo
          channel={canal}
          size={13}
          className="absolute -right-1 -bottom-1 h-[18px] w-[18px] rounded-full bg-surface ring-2 ring-surface max-md:-right-0.5 max-md:-bottom-0.5 max-md:h-5 max-md:w-5"
        />
      </div>

      {/* `.conv__main`: uma grade de 3px entre as linhas. */}
      <div className="grid min-w-0 flex-1 gap-[3px]">
        {/* `.conv__top`: nome (com os selos que são do contato) e a hora em
            mono, na mesma linha. */}
        <div className="flex items-baseline gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <span
              className={cn(
                "truncate text-sm max-md:text-base",
                unread > 0 ? "font-bold text-text" : "font-semibold text-text",
                c?.is_anonymized && "font-normal italic text-text-muted",
              )}
            >
              {displayName}
            </span>
            {/*
              A ETIQUETA "GRUPO", ao lado do nome (o `.tag` de 18px do
              protótipo). `conversations.is_group` já chega no SELECT do
              handler — sem este selo, a lista não distingue um grupo de uma
              conversa individual até abrir a conversa.
            */}
            {conversation.is_group && (
              <Badge variant="secondary" className="h-[18px] shrink-0 px-1.5 text-[11px]">
                {t("Grupo")}
              </Badge>
            )}
            {c?.is_blocked && (
              <Badge variant="destructive" className="h-[18px] shrink-0 px-1.5 text-[11px]">
                {t("Bloqueado")}
              </Badge>
            )}
            {/*
              O SELO "MENCIONADO" (#2372), ao lado do nome. O sino e o push
              dizem que houve menção; a lista precisa dizer ONDE. É um recado
              pendente para QUEM ESTÁ OLHANDO, e some no clique que abre a
              conversa (`ConversationList`).
            */}
            {mencionado && (
              <Badge
                variant="default"
                data-testid="selo-mencionado"
                title={t("Você foi mencionado")}
                className="h-[18px] shrink-0 gap-1 px-1.5 text-[11px] font-normal"
              >
                {t("Mencionado")}
              </Badge>
            )}
          </span>
          <span
            className={cn(
              "shrink-0 font-mono text-xs leading-none font-medium tabular-nums",
              unread > 0 ? "text-text max-md:font-semibold max-md:text-ouro-texto" : "text-text-subtle",
            )}
            // O mesmo lugar da tela mostra duas coisas diferentes conforme a aba:
            // na Fila é "desde quando o cliente ESPERA" (a mensagem mais antiga sem
            // resposta — #990), nas outras é "há quanto tempo a conversa mexeu". O
            // rótulo existe só onde a leitura muda.
            title={naFila ? t("Desde quando o cliente espera resposta") : undefined}
          >
            {time}
          </span>
        </div>

        {/* `.conv__last`: a última mensagem, numa linha. */}
        <div className="flex min-w-0 items-center gap-2">
        <p
          className={cn(
            "min-w-0 flex-1 truncate text-[13px] max-md:text-sm",
            // Na aberta, `text-text`: `text-muted` sobre o fundo da aberta no
            // escuro ficava abaixo do AA (selecionada-legivel-no-escuro.test).
            unread > 0 ? "font-medium text-text" : isSelected ? "text-text" : "text-text-muted",
          )}
        >
          {isAi && mostrarAutomatico ? (
            <Robot size={12} weight="duotone" className="mr-1 inline align-[-2px]" aria-hidden />
          ) : null}
          {truncated}
        </p>
        {unread > 0 && (
          // `.conv__last .badge` do protótipo de celular: o verde de 22px ao
          // lado da última mensagem. No computador o número segue na linha de baixo.
          <span className="inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-full bg-ouro px-[7px] text-[12px] font-bold tabular-nums text-accent-foreground md:hidden">
            {unread}
          </span>
        )}
        </div>

        {/* ─── POR QUE ESTA LINHA APARECEU (#1355) ──────────────────────────
            A busca do Inbox casa o TEXTO das mensagens: aqui vai o trecho da
            mensagem que casou, com a palavra em destaque. Vem DEPOIS da prévia
            de propósito: a prévia continua sendo "o que chegou por último", e
            o trecho é "onde o termo está". O rótulo mora na PRÓPRIA linha,
            fora do `line-clamp-2`, para não empurrar o termo para fora. */}
        {conversation.busca_em_mensagem?.trecho ? (
          <>
            <span className="block truncate text-[11px] font-medium text-accent">
              {t("Encontrado numa mensagem anterior")}:
            </span>
            <p
              data-testid={`trecho-da-busca-${conversation.id}`}
              className="line-clamp-2 text-[12px] leading-snug text-text-muted"
            >
              {partesDoTrecho(conversation.busca_em_mensagem.trecho, termoDaBusca).map(
                (parte, indice) =>
                  parte.casa ? (
                    <strong key={indice} className="font-semibold text-text">
                      {parte.texto}
                    </strong>
                  ) : (
                    <span key={indice}>{parte.texto}</span>
                  ),
              )}
            </p>
          </>
        ) : null}

        {/* `.conv__meta`: a pílula de quem está no comando, há quanto tempo o
            cliente espera, a posição na fila, o selo de exemplo e, encostado à
            direita, o número de não lidas. */}
        <div className="mt-[3px] flex min-w-0 items-center gap-1.5" data-testid="meta-da-conversa">
          <span
            data-testid="quem-atende"
            data-quem={STATUS_ENCERRADOS.has(conversation.status) ? "encerrada" : comando.quem}
            title={rotuloDoComando}
            className={cn(
              "inline-flex h-6 max-w-full shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap",
              CLASSE_DA_PILULA[pilula.tom],
            )}
          >
            {/* O sinal do `.who`: o anel para o automático, o ponto cheio
                para quem espera a equipe (como no protótipo). */}
            {pilula.orbita && (
              <span
                aria-hidden
                className={cn(
                  "shrink-0 rounded-full",
                  pilula.tom === "aguardando" ? "size-2 bg-current" : "size-2.5 border-[1.5px] border-current",
                )}
              />
            )}
            <span className="truncate">{pilula.texto}</span>
          </span>
          {mostrarEspera && (
            // O `.conv__wait` do protótipo: na linha da pílula, quebrando em
            // duas linhas curtas quando falta largura ("aguardando / 18 min").
            <span
              // Como no protótipo: quebra em duas linhas curtas quando falta
              // largura ("aguardando / 18 min"), em vez de empurrar o contador.
              className="min-w-0 text-xs leading-tight font-semibold text-error max-md:shrink-0 max-md:font-mono max-md:whitespace-nowrap max-md:text-warning"
              title={waitingLabel(conversation, t, localeDaData, agora)}
            >
              {rotuloCurtoDaEspera(esperaDaConversa(conversation), new Date(), t)}
            </span>
          )}
          {naFila && (
            <span
              className="min-w-0 text-xs leading-tight text-text-muted max-md:hidden"
              aria-label={`${t("Posição")} ${queuePosition} ${t("na fila")}`}
            >
              {queuePosition}
              {localeDaData?.code === "fr" ? (queuePosition === 1 ? "er" : "e") : "º"} {t("na fila")}
            </span>
          )}
          {/* O SELO DO EXEMPLO (`.tag--gold` com a estrela, no protótipo). Fica
              na linha de meta e não entre as etiquetas: um estado que decide se
              a conversa entra na base do agente não pode ser cortado no "+N". */}
          {exemploMarcado && (
            <Badge
              variant="outline"
              data-testid="selo-exemplo-ia"
              title={t("Exemplo para a IA")}
              className="h-[18px] shrink-0 gap-1 border-ouro-linha bg-ouro-fundo px-1.5 text-[10px] font-normal text-ouro-texto"
            >
              {/* Só a estrela, como o `.tag--gold` do protótipo; o nome fica para
                  o leitor de tela e para o passar do mouse. */}
              <Sparkle size={12} weight="fill" aria-hidden />
              <span className="sr-only">{t("Exemplo para a IA")}</span>
            </Badge>
          )}
          {unread > 0 && (
            // O `.badge` do protótipo: cor de alerta, texto `on-status`, à direita.
            <span
              className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-error px-1.5 text-[11px] font-bold tabular-nums text-on-status max-md:hidden"
            >
              {unread}
            </span>
          )}
        </div>

        {c?.is_anonymized && (
          <div className="mt-[3px] flex items-center gap-1">
            <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
              {t("Anonimizado")}
            </Badge>
          </div>
        )}

        {/* O RODAPÉ DO CARTÃO — o desenho "F1 · Duas pontas" que o dono
            escolheu: à ESQUERDA quem é o responsável (a bolinha com as
            iniciais e o nome; sem atendente, a pessoa com "+" e "Sem
            responsável"), à DIREITA o chip do número por onde a conversa
            entrou. O responsável pelo NEGÓCIO (migration 9846), quando é outra
            pessoa, entra como uma segunda bolinha só com as iniciais. */}
        {/* No celular, o `.conv__via` do protótipo `mobile-novo`: "Entrou por"
            e o chip do número à esquerda, a posição na fila à direita. Quem
            atende já está na pílula da linha de cima ("Com Diego"), então a
            bolinha do responsável fica só no computador. */}
        <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 max-md:mt-0.5 max-md:justify-start max-md:gap-1.5" data-testid="rodape-da-conversa">
          {rotuloCanal && (
            <span className="order-1 shrink-0 text-[12.5px] text-text-subtle md:hidden">{t("Entrou por")}</span>
          )}
          <span className="flex min-w-0 items-center gap-1 max-md:order-3">
            <span className="contents max-md:hidden">
              <BolinhaDoResponsavel nome={nomeDoAtendente} testid="responsavel-da-conversa-linha" />
            </span>
            {mostrarResponsavelDoNegocio && (
              <span
                data-testid="responsavel-do-negocio-linha"
                role="img"
                title={t("Responsável pelo negócio: {nome}").replace("{nome}", nomeDoResponsavelDoNegocio!)}
                aria-label={t("Responsável pelo negócio: {nome}").replace("{nome}", nomeDoResponsavelDoNegocio!)}
                className="inline-flex shrink-0"
              >
                <DiscoDoResponsavel nome={nomeDoResponsavelDoNegocio} />
              </span>
            )}
          </span>
          {/* #2383/#5469: a cor vem do ID do canal (`RotuloDoCanal`, a mesma
              por canal em toda tela); o chip trunca com reticências até ~60% da
              linha e o `title` devolve "Entrou por …" inteiro. Em toda linha,
              como o "Entrou por" do protótipo. */}
          {rotuloCanal && (
            <RotuloDoCanal
              canalId={conversation.channel_session_id}
              nome={rotuloCanal}
              title={`${t("Entrou por")} ${rotuloCanal}`}
              testid="canal-da-conversa-linha"
              className="h-5 max-w-[60%] shrink-0 rounded-[5px] px-[7px] text-[11.5px] font-semibold max-md:order-2 max-md:h-[18px] max-md:min-w-0 max-md:shrink max-md:px-1.5 max-md:text-[11px]"
            />
          )}
          {naFila && (
            <span
              aria-label={`${t("Posição")} ${queuePosition} ${t("na fila")}`}
              className="order-4 ml-auto min-w-0 truncate text-[12.5px] whitespace-nowrap text-text-subtle md:hidden"
            >
              {queuePosition}
              {localeDaData?.code === "fr" ? (queuePosition === 1 ? "er" : "e") : "º"} {t("na fila")}
            </span>
          )}
        </div>
      </div>
      </button>
      {/*
        O CONTROLE DE "EXEMPLO PARA A IA" (#3006) fica FORA do botão da linha,
        como a caixa de seleção logo acima e pelo mesmo motivo: controle
        interativo dentro de `<button>` é HTML inválido, e marcar não pode abrir
        a conversa. O gesto de marcar é separado do gesto de abrir.

        Fica sempre visível, e não só no hover: o defeito que esta issue
        conserta é justamente um recurso que ninguém achava. Um ícone que só
        aparece sob o cursor continuaria escondido no celular, onde não há
        hover — e o alvo de toque é maior do que o desenho sugere.

        Desmarcado usa `text-text-muted`, não `text-text-subtle`: é componente
        gráfico e precisa de 3:1 contra o fundo da linha. Medido na prova de
        tela, subtle dava 2,81:1 no escuro (#605e54 sobre #161510). Muted, no
        pior fundo de cada tema (linha selecionada, `bg-accent-soft`): 5,74:1 no
        claro (#5d594f sobre #e4ebe0) e 4,23:1 no escuro (#8e8b7f sobre #272b20).
      */}
      {onAlternarExemplo && (
        <button
          type="button"
          data-testid={`exemplo-ia-${conversation.id}`}
          aria-pressed={exemploMarcado}
          aria-label={rotuloExemplo}
          title={rotuloExemplo}
          onClick={() => onAlternarExemplo(conversation.id, !exemploMarcado)}
          className={cn(
            "mr-1 mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm transition-colors",
            "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent",
            exemploMarcado
              ? "text-accent hover:bg-accent-soft"
              : "text-text-muted hover:bg-surface-elevated hover:text-text",
          )}
        >
          <Sparkle size={14} weight={exemploMarcado ? "fill" : "regular"} aria-hidden />
        </button>
      )}
    </div>
  );
  if (!acoesDoDeslize) return linha;
  return (
    // `.row-wrap` + `.row-actions` do protótipo: as ações moram ATRÁS da linha
    // e aparecem quando ela anda. Só no celular (abaixo de `md`).
    <div
      className="relative overflow-hidden"
      data-deslize={deslize === 0 ? undefined : deslize > 0 ? "direita" : "esquerda"}
    >
      <div className="absolute inset-0 flex justify-between md:hidden" aria-hidden={deslize === 0}>
        <div className="flex">
          {temAssumir && (
            <button
              type="button"
              tabIndex={deslize > 0 ? 0 : -1}
              onClick={agir(acoesDoDeslize.assumir)}
              className="flex w-[84px] flex-col items-center justify-center gap-1 bg-ouro-texto text-[12px] font-semibold text-white"
            >
              <IconeDoMenu nome="hand" className="size-[22px]" />
              {t("Assumir")}
            </button>
          )}
        </div>
        <div className="flex">
          {acoesDoDeslize.lida && (
            <button
              type="button"
              tabIndex={deslize < 0 ? 0 : -1}
              onClick={agir(acoesDoDeslize.lida)}
              className="flex w-[84px] flex-col items-center justify-center gap-1 bg-text-subtle text-[12px] font-semibold text-white"
            >
              <IconeDoMenu nome="checks" className="size-[22px]" />
              {t("Lida")}
            </button>
          )}
          {acoesDoDeslize.arquivar && (
            <button
              type="button"
              tabIndex={deslize < 0 ? 0 : -1}
              onClick={agir(acoesDoDeslize.arquivar)}
              className="flex w-[84px] flex-col items-center justify-center gap-1 bg-cta text-[12px] font-semibold text-white"
            >
              <IconeDoMenu nome="archive" className="size-[22px]" />
              {t("Arquivar")}
            </button>
          )}
        </div>
      </div>
      {linha}
    </div>
  );
}
