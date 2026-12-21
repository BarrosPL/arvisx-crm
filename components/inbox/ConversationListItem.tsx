"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import { useT } from "@/hooks/i18n/useT";
import { Check, Robot, Sparkle } from "@/lib/ui/icons";
import { ChannelLogo } from "@/components/inbox/ChannelLogo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { RotuloDoCanal } from "@/components/channels/RotuloDoCanal";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { useCoresDasEtiquetas } from "@/components/tags/CoresDasEtiquetas";
import { BolinhaDoResponsavel, DiscoDoResponsavel } from "@/components/inbox/BolinhaDoResponsavel";
import {
  comandoDaConversa,
  esperaDaConversa,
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
import { ordenarEtiquetasDaLista } from "@/lib/inbox/etiquetas-da-lista";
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
   * Mostrar POR ONDE a conversa entrou.
   *
   * Só com mais de um número conectado. Com um só, o rótulo seria a mesma
   * palavra em toda linha da lista — ruído que ensina o olho a ignorar a área
   * onde vivem os avisos que importam (bloqueado, tags).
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
}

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
  aguardando: "bg-error-bg text-error-fg",
  comigo: "bg-info-bg text-info-fg",
  neutro: "bg-surface-elevated text-text-muted",
};

/**
 * QUANTAS ETIQUETAS CABEM NA LINHA (#5212).
 *
 * Era 2, e só as do contato. A conversa também tem etiquetas — `conversations.tags`
 * já vem no `SELECT_COLS` do handler desde sempre — e na lista elas eram invisíveis:
 * a marca só aparecia depois de abrir a conversa. O teto sobe para 4 porque a fonte
 * dobrou, não por gosto: a faixa é `flex-wrap` e divide a linha com o selo de exemplo,
 * o atendente, o canal e o bloqueio. O que passa do teto vira `+N` com o `title`
 * listando as que ficaram de fora — o contrato do #3649, que continua de pé.
 * Uma constante só aqui porque a régua é dela, não de um `slice`: quem mudar o teto
 * muda um número, não caça dois literais `2` soltos na função.
 */
const LIMITE_DE_TAGS_NA_LISTA = 4;
/**
 * QUANTAS ETIQUETAS CABEM NO CARTÃO DO CELULAR (#5589).
 *
 * Abaixo do `md` o cartão divide 414 px com avatar, nome, hora e prévia — as
 * quatro etiquetas do computador quebravam a faixa em duas linhas em boa parte
 * dos cartões, e a linha inteira crescia. Duas devolvem a altura sem perder o
 * funil: o resto continua no `+N`, com o nome das escondidas no `title`.
 *
 * O teto do computador NÃO muda (`LIMITE_DE_TAGS_NA_LISTA`, #5212): a regra é
 * `max-md:` na classe, não um `slice` menor para todo mundo.
 */
const LIMITE_DE_TAGS_NO_CELULAR = 2;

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
): string {
  // O texto mora em `rotuloDaEspera`, ao lado da régua (`esperaDaConversa`):
  // enquanto ele era escrito aqui, privado, a pílula só podia ser provada
  // renderizando a linha inteira — e a #990 ficou sem teste vermelho por isso.
  return rotuloDaEspera(esperaDaConversa(conversation), new Date(), t, locale);
}

export function ConversationListItem({
  conversation,
  isSelected,
  onSelect,
  ocultarPrevia = false,
  queuePosition,
  mostrarCanal,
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
}: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const c = conversation.contacts ?? null;
  const displayName = rotuloParaAEquipe(c, t);
  const phoneFallback = c?.phone_number ? phoneForDisplay(c.phone_number) : "??";
  /**
   * A ORDEM É A DA ISSUE (#5212, item 2): as etiquetas COM cor vêm antes das
   * sem cor. O teto de 4 (#5214) transforma ordem em ESCOLHA do que aparece —
   * sem ela, uma etiqueta que a empresa marcou como importante caía no `+N`
   * atrás de três sem cor. A cor vem do MESMO mapa do chip (`useCoresDasEtiquetas`,
   * uma leitura por tela no `layout`), e a régua mora em
   * `lib/inbox/etiquetas-da-lista.ts` porque ela é do produto, não da linha.
   */
  const coresDasEtiquetas = useCoresDasEtiquetas();
  const tags = ordenarEtiquetasDaLista(
    [...new Set([...(c?.tags ?? []), ...(conversation.tags ?? [])])],
    coresDasEtiquetas,
  );
  const visibleTags = tags.slice(0, LIMITE_DE_TAGS_NA_LISTA);
  const hiddenTags = tags.slice(LIMITE_DE_TAGS_NA_LISTA);
  const overflow = tags.length - visibleTags.length;
  // O celular tem teto próprio (#5589): as duas primeiras ficam, o resto vira
  // "+N" — e o `+N` do computador continua contando a partir de 4.
  const overflowNoCelular = Math.max(0, tags.length - LIMITE_DE_TAGS_NO_CELULAR);
  const tagsEscondidasNoCelular = tags.slice(LIMITE_DE_TAGS_NO_CELULAR);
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
  const time = relativeTime(horaDaOrdem, localeDaData);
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

  const temEtiquetas = visibleTags.length > 0 || Boolean(c?.is_anonymized);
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

  return (
    <div
      className={cn(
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
            "flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-[opacity,background-color]",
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
        <Avatar className="h-9 w-9">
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
            className="bg-surface-elevated font-display text-[13px] font-semibold text-text-muted"
            style={estiloDoAvatar(c?.is_anonymized ? null : c?.id)}
          >
            {initials(displayName, phoneFallback)}
          </AvatarFallback>
        </Avatar>
        <ChannelLogo
          channel={canal}
          size={13}
          className="absolute -right-1 -bottom-1 h-[18px] w-[18px] rounded-full bg-surface ring-2 ring-surface"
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
                "truncate text-sm",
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
              unread > 0 ? "text-text" : "text-text-subtle",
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
        <p
          className={cn(
            "min-w-0 truncate text-[13px]",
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
        <div className="mt-[3px] flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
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
            <span className="text-xs font-semibold text-error">
              {waitingLabel(conversation, t, localeDaData)}
            </span>
          )}
          {naFila && (
            <span
              className="text-xs text-text-muted"
              aria-label={`${t("Posição")} ${queuePosition} ${t("na fila")}`}
            >
              {queuePosition}º {t("na fila")}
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
              className="h-[18px] gap-1 border-ouro-linha bg-ouro-fundo px-1.5 text-[10px] font-normal text-ouro-texto"
            >
              <Sparkle size={10} weight="fill" aria-hidden />
              {t("Exemplo para a IA")}
            </Badge>
          )}
          {unread > 0 && (
            // O `.badge` do protótipo: cor de alerta, texto `on-status`, à direita.
            <span
              className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-error px-1.5 text-[11px] font-bold tabular-nums text-on-status"
            >
              {unread}
            </span>
          )}
        </div>

        {temEtiquetas && (
          <div className="mt-[3px] flex flex-wrap items-center gap-1">
            {/* #5364: a etiqueta tem teto de largura — `min-w-0` + `max-w` +
                `truncate`. Sem ele, um nome comprido quebrava dentro do chip de
                altura fixa (`h-4`) e vazava por cima do vizinho. `inline-block`
                no lugar do `inline-flex` do Badge: num container flex,
                `text-overflow: ellipsis` não desenha as reticências. O `title`
                devolve o nome inteiro para quem passa o mouse. */}
            {(visibleTags.length > 0 || overflow > 0) && (
              <div
                data-testid="faixa-de-etiquetas"
                // A faixa de ETIQUETAS tem o próprio contêiner: o `nowrap` do
                // celular (#5589) não pode esconder o selo de anonimizado.
                className="flex min-w-0 flex-wrap items-center gap-1 max-md:flex-nowrap max-md:overflow-hidden"
              >
                {visibleTags.map((tag, indice) => (
                  <ChipDeEtiqueta
                    key={tag}
                    tag={tag}
                    title={tag}
                    className={cn(
                      "h-4 min-w-0 max-w-[9rem] inline-block truncate px-1.5 text-[10px] leading-none",
                      // Do terceiro em diante some no celular: o `+N` abaixo é
                      // quem devolve os nomes.
                      indice >= LIMITE_DE_TAGS_NO_CELULAR && "max-md:hidden",
                    )}
                  />
                ))}
                {overflow > 0 && (
                  <span
                    data-testid="tags-a-mais"
                    className="max-md:hidden text-[10px] text-text-muted"
                    title={hiddenTags.join(", ")}
                  >
                    +{overflow}
                  </span>
                )}
                {overflowNoCelular > 0 && (
                  <span
                    data-testid="tags-a-mais-no-celular"
                    className="md:hidden text-[10px] text-text-muted"
                    title={tagsEscondidasNoCelular.join(", ")}
                  >
                    +{overflowNoCelular}
                  </span>
                )}
              </div>
            )}
            {c?.is_anonymized && (
              <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                {t("Anonimizado")}
              </Badge>
            )}
          </div>
        )}

        {/* O RODAPÉ DO CARTÃO — o desenho "F1 · Duas pontas" que o dono
            escolheu: à ESQUERDA quem é o responsável (a bolinha com as
            iniciais e o nome; sem atendente, a pessoa com "+" e "Sem
            responsável"), à DIREITA o chip do número por onde a conversa
            entrou. O responsável pelo NEGÓCIO (migration 9846), quando é outra
            pessoa, entra como uma segunda bolinha só com as iniciais. */}
        <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2" data-testid="rodape-da-conversa">
          <span className="flex min-w-0 items-center gap-1">
            <BolinhaDoResponsavel nome={nomeDoAtendente} testid="responsavel-da-conversa-linha" />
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
              linha e o `title` devolve "Entrou por …" inteiro. Só com mais de
              um número conectado (`mostrarCanal`): com um só, seria a mesma
              palavra em toda linha. */}
          {mostrarCanal && rotuloCanal && (
            <RotuloDoCanal
              canalId={conversation.channel_session_id}
              nome={rotuloCanal}
              title={`${t("Entrou por")} ${rotuloCanal}`}
              testid="canal-da-conversa-linha"
              className="h-5 max-w-[60%] shrink-0 rounded-[5px] px-[7px] text-[11.5px] font-semibold"
            />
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
}
