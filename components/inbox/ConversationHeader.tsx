"use client";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { VagaDoAssistente } from "@/components/assistente-gerencial/VagaDoAssistente";
import { useT } from "@/hooks/i18n/useT";
import Link from "next/link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RotuloDoCanal } from "@/components/channels/RotuloDoCanal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { JanelaSelo } from "@/components/inbox/JanelaSelo";
import { ChannelLogo } from "@/components/inbox/ChannelLogo";
import {
  MagnifyingGlass,
  DotsThree,
  Pause,
  Archive,
  EyeSlash,
  UserCircle,
  UsersThree,
  Robot,
  Check,
  DownloadSimple,
  CalendarCheck,
  CalendarPlus,
  SignOut,
  ArrowsClockwise,
  ArrowBendUpRight,
  CheckCircle,
  HandPalm,
  Sparkle,
  Phone,
  Kanban,
  EnvelopeSimple,
  Keyboard,
  CaretLeft,
} from "@/lib/ui/icons";
import { useVoiceCall } from "@/components/voice/VoiceCallContext";
import { useVoiceSessionStatus } from "@/hooks/voice/useVoiceSessionStatus";
import { useMarcarComoExemplo } from "@/hooks/inbox/useMarcarComoExemplo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useTelaDeCelular } from "@/lib/ui/tela-larga";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { NovaTarefaDaConversa } from "@/components/inbox/NovaTarefaDaConversa";
import { useClaimConversation } from "@/hooks/inbox/useClaimConversation";
import { useReleaseConversation } from "@/hooks/inbox/useReleaseConversation";
import {
  useMarkPersonalContact,
  useUnmarkPersonalContact,
} from "@/hooks/contacts/usePersonalContact";
import { ROLE_RANK } from "@/lib/auth/types";
import {
  useArchiveConversation,
  useCloseConversation,
  useReopenConversation,
} from "@/hooks/inbox/useCloseConversation";
import { useResumeAiAttendance } from "@/hooks/inbox/useResumeAiAttendance";
import { usePauseAiAttendance } from "@/hooks/inbox/usePauseAiAttendance";
import { useIaComDono } from "@/hooks/inbox/useIaComDono";
import { useAutomaticoAtivo } from "@/hooks/ai/useAutomaticoAtivo";
import { BolinhaDoResponsavel } from "@/components/inbox/BolinhaDoResponsavel";
import { EtiquetasNoCabecalho } from "@/components/inbox/EtiquetasNoCabecalho";
import { FaixaDaCarteira } from "@/components/inbox/FaixaDaCarteira";
import {
  comandoDaConversa,
  duracaoCurtaDaEspera,
  esperaDaConversa,
  ROTULO_DO_MOTIVO,
} from "@/lib/inbox/comando-da-conversa";
import { ReassignDialog } from "@/components/inbox/ReassignDialog";
import { SnoozeButton } from "@/components/inbox/SnoozeButton";
import { DialogoDeConvite, ParticipantesDaConversa } from "@/components/inbox/ParticipantesDaConversa";
import { DialogoMoverParaFila, ItemMoverParaFila, podeMoverParaFila } from "@/components/inbox/MoverParaFila";
import { DialButton } from "@/components/voice/DialButton";
import { VideoCallButton } from "@/components/inbox/VideoCallButton";
import { ItemReservarServico, ReservarServicoNaConversa } from "@/components/agenda/ReservarServicoNaConversa";
import { motivoDoContato } from "@/lib/inbox/motivo-do-envio-bloqueado";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { useEnderecoDaResposta } from "@/hooks/inbox/useEnderecoDaResposta";
import { rotuloDoCanalDaConversa } from "@/lib/channels/estado";
import { conversaSemMensagemDireta } from "@/lib/inbox/travas-do-composer";

interface Props {
  conversation: ConversationWithContact;
  /**
   * A busca DENTRO da conversa (#1793): abre um campo que filtra só as
   * mensagens já carregadas. O ref devolve o foco a este botão quando o campo
   * fecha — senão o Esc largava o foco no `body`.
   */
  onBuscar?: () => void;
  buscaAberta?: boolean;
  botaoBuscaRef?: RefObject<HTMLButtonElement | null>;
  /** Seleciona outra conversa no Inbox — a aba Número do Transferir abre a do outro número. */
  onAbrirConversa?: (id: string) => void;
  /**
   * ABRE A FICHA DO CONTATO NA GAVETA (#4822).
   *
   * Opcional de propósito: o dono da gaveta é o `InboxLayout` (o estado e o
   * `CRMSidePanel` moram lá) e este cabeçalho só desenha a porta. Sem a prop o
   * botão não nasce — é o que mantém intactas as telas e os testes que montam o
   * cabeçalho sem ficha. Recebe o botão que abriu, para o foco voltar a ele.
   */
  onAbrirFicha?: (porta: HTMLElement) => void;
  /** Se a gaveta está aberta — vira o `aria-expanded` da porta. */
  fichaAberta?: boolean;
  /** "Marcar como não lida" do ⋯ (protótipo `convMenu`): o mesmo gesto do menu da linha. */
  onMarcarNaoLida?: (id: string) => void;
  /** "Atalhos de teclado" do ⋯: abre a mesma ajuda do atalho "?". */
  onAtalhos?: () => void;
  /**
   * VOLTAR PARA A LISTA, no celular (`.chat__head` do protótipo `mobile-novo`):
   * a seta à esquerda do cabeçalho. Só abaixo do `md`, onde a lista e a
   * conversa não cabem juntas; no computador o botão não aparece.
   */
  onVoltar?: () => void;
  /**
   * O instante da tela (#6512), vindo do layout: o selo da janela de 24h e o
   * botão de vídeo dizem "fechada há…" a partir dele, para o primeiro render
   * bater com o HTML do servidor. Ausente = relógio local (teste isolado).
   */
  agora?: Date;
}

/**
 * O CHIP NOMEIA CICLO DE VIDA, NÃO COMANDO.
 *
 * Ele afirmava quem manda — "Automático atendendo", "Aguardando atendente" — a
 * 20px de um selo que responde a MESMA pergunta por outra fonte, e as duas se
 * contradiziam na tela: `conversations.status` não acompanha silêncio, trava de
 * contato nem atribuição, e o motor nunca o lê. Medido em 2026-08-30 num print
 * do dono: "Aguardando atendente" e "Automático" no mesmo cabeçalho.
 *
 * Quem responde "quem manda" é a linha do responsável, que vem de `comandoDaConversa`.
 * Aqui fica só o que o status realmente sabe: o episódio está aberto ou acabou.
 *
 * Cobre os SETE valores do CHECK de propósito — o call site é
 * `t(STATUS_LABEL[status] ?? status)`, e um buraco imprime o token cru em inglês
 * no rosto do atendente. Vigiado pelo invariante de espelho.
 */
const STATUS_LABEL: Record<string, string> = {
  open: "Aberta",
  pending: "Aberta",
  claimed: "Aberta",
  ai_handling: "Aberta",
  resolved: "Resolvida",
  closed: "Fechada",
  archived: "Arquivada",
};

/**
 * A porta "Ver dados de …" (`.chat__who`). Desde as etiquetas ao lado do nome
 * (21/12/2026) ela é SÓ o nome (e o avatar, como atalho de mouse): os chips têm
 * botões próprios, e botão dentro de botão não existe. O nome trunca com
 * reticências e nunca some.
 */
const PORTA_DA_IDENTIDADE =
  "flex min-w-12 shrink items-center rounded-sm text-left max-md:min-h-11 text-inherit no-underline hover:underline hover:decoration-border-strong hover:underline-offset-[3px] focus-visible:outline-2 focus-visible:outline-offset-1";
const PORTA_DO_AVATAR = "relative shrink-0 rounded-full";
/** Os quatro atalhos do topo da folha do celular (`.opt-grid` + `.tile` do protótipo). */
const CLASSE_DO_LADRILHO =
  "flex min-w-0 flex-col items-center gap-1.5 rounded-[12px] px-0.5 py-1.5 text-center text-[12.5px] leading-tight font-medium text-foreground focus:bg-surface-elevated";
const CLASSE_DO_ICONE_DO_LADRILHO =
  "grid size-[52px] place-items-center rounded-[14px] bg-surface-elevated text-text-muted";

/** Iniciais do avatar — a mesma regra da linha da lista. */
function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return (partes[0] ?? "").slice(0, 2).toUpperCase();
  return ((partes[0]?.[0] ?? "") + (partes[partes.length - 1]?.[0] ?? "")).toUpperCase();
}

/**
 * Ícone do cabeçalho com a dica do protótipo (`.tip`): o nome acessível do
 * controle é o mesmo texto da dica, e a dica aparece no hover E no foco.
 */
function IconeComDica({ dica, className, children }: { dica: string; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex", className)}>
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>{children}</TooltipTrigger>
          <TooltipContent side="bottom">{dica}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </span>
  );
}

/**
 * LIGAR (o telefone do `.chat__head` do protótipo). Com voz pareada na
 * organização, a chamada sai pelo navegador (`startCall`, o mesmo gesto do
 * "Chamar" do ⋯); sem voz, o `tel:` do telefone da ficha, que o computador
 * entrega ao discador do sistema. Sem telefone na ficha, o ícone fica à vista e
 * desligado, com a dica dizendo por quê.
 */
function IconeLigar({ contactId, telefone }: { contactId: string; telefone: string | null }) {
  const t = useT();
  const { data: voz } = useVoiceSessionStatus();
  const vozPronta = Boolean(voz?.configured && voz.paired && telefone);
  const dica = telefone ? t("Ligar para o contato") : t("Este contato não tem telefone salvo.");
  return (
    // No celular o telefone fica no cabeçalho (`.chat__head` do protótipo
    // `mobile-novo`: voltar, quem, telefone e "…").
    <IconeComDica dica={dica}>
      {vozPronta ? (
        <BotaoLigarPeloNavegador contactId={contactId} />
      ) : telefone ? (
        <Button asChild size="icon" variant="ghost" data-testid="acao-ligar">
          <a
            href={`tel:+${telefone.replace(/\D/g, "")}`}
            aria-label={t("Ligar para o contato")}
            title={t("Liga para o telefone deste contato pelo aparelho.")}
          >
            <Phone size={20} aria-hidden />
          </a>
        </Button>
      ) : (
        <Button
          size="icon"
          variant="ghost"
          aria-label={t("Ligar para o contato")}
          title={t("Este contato não tem telefone salvo.")}
          data-testid="acao-ligar"
          aria-disabled
          className="opacity-50"
        >
          <Phone size={20} aria-hidden />
        </Button>
      )}
    </IconeComDica>
  );
}

/** Só existe com voz pareada: é aí que o `VoiceCallProvider` responde por ela. */
function BotaoLigarPeloNavegador({ contactId, ...resto }: { contactId: string }) {
  const t = useT();
  const { call, startCall } = useVoiceCall();
  const emLigacao = !!call && call.status !== "ended";
  return (
    <Button
      {...resto}
      size="icon"
      variant="ghost"
      aria-label={t("Ligar para o contato")}
      data-testid="acao-ligar"
      disabled={emLigacao}
      title={t("Liga para o telefone deste contato pelo navegador.")}
      onClick={() => void startCall(contactId)}
    >
      <Phone size={20} aria-hidden />
    </Button>
  );
}

/**
 * ABRIR LEAD (o funil do `.chat__head`): link para `/app/contacts/[id]/lead-aberto`,
 * que resolve no clique o negócio aberto do contato e leva ao quadro dele (sem
 * negócio aberto, à ficha). O cabeçalho não lê o negócio a cada conversa.
 */
function IconeAbrirLead({ contactId }: { contactId: string }) {
  const t = useT();
  return (
    <IconeComDica dica={t("Abrir lead")} className="max-md:hidden">
      <Button asChild size="icon" variant="ghost" data-testid="acao-abrir-lead">
        <Link
          href={`/app/contacts/${contactId}/lead-aberto`}
          aria-label={t("Abrir lead")}
          title={t("Abre o negócio aberto deste contato no funil.")}
        >
          <Kanban size={20} aria-hidden />
        </Link>
      </Button>
    </IconeComDica>
  );
}

/**
 * AS DUAS CERCADAS DO ATALHO DA BUSCA (#5978, item 2).
 *
 * `Ctrl+F`/`Cmd+F` é o gesto que a pessoa TENTA para buscar dentro da conversa,
 * e o que ele abria era o "localizar" do navegador — que só alcança o que está
 * pintado na tela e ignora as mensagens que o fio ainda não carregou. O atalho
 * faz o MESMO que o clique na lupa; o que estas duas funções garantem é que ele
 * não atropele nada que já existia:
 *
 *   1. **Campo de texto focado não é sequestrado.** Quem está escrevendo (ou
 *      corrigindo o termo da busca) pode querer o localizar do navegador, e
 *      trocar o gesto por um campo que filtra mensagens seria uma armadilha
 *      muda — o texto digitado iria para outro lugar.
 *   2. **Diálogo aberto não é atravessado.** Fechar/Arquivar, o convite e a
 *      reserva são modais: abrir a busca POR BAIXO deles deixaria a pessoa
 *      digitando num campo que ela não vê. O Radix só monta o conteúdo do
 *      diálogo com ele aberto, então a pergunta ao documento basta.
 */
function focoEstaEmCampoDeTexto(): boolean {
  const alvo = document.activeElement;
  if (!(alvo instanceof HTMLElement)) return false;
  if (alvo.isContentEditable) return true;
  return alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT";
}

function haDialogoAberto(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;
}

export function ConversationHeader({
  conversation,
  onAbrirConversa,
  onBuscar,
  buscaAberta,
  botaoBuscaRef,
  onAbrirFicha,
  fichaAberta,
  onMarcarNaoLida,
  onAtalhos,
  onVoltar,
  agora,
}: Props) {
  const t = useT();
  // Peças que só existem no celular e repetiriam texto ou nome acessível do
  // computador (o selo "Aberta" ao lado do nome, a linha das etiquetas, as
  // sub-linhas da folha de ações). Fora do celular (e no jsdom) é `false`.
  const celular = useTelaDeCelular();
  /**
   * A sub-linha de cada opção da folha "Ações da conversa" no celular (`.opt
   * small` do protótipo `mobile-novo`): o MESMO texto da guia (`title`) do
   * computador, à vista embaixo do rótulo. `aria-hidden` porque a guia já é
   * a descrição; o nome acessível do item continua sendo só o rótulo.
   */
  const comDica = (rotulo: ReactNode, dica?: string): ReactNode =>
    celular && dica ? (
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{rotulo}</span>
        <small aria-hidden className="text-[13px] leading-snug font-normal text-text-muted">
          {dica}
        </small>
      </span>
    ) : (
      rotulo
    );
  /** O título de grupo da folha (`.sheet__group`): só no celular. */
  const grupoDaFolha = (titulo: string) =>
    celular ? (
      <DropdownMenuLabel className="px-2 pt-3 pb-1 font-mono text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">
        {titulo}
      </DropdownMenuLabel>
    ) : null;
  const { alternar: alternarExemplo } = useMarcarComoExemplo();
  const exemploMarcado = Boolean(conversation.usable_for_rag);
  const { user, activeOrg } = useAuth();
  const claim = useClaimConversation();
  const release = useReleaseConversation();
  const close = useCloseConversation();
  const reopen = useReopenConversation();
  const arquivar = useArchiveConversation();
  const retomar = useResumeAiAttendance();
  const pausar = usePauseAiAttendance();
  const iaComDono = useIaComDono();
  // "Existe automático nesta org?" — sem isto o selo afirmava que o robô estava
  // atendendo em instalação que nunca configurou agente nenhum.
  const automaticoDaOrg = useAutomaticoAtivo();
  const [reassignOpen, setReassignOpen] = useState(false);
  const [confirmFecharOpen, setConfirmFecharOpen] = useState(false);
  /**
   * A ESCOLHA AO FECHAR (#3313, item 1), e ela começa MARCADA em "devolver".
   *
   * O padrão não é preferência de produto: é o desfecho que a operação espera
   * ao fechar. Medido na issue — a equipe fechava conversas achando que a trava
   * de humano tinha ido embora com elas, e a próxima mensagem daquele cliente,
   * dias depois, ficava sem resposta da IA. "Manter com a equipe" continua a um
   * clique e é relembrado a cada abertura do diálogo (quem escolheu manter na
   * conversa anterior não deve ver a escolha já virada na seguinte).
   */
  const [devolverAoFechar, setDevolverAoFechar] = useState(true);
  const [confirmArquivarOpen, setConfirmArquivarOpen] = useState(false);
  const [confirmPessoalOpen, setConfirmPessoalOpen] = useState(false);
  // O diálogo do convite é do CABEÇALHO, não do item do menu (#3003): um
  // `dialog` modal dentro de um `menu` modal deixa a página inteira aria-hidden
  // enquanto o menu está aberto, e o que vem depois do convite — o avatar de
  // quem entrou, por exemplo — fica invisível para leitores de tela e para o
  // e2e. Aqui o item só levanta a bandeira e o menu fecha como qualquer outro.
  const [conviteAberto, setConviteAberto] = useState(false);
  // A folha de reserva segue o MESMO desenho do convite: o item do ⋯ só levanta
  // a bandeira, a folha mora fora do menu e o menu fecha como qualquer outro.
  const [reservaAberta, setReservaAberta] = useState(false);
  // A FILA (#3876): o item do ⋯ só levanta a bandeira — o diálogo mora fora do
  // menu, pelo mesmo motivo do convite acima.
  const [filaAberta, setFilaAberta] = useState(false);
  const [tarefaAberta, setTarefaAberta] = useState(false);

  const c = conversation.contacts ?? null;
  const podeCriarTarefa = Boolean(
    (user?.is_platform_admin && !user?.support) ||
      (activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent),
  );
  /**
   * A TRAVA DE HUMANO MORA NO CONTATO, não na conversa — e é por isso que
   * fechar a conversa não a solta. Enquanto `force_human` for `true`, os três
   * guards do motor (`skip("force_human")`, `isLeadInHandoff`, `before-send`)
   * continuam vetando a IA. Sem esta leitura, a escolha do fechamento apareceria
   * em conversa nenhuma (ou em todas, que é pior: perguntaria sobre uma trava
   * que não existe).
   */
  const contatoTravadoComEquipe = c?.force_human === true;
  const displayName = rotuloParaAEquipe(c, t);
  // A linha do nome e o próprio nome: as etiquetas medem os dois para ceder
  // chips antes de o nome ficar ilegível (o nome nunca some, nem em 1280
  // com o painel do contato aberto).
  const linhaDoNomeRef = useRef<HTMLSpanElement | null>(null);
  const nomeRef = useRef<HTMLElement | null>(null);
  const linhaDasEtiquetasRef = useRef<HTMLDivElement | null>(null);
  /**
   * POR ONDE ESTA CONVERSA ENTROU — o mesmo rótulo da lista e da tela de
   * canais (#2383). `null` quando não há canal, e aí o badge não existe.
   */
  const rotuloCanal = rotuloDoCanalDaConversa(conversation.channel_sessions, t);
  const phone = c?.phone_number ? phoneForDisplay(c.phone_number) : null;
  const status = conversation.status;
  const isMineAssigned = conversation.assigned_to_user_id === user.id;
  const isOpen = status === "open" || conversation.assigned_to_user_id == null;
  /**
   * "ASSUMIR" NÃO SE OFERECE A QUEM JÁ É O DONO (#3003).
   *
   * A condição era `isOpen`, e com a conversa JÁ assumida por mim ela é
   * verdadeira (status `open`) — então o cabeçalho desenhava "Assumir" e
   * "Liberar" lado a lado, dois botões para o mesmo slot, sendo o primeiro um
   * no-op: `fn_conversation_assign` com `expected_assignee` igual ao dono não
   * muda nada. É exatamente a pergunta da issue ("o que acontece se eu clicar
   * aqui?") respondida com "nada".
   *
   * O #3012 continua de pé e é o que a condição preserva: com a conversa SEM
   * dono o botão existe (é a saída da trava do compositor), e com ela assumida
   * por OUTRA pessoa também (é o gesto de reatribuir). O que sai é só o botão
   * que não faz nada.
   */
  //
  // E a conversa de OUTRA pessoa chega aqui com status `claimed` — é o que a
  // própria `fn_conversation_assign` grava ao assumir —, não `open`. Com só
  // `isOpen`, o "gesto de reatribuir" descrito acima nunca aparecia: o vendedor
  // não conseguia pegar a conversa que estava com a recepção, e "Transferir
  // para…" tira quem clica da lista (é para passar a OUTRA pessoa). A rota
  // `claim` já aceita esse caso pelo `expected_assignee`; faltava o botão.
  const deOutraPessoa =
    conversation.assigned_to_user_id != null &&
    !isMineAssigned &&
    !["closed", "archived", "resolved"].includes(status);
  const podeAssumir = (isOpen || deOutraPessoa) && !isMineAssigned;

  // Marcar/desmarcar pessoal (spec 21, etapa 15 — botão no cabeçalho).
  //
  // GERENTE pode (spec decisão 1, D3): pessoal é decisão operacional — esconder
  // uma conversa da operação. Desbloquear exige ADMIN porque reabre um canal
  // que o cliente fechou (direito do titular, LGPD): dois gestos parecidos,
  // dois gates diferentes, cada um com seu motivo.
  //
  // Os hooks ficam AQUI, antes de qualquer early return (a ordem dos hooks não
  // pode mudar entre renderizações); com contato ausente o id vazio nunca
  // dispara porque o botão nem é desenhado.
  const ehPessoal = c?.is_personal === true;
  const podeMarcarPessoal =
    (user.is_platform_admin && !user.support) ||
    (activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager);
  /**
   * ATENDIMENTO CONJUNTO (#2542): quem pode CONVIDAR é o dono da conversa ou um
   * gestor+ — exatamente o gate da rota. A tela não oferece o que a rota recusa:
   * um botão que devolve 403 é pior que um botão que não existe, porque a pessoa
   * descobre o limite depois de escolher o colega na lista. Não é gate de
   * SEGURANÇA (esse mora na rota, que revalida papel e organização): é o mesmo
   * desenho de `podeMarcarPessoal`, que também espelha a régua do servidor.
   */
  const podeConvidar =
    isMineAssigned ||
    (user.is_platform_admin && !user.support) ||
    (activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager);
  // Reservar exige papel de atendente (o mesmo gate da rota); grupo não é pessoa.
  const podeReservar =
    !conversation.is_group && !!c?.id && activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent;
  /**
   * EXPORTAR CONVERSA (#1982, F1) — o MESMO gate da rota, e nada além dele.
   *
   * `app/api/v1/conversations/[id]/export/route.ts` abre com
   * `requireRole("agent")` e ainda dá passagem ao admin de plataforma
   * (`full`), exatamente como as demais rotas de `conversations/[id]`. Repetir
   * a régua aqui é o desenho que este componente já declarou: não oferecer o
   * que a rota recusa — um `viewer` que clica e recebe 403 num download
   * descobre o limite DEPOIS de pedir o arquivo. É a mesma comparação de
   * `ChatThread` (`podeEnviar`, :112), sem hook novo e sem `usePermission`.
   */
  const podeExportar =
    (user.is_platform_admin && !user.support) ||
    (activeOrg != null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);
  const marcarPessoal = useMarkPersonalContact(c?.id ?? "");
  const desmarcarPessoal = useUnmarkPersonalContact(c?.id ?? "");

  // Para qual número a resposta sai (Spec 31, B2). Fica ANTES do retorno de
  // leitura-só, porque a ordem dos hooks não pode mudar entre renderizações.
  const enderecoDaResposta = useEnderecoDaResposta(conversation.id, conversation.last_inbound_at ?? null);
  const endereco = enderecoDaResposta.data?.data ?? null;
  // A rota já escolhe entre o número da última recebida e o principal; sem a
  // resposta dela (carregando ou erro), o principal da ficha.
  const numeroDaResposta = conversation.is_group
    ? null
    : (endereco?.phone_number ?? conversation.contacts?.phone_number ?? null);

  /**
   * O ATALHO DA BUSCA (#5978, item 2) — o mesmo `onBuscar` que a lupa chama.
   *
   * A lupa existia desde a #1793 e passava despercebida: um membro só a achou
   * dois meses depois (relato da comunidade). O atalho é a porta que ele tentou
   * primeiro, e é o que o `title` do botão passa a anunciar.
   *
   * Sem `onBuscar` — cabeçalho montado por tela que não tem busca — não existe
   * atalho. Em leitura-só também não: ali a lupa nem é desenhada, e um atalho
   * que abre um campo invisível seria pior que nenhum.
   *
   * Com a busca JÁ aberta o atalho não a fecha: `Ctrl+F` é gesto de ABRIR, e
   * quem fecha é a lupa (o X) e o Esc. O `preventDefault` continua, para o
   * "localizar" do navegador não abrir por cima do campo nenhum.
   */
  const leituraSo = user.support?.access_mode === "support_readonly";
  useEffect(() => {
    if (!onBuscar || leituraSo) return;
    const abrir = onBuscar;
    function aoTeclar(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "f") return;
      if (focoEstaEmCampoDeTexto() || haDialogoAberto()) return;
      event.preventDefault();
      if (buscaAberta) return;
      abrir();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onBuscar, buscaAberta, leituraSo]);

  /**
   * QUEM MANDA, uma pergunta com uma resposta.
   *
   * Este bloco era três leituras parciais. O selo e o botão de volta liam duas
   * travas (`bot_silenced_until || force_human`); a linha da lista lia uma, por
   * COR; o painel não lia nenhuma. Desde a 0173 há uma quarta situação —
   * "alguém assumiu" — e continuar somando condições à mão aqui é como as três
   * leituras divergiram em primeiro lugar. A regra mora em `lib/inbox`,
   * espelhando os gates que o MOTOR lê, e esta tela só a consome.
   */
  const fatosDoComando = {
    status,
    assigned_to_user_id: conversation.assigned_to_user_id,
    assigned_to_user_name: conversation.assigned_to_user_name ?? null,
    assignee_kind: conversation.assignee_kind ?? null,
    bot_silenced_until: conversation.bot_silenced_until ?? null,
    last_handoff_reason: conversation.last_handoff_reason ?? null,
    force_human: c?.force_human ?? null,
    is_blocked: conversation.contacts?.is_blocked ?? null,
    is_group: conversation.is_group ?? false,
    automaticoDaOrg: automaticoDaOrg.data,
    // O fato por NÚMERO (#4012): o mesmo que o banco já usou para rebaixar
    // `comando_da_conversa` a `aguardando`. Ausente = cache anterior, e a
    // regra cai no comportamento org-wide de antes.
    automaticoDaConversa: conversation.automatico_da_conversa ?? undefined,
  };
  const { comando, automaticoAtivo, travaVigente, motivo } = comandoDaConversa(fatosDoComando);
  /**
   * O QUE "LIBERAR" FAZ DEPENDE DO ESTADO, e a guia do botão (#3003) não pode
   * prometer o automático de volta quando ele não volta.
   *
   * `fn_conversation_assign` com dono `null` deixa a conversa aberta e sem dono,
   * mas só limpa `bot_silenced_until` quando NÃO houve escalação
   * (`last_handoff_at is null`). Depois de uma escalação, com o contato travado
   * (`force_human`), descadastrado, em grupo ou numa org sem automático, a
   * conversa cai na fila esperando gente. A pergunta é a mesma regra de quem
   * manda, aplicada ao estado que a RPC vai gravar.
   */
  const liberarDevolveAoAutomatico =
    comandoDaConversa({
      ...fatosDoComando,
      status: "open",
      assigned_to_user_id: null,
      assigned_to_user_name: null,
      assignee_kind: null,
      bot_silenced_until: conversation.last_handoff_at ? fatosDoComando.bot_silenced_until : null,
    }).comando.quem === "automatico";

  const encerrada = status === "closed" || status === "archived" || status === "resolved";
  /**
   * A VOLTA aparece sempre que há algo a devolver — inclusive em conversa
   * ENCERRADA. Antes ela era condicionada a `status !== "closed"`, e o resultado
   * era um beco sem saída medido: atendente assume, fecha, sai de férias; a
   * conversa fica com o automático parado e, para qualquer colega, sem NENHUMA
   * porta — "Liberar" só existe para o próprio dono e a rota recusa quem não é.
   * `devolverAtendimentoAoAgente` funciona nesse estado (o status fechado está na
   * lista de reativáveis), então esconder o botão escondia uma ação que existe.
   *
   * A condição é `travaVigente`, e NÃO `!automaticoAtivo`: conversa encerrada tem
   * o automático inativo sem ter trava nenhuma, e sair do segundo faria o botão
   * aparecer em toda conversa fechada — clicá-lo REABRIRIA uma conversa que
   * ninguém pediu para reabrir. Oferecer uma ação que não deveria acontecer é
   * pior que não oferecer nenhuma.
   */
  // Conversa sem mensagem direta (comentário do YouTube) não volta ao
  // automático: a IA não tem por onde responder ali.
  const podeDevolver = travaVigente && !conversaSemMensagemDireta(conversation);
  /**
   * PAUSAR só aparece quando pausar é um gesto DIFERENTE de assumir.
   *
   * Desde a 0173 "Assumir" já cala o automático (a RPC grava o silêncio). Numa
   * conversa sem dono, portanto, "Assumir" e "Pausar o automático" teriam
   * exatamente o mesmo efeito — dois botões para um ato é a confusão que esta
   * entrega existe para acabar, não para dobrar.
   *
   * Sobra o caso em que ele é próprio: a conversa JÁ tem dono e o automático
   * continua de pé. Isso é real e não é raro — o rodízio (`reason='routing'`)
   * distribui sem calar, de propósito, senão uma org em round_robin ficaria sem
   * automático nenhum.
   */
  const podePausar =
    automaticoAtivo && !encerrada && conversation.assigned_to_user_id !== null;

  /**
   * O INTERRUPTOR DO MODO "IA COM O DONO" (#3967).
   *
   * Aparece quando a pergunta faz sentido: a conversa TEM dono humano e não está
   * encerrada. É o único estado em que ligar o modo muda alguma coisa — sem dono
   * não há dono a preservar, e a rota recusa (o automático já responde ali).
   *
   * Aparece TAMBÉM com o automático parado: "voltar com a IA sem soltar o dono"
   * é literalmente o caso de uso da issue (a conversa foi pausada, o atendente
   * quer a IA de apoio e não quer sair da carteira). Ligar limpa o silêncio —
   * está no cabeçalho da rota, e é o que o botão promete.
   *
   * Escondido quando o CONTATO está travado/bloqueado: ali o modo não pode
   * valer (a rota devolve 409) e um botão que só leva a erro é pior que nenhum.
   */
  const modoLigado = conversation.metadata?.ai_com_dono === true;
  const podeModoIaComDono =
    !encerrada &&
    conversation.assigned_to_user_id !== null &&
    fatosDoComando.force_human !== true &&
    fatosDoComando.is_blocked !== true;

  /**
   * A FAIXA DE ESTADO DO PROTÓTIPO (`.chat__state`): quem conduz a conversa
   * AGORA, logo abaixo do cabeçalho — e é ali que mora o "Assumir conversa"
   * quando o automático está respondendo. Lê o MESMO `comando` do selo de quem
   * manda: uma regra, duas leituras na tela.
   *
   *   automatico          → faixa de ouro, "O automático está respondendo".
   *   aguardando/ninguem  → faixa rosa, "Esperando alguém da equipe há…" (a
   *                         fila; `ninguem` é a org sem automático, e a
   *                         conversa também espera uma pessoa).
   *   humano/encerrada    → sem faixa: quem atende está no selo da identidade.
   */
  const iaConduz = !encerrada && comando.quem === "automatico";
  const esperandoEquipe = !encerrada && (comando.quem === "aguardando" || comando.quem === "ninguem");
  const desdeEspera = esperaDaConversa(conversation);
  const haQuantoEspera = desdeEspera
    ? // O formato curto do protótipo ("há 18 min"), o mesmo da lista.
      duracaoCurtaDaEspera(desdeEspera, new Date(), t)
    : null;
  /** A guia de "Assumir": desde a 0173 assumir também para o automático. */
  const guiaAssumir = t("Você passa a responder esta conversa e o atendimento automático para aqui.");
  /** O item "Buscar nesta conversa" acabou de abrir o campo: o menu não rouba o foco dele. */
  const abrindoBuscaRef = useRef(false);
  const assumir = () =>
    claim.mutate({
      conversation_id: conversation.id,
      expected_assignee: conversation.assigned_to_user_id,
    });
  /** "Marcar horário" do protótipo = o "Marcar compromisso" que a ficha já oferece. */
  const hrefMarcarHorario =
    c?.id && !conversation.is_group ? `/app/agenda?contato=${c.id}&conversa=${conversation.id}` : null;

  /**
   * QUEM É (`.chat__who`): avatar com o selo do canal, o nome na fonte de
   * título com as ETIQUETAS ao lado (21/12/2026) e, embaixo, quem atende e o
   * telefone. A porta "Ver dados de …" é o NOME (e o avatar, como atalho de
   * mouse, fora da ordem de tabulação): os chips têm botões próprios, e eles
   * não podem morar dentro de outro botão. O "Ver dados de" vai só para leitor
   * de tela: o nome acessível começa pelo gesto e contém o texto visível (axe
   * `label-content-name-mismatch`).
   *
   * Abaixo de 1280px a porta abre a MESMA gaveta da ficha (#4822, o estado é
   * do `InboxLayout`); a partir daí a ficha já está na coluna da direita e a
   * porta leva o foco até ela.
   */
  const abrirFicha = (alvo: HTMLElement) => {
    if (!onAbrirFicha) return;
    const coluna = document.querySelector<HTMLElement>('[data-testid="ficha-em-coluna"]');
    if (coluna && coluna.getClientRects().length > 0) {
      coluna.scrollIntoView({ block: "nearest" });
      coluna.querySelector<HTMLElement>("a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])")?.focus();
      return;
    }
    onAbrirFicha(alvo);
  };
  const tituloDaPorta = `${t("Ver dados de")} ${displayName}`;
  // O nome é o TÍTULO da conversa (`h2`, o nome acessível do heading é só o
  // nome) e é ele que trunca: as etiquetas medem este elemento.
  const tituloDoNome = (
    <h2
      ref={(el) => {
        nomeRef.current = el;
      }}
      className="min-w-0 truncate font-display text-[17px] leading-tight font-semibold"
      title={displayName}
    >
      {displayName}
    </h2>
  );
  const textoDaPorta = (
    <>
      <span className="sr-only">{t("Ver dados de")} </span>
      {tituloDoNome}
    </>
  );
  const porta = onAbrirFicha ? (
    <button
      type="button"
      className={PORTA_DA_IDENTIDADE}
      data-testid="acao-abrir-ficha"
      title={tituloDaPorta}
      aria-haspopup="dialog"
      aria-expanded={fichaAberta ?? false}
      onClick={(e) => abrirFicha(e.currentTarget)}
    >
      {textoDaPorta}
    </button>
  ) : c?.id ? (
    <Link
      href={`/app/contacts/${c.id}`}
      className={PORTA_DA_IDENTIDADE}
      title={tituloDaPorta}
    >
      {textoDaPorta}
    </Link>
  ) : (
    <span className={PORTA_DA_IDENTIDADE}>{tituloDoNome}</span>
  );
  const avatar = (
    <>
        <Avatar className="h-9 w-9">
          {c?.avatar_storage_path && !c?.is_anonymized ? (
            <AvatarImage src={`/api/v1/contacts/${c.id}/avatar`} alt="" className="object-cover" />
          ) : null}
          <AvatarFallback
            className="bg-surface-elevated font-display text-[13px] font-semibold text-text-muted"
            style={estiloDoAvatar(c?.is_anonymized ? null : c?.id)}
          >
            {iniciais(displayName)}
          </AvatarFallback>
        </Avatar>
        <ChannelLogo
          channel={conversation.channel_sessions}
          size={13}
          className="absolute -right-[3px] -bottom-[3px] grid h-[18px] w-[18px] place-items-center rounded-full bg-surface ring-[1.5px] ring-surface"
        />
    </>
  );
  // O avatar é atalho de MOUSE para a mesma porta (fora do teclado: a porta
  // focável é o nome). Não é `aria-hidden`: o selo do canal dentro dele é
  // imagem com nome ("WhatsApp") que o leitor de tela continua lendo.
  const portaDoAvatar = (
    <span
      className={cn(PORTA_DO_AVATAR, onAbrirFicha && "cursor-pointer")}
      data-testid="avatar-da-conversa"
      onClick={
        onAbrirFicha
          ? () => {
              const porta = nomeRef.current?.closest("button") as HTMLElement | null;
              if (porta) abrirFicha(porta);
            }
          : undefined
      }
    >
      {avatar}
    </span>
  );
  const identidade = (
    <div data-testid="identidade-da-conversa" className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-0.5">
      {portaDoAvatar}
      <span className="flex min-w-0 flex-1 flex-col">
        {/* Linha 1 (desenho "F1" escolhido pelo dono + etiquetas de 21/12):
            nome, etiquetas e o CANAL por onde a conversa entrou (#2383, a cor
            do canal #5469). Tudo numa linha: o nome e o canal truncam, as
            etiquetas recolhem em "+N". */}
        <span ref={linhaDoNomeRef} className="flex min-w-0 items-center gap-2 overflow-hidden">
          {/* O NOME é a porta. Tem piso de 48px e é o primeiro a encolher
              (reticências); as etiquetas cedem antes de ele ficar ilegível
              (`EtiquetasNoCabecalho` mede a linha). */}
          {porta}
          {/* No celular (`.chat__name` do protótipo `mobile-novo`) o selo do
              ciclo de vida vem colado ao nome, e as etiquetas descem para a
              linha própria embaixo do cabeçalho (`.chat__tags`). */}
          {celular && (
            <Badge
              variant={encerrada ? "neutral" : "success"}
              className="h-5 shrink-0 rounded-full px-2 text-[11.5px] font-semibold"
              data-testid="status-da-conversa-no-celular"
            >
              {t(STATUS_LABEL[status] ?? status)}
            </Badge>
          )}
          {/* AS ETIQUETAS AO LADO DO NOME (decisão de 21/12/2026, estilo
              Kommo): as do contato (cheias) e as só desta conversa
              (tracejadas), as mesmas do painel do contato. */}
          {!celular && <EtiquetasNoCabecalho
            conversationId={conversation.id}
            orgId={conversation.organization_id}
            contactId={c?.id && !conversation.is_group ? c.id : null}
            tagsDoContato={c?.tags ?? []}
            tagsDaConversa={conversation.tags ?? []}
            primeiroNome={displayName.split(/\s+/)[0] ?? displayName}
            linhaRef={linhaDoNomeRef}
            nomeRef={nomeRef}
          />}
        </span>
        {/* Linha 2 (12px): QUEM ATENDE · telefone. O responsável na bolinha
            "F1"; o automático no mesmo tamanho, com o robô; ninguém = a pessoa
            com "+". O motivo do silêncio e o modo "IA com o dono" vêm no fim:
            o `badge-atendimento-humano` é contrato de `escalacao-ciclo.spec.ts`. */}
        <span className="mt-1 flex h-5 min-w-0 items-center gap-2 overflow-hidden text-xs whitespace-nowrap text-text-subtle max-md:mt-0.5 max-md:gap-1.5 max-md:text-[13px] max-md:text-text-muted">
          {/* No celular a sub-linha é só o canal e o telefone (`.chat__sub`):
              quem atende aparece nas faixas de estado logo abaixo. */}
          <span
            className="flex min-w-0 max-w-[12rem] shrink items-center gap-[5px] max-md:hidden"
            data-testid="comando-da-conversa"
            title={comando.quem === "automatico" ? `${t("Responsável")}: ${t("Automático")}` : undefined}
          >
            {comando.quem === "humano" ? (
              <BolinhaDoResponsavel nome={comando.nome ?? t("Atendente")} />
            ) : comando.quem === "automatico" ? (
              <>
                <span
                  aria-hidden
                  className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--color-ouro-texto)_14%,var(--color-surface))] text-ouro-texto shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ouro-texto)_35%,transparent)] dark:bg-[color-mix(in_srgb,var(--color-ouro-texto)_28%,var(--color-surface))]"
                >
                  <Robot size={12} weight="bold" />
                </span>
                <span className="truncate font-medium text-foreground">{t("Automático")}</span>
              </>
            ) : (
              <BolinhaDoResponsavel nome={null} />
            )}
          </span>
          {phone && (
            <>
              <span aria-hidden className="text-border-strong max-md:hidden">·</span>
              {/* O telefone com o ícone do canal, como no `.chat__head` do protótipo. */}
              <span aria-hidden className="inline-flex shrink-0">
                <ChannelLogo channel={conversation.channel_sessions} size={13} />
              </span>
              <span className="min-w-0 truncate tabular-nums">{phone}</span>
            </>
          )}
        </span>
      </span>
    </div>
  );

  if (user.support?.access_mode === "support_readonly") return (
    <header data-testid="cabecalho-da-conversa" className="flex h-16 items-center justify-between gap-2 border-b border-border bg-surface px-3 md:px-4 lg:pl-5">
      <strong className="min-w-0 truncate font-display text-base font-semibold">{displayName}</strong>
      <span className="shrink-0 text-xs text-text-subtle">{STATUS_LABEL[status] ?? status} · Somente leitura</span>
    </header>
  );
  return (
    // Design "Órbita": o `.chat__head` do protótipo (superfície, 64px de altura
    // mínima, nome na fonte de título) e, embaixo dele, as faixas na ordem do
    // protótipo — janela, "a resposta sai por", carteira e estado.
    //
    // A BARRA DE AÇÕES DE TEXTO SAIU DAQUI. O #3003 já tinha tirado metade dela
    // para o ⋯; o protótipo aprovado leva o resto: à direita só ficam ícones com
    // dica (vídeo, marcar horário) e o "Mais ações". Assumir, Liberar, Devolver,
    // Transferir, Fechar/Reabrir e a busca moram no ⋯, com a mesma condição e a
    // mesma guia de antes — e o "Assumir conversa" aparece TAMBÉM na faixa de
    // estado quando o automático conduz, que é onde o protótipo o põe.
    // `tests/unit/inbox-barra-enxuta-3003.test.tsx` segue reprovando ação que
    // some da tela sem ir para o menu.
    //
    // A linha nunca quebra: a identidade encolhe (`min-w-0` + `truncate`) e os
    // ícones são `shrink-0` de largura fixa — o piso de largura que travava o
    // Inbox em 1280px (707px de `min-content`) era a fileira de botões de texto,
    // que não existe mais.
    <div className="flex shrink-0 flex-col">
      {/* UMA faixa de 64px que nunca quebra (`h-16`, não `min-h`): a identidade
          trunca com reticências e à direita só há ícones de largura fixa. A
          altura é a mesma em todos os estados — a ação principal de cada estado
          mora na faixa de estado logo abaixo, não aqui. */}
      <div data-testid="cabecalho-da-conversa" className="@container flex h-16 items-center gap-1 overflow-hidden border-b border-border bg-surface pr-1 pl-1 md:gap-2.5 md:pr-2 md:pl-3 lg:pr-4 lg:pl-5">
        {/* VOLTAR (só no celular): o `.chat__head` do protótipo `mobile-novo`
            começa pela seta que devolve à lista. */}
        {onVoltar && (
          <button
            type="button"
            onClick={onVoltar}
            aria-label={t("Voltar para a lista")}
            data-testid="voltar-para-a-lista"
            className="grid size-11 shrink-0 place-items-center rounded-full text-text-muted active:bg-surface-elevated md:hidden"
          >
            <CaretLeft size={22} aria-hidden />
          </button>
        )}
        {/* QUEM É: avatar, nome (a porta "Ver dados de …"), etiquetas e a
            sublinha com quem atende e o telefone. Ver `identidade`. */}
        {identidade}

        <div className="flex shrink-0 items-center gap-1">
          {/* O CICLO DE VIDA ("Aberta", "Fechada"…) mora aqui, antes dos ícones,
              como no protótipo (`.chat__head`, `tag--success hide-mobile`): na
              linha do nome ele tirava o espaço do nome e das etiquetas. */}
          <Badge
            variant={encerrada ? "neutral" : "success"}
            className="mr-1 h-[22px] shrink-0 rounded-[6px] px-2 text-xs font-semibold max-md:hidden"
            data-testid="status-da-conversa"
          >
            {t(STATUS_LABEL[status] ?? status)}
          </Badge>
          {/* COMENTÁRIO PÚBLICO DO YOUTUBE (#5756): a conversa não tem mensagem
              direta — a resposta sai como comentário público, e o automático
              não atende aqui. Ao lado do estado, visível também no celular. */}
          {conversation.metadata?.origem_da_conversa === "comentario_do_youtube" && (
            <Badge
              variant="neutral"
              className="mr-1 h-[22px] shrink-0 rounded-[6px] px-2 text-xs font-semibold"
              data-testid="selo-comentario-do-youtube"
            >
              {t("Comentário público do YouTube")}
            </Badge>
          )}
          {/* O CANAL ao lado do selo "Aberta" (cabeçalho F1, aprovado em 16/12):
              o chip sólido do número por onde a conversa entrou (#2383, a cor
              do canal #5469). */}
          {rotuloCanal && (
            <RotuloDoCanal
              canalId={conversation.channel_session_id}
              nome={rotuloCanal}
              title={`${t("Entrou por")} ${rotuloCanal}`}
              testid="canal-da-conversa"
              // Coluna estreita (painel do contato aberto): o chip sai para o
              // nome caber; o canal segue na faixa "A resposta sai por" e no
              // cartão da lista.
              className="mr-1 h-5 min-w-0 max-w-[180px] shrink rounded-[5px] px-[7px] text-[11.5px] font-semibold max-md:hidden @max-[34rem]:hidden"
            />
          )}
          {/* QUEM MAIS ESTÁ AQUI (#2542): só a presença, e só quando há alguém. */}
          <ParticipantesDaConversa
            conversationId={conversation.id}
            podeConvidar={podeConvidar}
            atendenteId={user.id}
            modo="presenca"
          />
          {/* LIGAR (protótipo `.chat__head`): a chamada pelo navegador quando a
              org pareou voz; senão o `tel:` do telefone da ficha. */}
          {!conversation.is_group && c?.id && (
            <IconeLigar contactId={c.id} telefone={c.phone_number ?? null} />
          )}
          {/* Vídeo: sem servidor de vídeo configurado o ícone fica à vista,
              desligado, com a dica de que a instalação não tem sala de vídeo.
              No celular o ícone sai e o item mora no ⋯, como no protótipo. */}
          <VideoCallButton
            conversationId={conversation.id}
            provider={conversation.channel_sessions?.provider ?? null}
            lastInboundAt={conversation.last_inbound_at}
            agora={agora}
            bloqueio={motivoDoContato(c, t)}
            encerrada={status === "closed"}
            comoIcone
          />
          {hrefMarcarHorario && (
            <IconeComDica dica={t("Marcar horário")} className="max-md:hidden">
              <Button asChild size="icon" variant="ghost" data-testid="acao-marcar-horario">
                <Link href={hrefMarcarHorario} aria-label={t("Marcar horário")}
                  title={t("Abre a agenda já com este contato para marcar um compromisso.")}>
                  <CalendarPlus size={20} aria-hidden />
                </Link>
              </Button>
            </IconeComDica>
          )}
          {/* ABRIR LEAD (o funil do protótipo): o negócio aberto deste contato
              no quadro; sem negócio, a ficha do contato (aba de negócios). */}
          {!conversation.is_group && c?.id && <IconeAbrirLead contactId={c.id} />}
          {/* A VAGA DO ASSISTENTE (#6111): no celular a conversa aberta cobre o
              botão flutuante, e a entrada dele é esta vaga na barra da conversa.
              Vazia sem Assistente; fora do celular não existe. */}
          <span className="contents md:hidden">
            <VagaDoAssistente />
          </span>
          {/* ─── O MENU ⋯ (#3003 + protótipo `convMenu`) ─────────────────────
              A ordem é a do protótipo: ler/abrir (buscar, contato, tarefa,
              reserva), atender (assumir, pausar, liberar, devolver, IA com o
              dono, transferir, fila, convidar, lembrar, vídeo, chamar), a
              operação do contato (pessoal, exportar) e, por último, encerrar
              (fechar ou reabrir, arquivar).

              O QUE ESTE MENU NÃO PODE FAZER: esconder ação. Cada item mantém a
              condição que já o governava — nada aqui é recalculado, senão a
              regra viveria em dois lugares. O nome acessível é "Mais ações";
              44px no toque (`size="icon"`). O ref da busca mora no gatilho: é
              para ele que o foco volta quando o campo de busca fecha. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                ref={botaoBuscaRef}
                size="icon"
                variant="ghost"
                aria-label={t("Mais ações")}
                title={t("Mais ações desta conversa")}
                data-testid="menu-de-acoes"
              >
                <DotsThree size={20} weight="bold" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="max-h-[min(80vh,640px)] w-64 overflow-y-auto"
              data-testid="menu-de-acoes-conteudo"
              // No celular o menu vira a folha "Ações da conversa" (regra em
              // `app/globals.css`, abaixo do `md`).
              data-folha-no-celular=""
              // Ao fechar, o Radix devolve o foco ao gatilho (o ⋯). Quando o item
              // escolhido abriu a busca, o foco é do campo que acabou de nascer
              // (`autoFocus`): devolvê-lo ao ⋯ deixaria a pessoa digitando no nada.
              onCloseAutoFocus={(e) => {
                if (abrindoBuscaRef.current) {
                  abrindoBuscaRef.current = false;
                  e.preventDefault();
                }
              }}
            >
              {/* A FOLHA NO CELULAR (`MX.SHEETS.acoes` do protótipo
                  `mobile-novo`): o título e, no topo, a grade de quatro atalhos
                  — Marcar horário, Abrir lead, Videochamada e Buscar nesta
                  conversa —, os mesmos itens que no computador são ícones do
                  cabeçalho ou linhas do menu. */}
              {celular && (
                <>
                  <DropdownMenuLabel className="px-2 pb-2 font-display text-[19px] font-semibold text-foreground">
                    {t("Ações da conversa")}
                  </DropdownMenuLabel>
                  <div className="grid grid-cols-4 gap-1 pb-2" data-testid="atalhos-da-folha">
                    {hrefMarcarHorario && (
                      <DropdownMenuItem asChild data-ladrilho="" className={CLASSE_DO_LADRILHO}>
                        <Link href={hrefMarcarHorario} data-testid="acao-marcar-horario-menu">
                          <span className={CLASSE_DO_ICONE_DO_LADRILHO}><CalendarPlus size={22} aria-hidden /></span>
                          {t("Marcar horário")}
                        </Link>
                      </DropdownMenuItem>
                    )}
                    {!conversation.is_group && c?.id && (
                      <DropdownMenuItem asChild data-ladrilho="" className={CLASSE_DO_LADRILHO}>
                        <Link href={`/app/contacts/${c.id}/lead-aberto`} data-testid="acao-abrir-lead-menu">
                          <span className={CLASSE_DO_ICONE_DO_LADRILHO}><Kanban size={22} aria-hidden /></span>
                          {t("Abrir lead")}
                        </Link>
                      </DropdownMenuItem>
                    )}
                    <VideoCallButton
                      conversationId={conversation.id}
                      provider={conversation.channel_sessions?.provider ?? null}
                      lastInboundAt={conversation.last_inbound_at}
                      agora={agora}
                      bloqueio={motivoDoContato(c, t)}
                      encerrada={status === "closed"}
                      comoItemDeMenu
                      ladrilho={{ classe: CLASSE_DO_LADRILHO, classeDoIcone: CLASSE_DO_ICONE_DO_LADRILHO }}
                    />
                    {onBuscar && (
                      <DropdownMenuItem
                        data-ladrilho=""
                        className={CLASSE_DO_LADRILHO}
                        data-testid="buscar-na-conversa"
                        aria-expanded={buscaAberta}
                        onSelect={() => {
                          abrindoBuscaRef.current = true;
                          onBuscar();
                        }}
                      >
                        <span className={CLASSE_DO_ICONE_DO_LADRILHO}><MagnifyingGlass size={22} aria-hidden /></span>
                        {t("Buscar nesta conversa")}
                      </DropdownMenuItem>
                    )}
                  </div>
                </>
              )}
              {/* No celular o ícone de agenda sai da barra e vira o 1º item. */}
              {!celular && hrefMarcarHorario && (
                <DropdownMenuItem asChild className="md:hidden">
                  <Link href={hrefMarcarHorario} className="flex w-full items-center gap-2" data-testid="acao-marcar-horario-menu"
                    title={t("Abre a agenda já com este contato para marcar um compromisso.")}>
                    <CalendarPlus size={16} aria-hidden />
                    {t("Marcar horário")}
                  </Link>
                </DropdownMenuItem>
              )}
              {/* A busca DENTRO da conversa (#1793): ferramenta de leitura, abre
                  o campo que filtra só as mensagens carregadas. */}
              {!celular && onBuscar && (
                <DropdownMenuItem
                  data-testid="buscar-na-conversa"
                  aria-expanded={buscaAberta}
                  title={t("Procura um texto nas mensagens já carregadas desta conversa.")}
                  onSelect={() => {
                    abrindoBuscaRef.current = true;
                    onBuscar();
                  }}
                >
                  <MagnifyingGlass size={16} aria-hidden className="mr-2" />
                  {t("Buscar nesta conversa")}
                </DropdownMenuItem>
              )}
              {c?.id && (
                <DropdownMenuItem asChild>
                  <Link
                    href={`/app/contacts/${c.id}`}
                    className="flex w-full items-center gap-2"
                    data-testid="acao-ver-contato"
                    title={t("Abre a ficha completa deste contato.")}
                  >
                    <UserCircle size={16} aria-hidden />
                    {comDica(t("Ver contato"), t("Abre a ficha completa deste contato."))}
                  </Link>
                </DropdownMenuItem>
              )}
              {c?.id && podeCriarTarefa && (
                <DropdownMenuItem
                  data-testid="acao-criar-tarefa"
                  title={t("Cria uma tarefa para este atendimento com prazo e responsável")}
                  onSelect={() => setTarefaAberta(true)}
                >
                  <CalendarCheck size={16} aria-hidden className="mr-2" />
                  {comDica(t("Criar tarefa"), t("Cria uma tarefa para este atendimento com prazo e responsável"))}
                </DropdownMenuItem>
              )}
              {podeReservar && <ItemReservarServico onSelect={() => setReservaAberta(true)} />}
              <DropdownMenuSeparator />
              {grupoDaFolha(t("Atendimento"))}
              {podeAssumir && (
                <DropdownMenuItem
                  data-testid="acao-assumir"
                  disabled={claim.isPending}
                  title={guiaAssumir}
                  onSelect={assumir}
                >
                  <ArrowBendUpRight size={16} aria-hidden className="mr-2" />
                  {comDica(t("Assumir conversa"), guiaAssumir)}
                </DropdownMenuItem>
              )}
              {podePausar && (
                <DropdownMenuItem
                  data-testid="pausar-o-automatico"
                  disabled={pausar.isPending}
                  // `podePausar` já exige dono != null: a rota só cala, nunca
                  // rouba a conversa de quem a tem.
                  title={t("O atendimento automático para nesta conversa. O dono não muda.")}
                  onSelect={() => pausar.mutate({ conversation_id: conversation.id })}
                >
                  <Pause size={16} aria-hidden className="mr-2" />
                  {comDica(
                    pausar.isPending ? t("Pausando...") : t("Pausar o automático"),
                    t("O atendimento automático para nesta conversa. O dono não muda."),
                  )}
                </DropdownMenuItem>
              )}
              {isMineAssigned && (
                <DropdownMenuItem
                  data-testid="acao-liberar"
                  disabled={release.isPending}
                  // A guia diz PARA ONDE a conversa vai (#3003): de volta ao
                  // automático ou para a fila — `liberarDevolveAoAutomatico`.
                  title={
                    liberarDevolveAoAutomatico
                      ? t("Solta esta conversa: ela fica sem dono e o atendimento automático volta a responder.")
                      : t("Solta esta conversa: ela fica sem dono e volta para a fila, esperando um atendente.")
                  }
                  onSelect={() => release.mutate({ conversation_id: conversation.id })}
                >
                  <SignOut size={16} aria-hidden className="mr-2" />
                  {comDica(
                    t("Liberar conversa"),
                    liberarDevolveAoAutomatico
                      ? t("Solta esta conversa: ela fica sem dono e o atendimento automático volta a responder.")
                      : t("Solta esta conversa: ela fica sem dono e volta para a fila, esperando um atendente."),
                  )}
                </DropdownMenuItem>
              )}
              {podeDevolver && (
                <DropdownMenuItem
                  data-testid="devolver-ao-automatico"
                  disabled={retomar.isPending}
                  // O alcance da volta muda com o motivo: com o CONTATO travado,
                  // religa o automático em todas as conversas dele.
                  title={
                    motivo === "contato_travado"
                      ? t("Religa o atendimento automático para este cliente — vale para todas as conversas dele.")
                      : t("Devolve esta conversa ao atendimento automático.")
                  }
                  onSelect={() => retomar.mutate({ conversation_id: conversation.id })}
                >
                  <Robot size={16} aria-hidden className="mr-2" />
                  {comDica(
                    retomar.isPending ? t("Devolvendo...") : t("Devolver ao automático"),
                    motivo === "contato_travado"
                      ? t("Religa o atendimento automático para este cliente — vale para todas as conversas dele.")
                      : t("Devolve esta conversa ao atendimento automático."),
                  )}
                </DropdownMenuItem>
              )}
              {/* #3967 — "IA com o dono": um interruptor, dois estados. O estado
                  ligado fica à vista no selo ao lado de quem atende. */}
              {podeModoIaComDono && (
                <DropdownMenuItem
                  role="menuitemcheckbox"
                  aria-checked={modoLigado}
                  disabled={iaComDono.isPending}
                  data-testid="ia-com-o-dono"
                  title={
                    modoLigado
                      ? t("Desliga a IA nesta conversa. Ela volta a ficar calada e continua sua.")
                      : t("A IA responde esta conversa sem tirar o dono de você. Se ela passar para uma pessoa, a conversa continua com o mesmo atendente.")
                  }
                  onSelect={() =>
                    iaComDono.mutate({ conversation_id: conversation.id, ligado: !modoLigado })
                  }
                >
                  <Sparkle size={16} aria-hidden className="mr-2" />
                  {comDica(
                    iaComDono.isPending ? t("Salvando...") : t("IA com o dono"),
                    modoLigado
                      ? t("Desliga a IA nesta conversa. Ela volta a ficar calada e continua sua.")
                      : t("A IA responde esta conversa sem tirar o dono de você. Se ela passar para uma pessoa, a conversa continua com o mesmo atendente."),
                  )}
                  {modoLigado && <Check size={16} aria-hidden className="ml-auto" />}
                </DropdownMenuItem>
              )}
              {!encerrada && (
                <DropdownMenuItem
                  data-testid="acao-transferir"
                  // "Transferir" não diz PARA QUEM: a aba Número do diálogo é a
                  // outra metade da resposta.
                  title={t("Passa esta conversa para outro atendente. Se houver outro número conectado, dá para continuar o atendimento por ele.")}
                  onSelect={() => setReassignOpen(true)}
                >
                  <UsersThree size={16} aria-hidden className="mr-2" />
                  {comDica(
                    t("Transferir…"),
                    t("Passa esta conversa para outro atendente. Se houver outro número conectado, dá para continuar o atendimento por ele."),
                  )}
                </DropdownMenuItem>
              )}
              {/* A FILA (#3876): devolve `null` quando a rota recusaria; o
                  separador de cima vem de dentro do item. */}
              <ItemMoverParaFila encerrada={encerrada} onAbrir={() => setFilaAberta(true)} />
              {/* ATENDIMENTO CONJUNTO (#2542): o diálogo NÃO mora dentro do menu
                  (`DialogoDeConvite`, montado no fim deste componente). */}
              {podeConvidar && (
                <DropdownMenuItem
                  data-testid="convidar-participante"
                  title={t("Convida um colega para atender junto — o responsável pela conversa não muda.")}
                  onSelect={() => setConviteAberto(true)}
                >
                  <UsersThree size={16} aria-hidden className="mr-2" />
                  {comDica(t("Convidar"), t("Convida um colega para atender junto — o responsável pela conversa não muda."))}
                </DropdownMenuItem>
              )}
              {!encerrada && (
                <SnoozeButton
                  conversationId={conversation.id}
                  snoozeUntil={conversation.snooze_until ?? null}
                  modo="submenu"
                />
              )}
              {/* No celular o ícone de vídeo sai da barra e o item mora aqui
                  (na folha do celular, na grade de atalhos do topo). */}
              {!celular && <VideoCallButton
                conversationId={conversation.id}
                provider={conversation.channel_sessions?.provider ?? null}
                lastInboundAt={conversation.last_inbound_at}
                agora={agora}
                bloqueio={motivoDoContato(c, t)}
                encerrada={status === "closed"}
                comoItemDeMenu
                className="md:hidden"
              />}
              {/* A chamada usa o telefone da ficha. Grupos não são uma pessoa. */}
              {!conversation.is_group && c?.id && (
                <DialButton contactId={c.id} hasPhone={!!c.phone_number} comoItemDeMenu />
              )}
              {grupoDaFolha(t("Organizar"))}
              {/* EXEMPLO PARA A IA (#3006): no protótipo é item deste menu; o
                  controle da linha da lista saiu (rodada de fidelidade). */}
              {podeCriarTarefa && (
                <DropdownMenuItem
                  data-testid="acao-exemplo-ia"
                  aria-pressed={exemploMarcado}
                  title={
                    exemploMarcado
                      ? t("O agente deixa de usar este atendimento como exemplo.")
                      : t("O agente passa a usar este atendimento como exemplo de resposta.")
                  }
                  onSelect={() => alternarExemplo(conversation.id, !exemploMarcado)}
                >
                  <Sparkle size={16} weight={exemploMarcado ? "fill" : "regular"} aria-hidden className="mr-2" />
                  {comDica(
                    exemploMarcado ? t("Deixar de usar como exemplo") : t("Usar como exemplo para a IA"),
                    exemploMarcado
                      ? t("O agente deixa de usar este atendimento como exemplo.")
                      : t("O agente passa a usar este atendimento como exemplo de resposta."),
                  )}
                </DropdownMenuItem>
              )}
              {onMarcarNaoLida && (
                <DropdownMenuItem data-testid="acao-marcar-nao-lida" onSelect={() => onMarcarNaoLida(conversation.id)}>
                  <EnvelopeSimple size={16} aria-hidden className="mr-2" />
                  {t("Marcar como não lida")}
                </DropdownMenuItem>
              )}
              {/* PESSOAL (spec 21, etapa 15): o `data-testid` é contrato do e2e
                  `contato-pessoal-sai-da-operacao.spec.ts`. */}
              {podeMarcarPessoal && c?.id && !ehPessoal && (
                <DropdownMenuItem
                  data-testid="marcar-pessoal"
                  disabled={marcarPessoal.isPending}
                  title={t("Tira este contato da operação: a conversa sai do inbox.")}
                  onSelect={() => setConfirmPessoalOpen(true)}
                >
                  <EyeSlash size={16} aria-hidden className="mr-2" />
                  {comDica(t("Marcar como pessoal"), t("Tira este contato da operação: a conversa sai do inbox."))}
                </DropdownMenuItem>
              )}
              {podeMarcarPessoal && c?.id && ehPessoal && (
                <DropdownMenuItem
                  data-testid="desmarcar-pessoal"
                  disabled={desmarcarPessoal.isPending}
                  title={t("Devolve este contato à operação: a conversa volta ao inbox.")}
                  onSelect={() => desmarcarPessoal.mutate()}
                >
                  <EyeSlash size={16} aria-hidden className="mr-2" />
                  {comDica(
                    desmarcarPessoal.isPending ? t("Desmarcando...") : t("Desmarcar pessoal"),
                    t("Devolve este contato à operação: a conversa volta ao inbox."),
                  )}
                </DropdownMenuItem>
              )}
              {/* EXPORTAR CONVERSA (#1982, F1): âncora de download, não `fetch`.
                  Nota interna não entra; o gate é o da rota (`podeExportar`). */}
              {podeExportar && (
                <DropdownMenuItem asChild>
                  <a
                    href={`/api/v1/conversations/${conversation.id}/export?formato=pdf`}
                    download
                    data-testid="exportar-conversa"
                    className="flex w-full items-center gap-2"
                    title={t("Baixa o histórico desta conversa em PDF, datado e em ordem, para arquivar. Notas internas não entram.")}
                  >
                    <DownloadSimple size={16} aria-hidden />
                    {comDica(
                      t("Exportar conversa"),
                      t("Baixa o histórico desta conversa em PDF, datado e em ordem, para arquivar. Notas internas não entram."),
                    )}
                  </a>
                </DropdownMenuItem>
              )}
              {/* Só teclado físico: fora da folha do celular (PARIDADE, item 80). */}
              {onAtalhos && !celular && (
                <DropdownMenuItem data-testid="acao-atalhos" onSelect={onAtalhos}>
                  <Keyboard size={16} aria-hidden className="mr-2" />
                  {t("Atalhos de teclado")}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {grupoDaFolha(t("Encerrar"))}
              {!encerrada && (
                <DropdownMenuItem
                  data-testid="acao-fechar"
                  disabled={close.isPending}
                  // "Fechar" sozinho não distingue encerrar de arquivar.
                  title={t("Encerra o atendimento. Depois você pode reabrir a conversa.")}
                  onSelect={() => {
                    // Padrão marcado a cada abertura: a escolha é DESTA conversa.
                    setDevolverAoFechar(true);
                    setConfirmFecharOpen(true);
                  }}
                >
                  <CheckCircle size={16} aria-hidden className="mr-2" />
                  {comDica(t("Fechar conversa"), t("Encerra o atendimento. Depois você pode reabrir a conversa."))}
                </DropdownMenuItem>
              )}
              {encerrada && (
                <DropdownMenuItem
                  data-testid="acao-reabrir"
                  disabled={reopen.isPending}
                  title={t("Reabre o atendimento desta conversa, que estava encerrada.")}
                  onSelect={() =>
                    reopen.mutate({ conversation_id: conversation.id, expected_revision: conversation.service_revision })
                  }
                >
                  <ArrowsClockwise size={16} aria-hidden className="mr-2" />
                  {comDica(t("Reabrir conversa"), t("Reabre o atendimento desta conversa, que estava encerrada."))}
                </DropdownMenuItem>
              )}
              {/* ARQUIVAR (#923): a conversa já arquivada não mostra o item. A
                  guia diz que, aberta, ela é ENCERRADA junto (#3003). */}
              {status !== "archived" && (
                <DropdownMenuItem
                  data-testid="acao-arquivar"
                  disabled={arquivar.isPending}
                  title={t("Guarda a conversa na aba Arquivadas. Se ainda estiver aberta, o atendimento é encerrado.")}
                  onSelect={() => setConfirmArquivarOpen(true)}
                >
                  <Archive size={16} aria-hidden className="mr-2" />
                  {comDica(
                    arquivar.isPending ? t("Arquivando...") : t("Arquivar"),
                    t("Guarda a conversa na aba Arquivadas. Se ainda estiver aberta, o atendimento é encerrado."),
                  )}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* AS ETIQUETAS NO CELULAR (`.chat__tags` do protótipo `mobile-novo`):
          uma linha própria embaixo do cabeçalho, com duas etiquetas, o "+N" e
          o "+". É o MESMO componente do computador, só noutro lugar (lá ele
          fica ao lado do nome); um só é montado por vez. */}
      {celular && (
        <div
          ref={linhaDasEtiquetasRef}
          data-testid="etiquetas-no-celular"
          className="flex min-w-0 items-center gap-1.5 overflow-hidden border-b border-border bg-surface px-3 py-2 max-md:group-data-[teclado-aberto]/conversa:hidden [&_[data-testid=etiquetas-no-cabecalho]]:gap-1.5"
        >
          <EtiquetasNoCabecalho
            conversationId={conversation.id}
            orgId={conversation.organization_id}
            contactId={c?.id && !conversation.is_group ? c.id : null}
            tagsDoContato={c?.tags ?? []}
            tagsDaConversa={conversation.tags ?? []}
            primeiroNome={displayName.split(/\s+/)[0] ?? displayName}
            linhaRef={linhaDasEtiquetasRef}
            nomeRef={linhaDasEtiquetasRef}
          />
        </div>
      )}
      {/* ─── AS FAIXAS, na ordem do protótipo ─────────────────────────────── */}
      {/* NO CELULAR com o teclado aberto as faixas saem e o fio fica com a
          altura (`data-teclado-aberto`, de `useAlturaVisivel`, F2 da ADR-0006);
          o cabeçalho de 64px fica. Tudo `max-md:` — no computador encolher a
          janela não é teclado. */}
      <div data-testid="faixas-da-conversa" className="flex flex-col max-md:group-data-[teclado-aberto]/conversa:hidden">
      {/* POR QUAL NÚMERO A RESPOSTA SAI (`.chat__via` do protótipo), SEMPRE à
          vista quando há número: com telefone extra na ficha, o da última
          mensagem recebida (Spec 31, B2); sem extra, o principal. O `title`
          guarda o número inteiro para quando a linha corta (#4242, item 3). */}
      {numeroDaResposta && (
        <p
          className="flex min-w-0 items-center gap-1.5 border-b border-border px-4 py-1.5 text-[13px] text-text-muted"
          data-testid="resposta-sai-por"
          title={`${t("A resposta sai por:")} ${phoneForDisplay(numeroDaResposta)}`}
        >
          <ChannelLogo channel={conversation.channel_sessions} size={14} />
          <span className="min-w-0 truncate">
            {t("A resposta sai por:")} <b className="font-semibold text-foreground tabular-nums">{phoneForDisplay(numeroDaResposta)}</b>
          </span>
        </p>
      )}
      {/* FAIXA DA CARTEIRA (#2591, regra 2): o componente decide se aparece. */}
      {c?.id && (
        <FaixaDaCarteira contactId={c.id} quemAtendeId={conversation.assigned_to_user_id} />
      )}
      {/* A janela de 24h (`.win`), na pergunta "dá para escrever agora?" —
          antes de digitar, não depois de um `failed` de cinco dígitos. */}
      <JanelaSelo
        provider={conversation.channel_sessions?.provider ?? null}
        lastInboundAt={conversation.last_inbound_at}
        agora={agora}
      />
      {iaConduz && (
        <div
          role="status"
          data-testid="faixa-de-estado"
          data-estado="automatico"
          // No celular, o `.strip--ia` do protótipo `mobile-novo`: fundo verde
          // suave e o "Assumir conversa" à direita, na mesma linha do texto.
          className="flex flex-wrap items-center gap-3 border-b border-ouro-linha bg-ouro-fundo px-4 py-2.5 text-[13px] max-md:flex-nowrap max-md:gap-2.5 max-md:border-border max-md:bg-accent-soft max-md:leading-[1.35]"
        >
          <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-ouro text-ouro-texto" aria-hidden>
            <Robot size={14} weight="fill" />
          </span>
          <div className="min-w-[200px] flex-1 max-md:min-w-0 max-md:text-text-muted">
            <strong className="block text-sm font-semibold max-md:text-foreground">{t("O atendimento automático está respondendo")}</strong>
            {t("Ele passa para a equipe se precisar. Assuma para escrever você.")}
          </div>
          {podeAssumir && (
            <Button size="sm" variant="primary" disabled={claim.isPending} title={guiaAssumir}
              data-testid="faixa-assumir" onClick={assumir}
              className="max-md:ml-auto max-md:h-10 max-md:shrink-0 max-md:border max-md:border-border-control max-md:bg-surface max-md:whitespace-nowrap max-md:text-foreground">
              {t("Assumir conversa")}
            </Button>
          )}
        </div>
      )}
      {/* Conversa encerrada: a ação principal do estado é reabrir — o mesmo
          gesto do item "Reabrir conversa" do ⋯, aqui à vista. */}
      {encerrada && (
        <div
          role="status"
          data-testid="faixa-de-estado"
          data-estado="encerrada"
          className="flex flex-wrap items-center gap-3 border-b border-border bg-surface-elevated px-4 py-2.5 text-[13px] text-text-muted"
        >
          <CheckCircle size={20} aria-hidden className="shrink-0" />
          <div className="min-w-[200px] flex-1">
            <strong className="block text-sm font-semibold text-foreground">
              {status === "archived" ? t("Conversa arquivada") : t("Conversa encerrada")}
            </strong>
            {t("O atendimento acabou. Se precisar continuar, reabra a conversa.")}
          </div>
          <Button size="sm" variant="outline" disabled={reopen.isPending} data-testid="faixa-reabrir"
            title={t("Reabre o atendimento desta conversa, que estava encerrada.")}
            onClick={() => reopen.mutate({ conversation_id: conversation.id, expected_revision: conversation.service_revision })}>
            {t("Reabrir conversa")}
          </Button>
        </div>
      )}
      {esperandoEquipe && (
        <div
          role="status"
          data-testid="faixa-de-estado"
          data-estado="esperando"
          // No celular, o `.strip--espera` do protótipo `mobile-novo`: fundo de
          // aviso, mão no tom de aviso, alinhada à primeira linha.
          className="flex flex-wrap items-center gap-3 border-b border-error-fg/25 bg-error-bg px-4 py-2.5 text-[13px] max-md:flex-nowrap max-md:items-start max-md:gap-2.5 max-md:border-border max-md:bg-warning-bg max-md:leading-[1.35]"
        >
          {/* O `hand` do `.chat__state--espera` do protótipo. */}<HandPalm size={20} aria-hidden className="shrink-0 max-md:mt-px max-md:text-warning" />
          <div className="min-w-[200px] flex-1 max-md:min-w-0 max-md:text-text-muted">
            <strong className="block text-sm font-semibold max-md:text-foreground">
              {haQuantoEspera
                ? `${t("Esperando alguém da equipe há")} ${haQuantoEspera}`
                : t("Esperando alguém da equipe")}
            </strong>
            {motivo !== null ? (
              // Com a faixa de espera à vista, o motivo mora AQUI (o protótipo põe o
              // estado na faixa, não no cabeçalho) e leva o testid de sempre.
              <span className="block" data-testid="badge-atendimento-humano">
                {t(ROTULO_DO_MOTIVO[motivo])}
              </span>
            ) : (
              t("Ninguém da equipe assumiu esta conversa ainda.")
            )}
          </div>
        </div>
      )}
      {/* COM ALGUÉM DA EQUIPE: o motivo do silêncio do automático e o modo "IA
          com o dono" moram na faixa de estado (o cabeçalho F1 aprovado em 16/12
          tem só quem atende e o telefone na sublinha). Os `data-testid` são os
          de sempre (contrato de `escalacao-ciclo.spec.ts`). */}
      {!encerrada && !iaConduz && !esperandoEquipe && (motivo !== null || (podeModoIaComDono && modoLigado)) && (
        <div
          role="status"
          data-testid="faixa-de-estado"
          data-estado="com-a-equipe"
          className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border bg-surface-elevated px-4 py-1.5 text-[13px] text-text-muted"
        >
          {motivo !== null ? (
            <span className="min-w-0 truncate" data-testid="badge-atendimento-humano" title={t(ROTULO_DO_MOTIVO[motivo])}>
              {t(ROTULO_DO_MOTIVO[motivo])}
            </span>
          ) : (
            <span className="min-w-0 truncate" data-testid="badge-ia-com-o-dono">
              {t("IA com o dono")}
            </span>
          )}
        </div>
      )}
      </div>
      <ReassignDialog
        conversationId={conversation.id}
        open={reassignOpen}
        onOpenChange={setReassignOpen}
        podeTransferirParaFila={podeMoverParaFila({
          papel: activeOrg?.role,
          modulos: activeOrg?.modulos_ligados ?? [],
          encerrada,
          plataformaAdmin: user.is_platform_admin === true && !user.support,
        })}
        filaAtual={conversation.sector_id ?? null}
        // #4950: só o DONO pode soltar — `POST /release` devolve 409 a quem não
        // é o `assigned_to_user_id` atual. Conversa sem dono já é redistribuída
        // pelo próprio `PUT /sector`, então ali o interruptor não é oferecido.
        conversaEhMinha={isMineAssigned}
        numero={
          onAbrirConversa && c?.id
            ? {
                contactId: c.id,
                contactPhone: c.phone_number ?? null,
                channelSessionId: conversation.channel_session_id,
                onAbrirConversa,
              }
            : undefined
        }
      />
      {/* O diálogo do convite, FORA do menu ⋯ (ver `DialogoDeConvite`): ele é
          modal, e modal dentro de modal esconde a página de quem usa leitor de
          tela. O item do menu só levanta `conviteAberto`. */}
      <DialogoDeConvite
        conversationId={conversation.id}
        aberto={conviteAberto}
        onAbertoChange={setConviteAberto}
      />
      {/* O diálogo da fila, FORA do menu ⋯ — o mesmo desenho do convite acima —
          e montado só quando abre. Aberto é o único estado em que ele existe, e
          um diálogo fechado que consultasse setores em toda conversa seria uma
          requisição por cabeçalho montado para quem nunca tocou no ⋯. */}
      {filaAberta && (
        <DialogoMoverParaFila
          conversationId={conversation.id}
          filaAtual={conversation.sector_id ?? null}
          aberto
          onAbertoChange={setFilaAberta}
        />
      )}
      {podeReservar && c?.id && activeOrg && (
        <ReservarServicoNaConversa
          key={`${activeOrg.orgId}:${conversation.id}`}
          contactId={c.id}
          conversationId={conversation.id}
          contactName={displayName}
          aberto={reservaAberta}
          onAbertoChange={setReservaAberta}
        />
      )}
      <AlertDialog open={confirmFecharOpen} onOpenChange={setConfirmFecharOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Fechar esta conversa?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("O atendimento é encerrado. Se o cliente escrever de novo, você pode reabrir.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {/* A PERGUNTA QUE FALTAVA (#3313, item 1). A trava de humano fica no
              CONTATO: fechar a conversa não a solta, e a equipe descobria isso
              dias depois, com o cliente sem resposta. Só aparece com a trava
              ligada — sem ela não há o que perguntar, e fechar continua sendo
              só fechar (nenhuma chave nova viaja no corpo).

              Rádio nativo, e não um `Switch`: as duas opções são excludentes e
              o estado atual PRECISA estar visível na abertura, que é justamente
              o que o item pede ("padrão marcado"). */}
          {contatoTravadoComEquipe ? (
            <div className="space-y-2" data-testid="escolha-ao-fechar">
              <p className="text-sm font-medium">
                {t("Este contato está com a equipe. Ao fechar, o que acontece?")}
              </p>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="devolver-ao-fechar"
                  data-testid="fechar-devolver-ao-automatico"
                  checked={devolverAoFechar}
                  onChange={() => setDevolverAoFechar(true)}
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                />
                <span className="space-y-1">
                  <span className="block text-sm font-medium">
                    {t("Devolver ao automático ao fechar")}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t(
                      "A IA volta a atender este cliente na próxima mensagem dele. Se o contato estiver marcado como sempre atendimento humano, ele continua com a equipe.",
                    )}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="devolver-ao-fechar"
                  data-testid="fechar-manter-com-a-equipe"
                  checked={!devolverAoFechar}
                  onChange={() => setDevolverAoFechar(false)}
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                />
                <span className="space-y-1">
                  <span className="block text-sm font-medium">{t("Manter com a equipe")}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t(
                      "A conversa fecha e a IA continua calada para este cliente: a próxima mensagem dele espera uma pessoa.",
                    )}
                  </span>
                </span>
              </label>
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // A chave só entra no corpo quando a escolha existe: sem contato
                // travado a tela não pergunta nada, e o fechamento é o de sempre.
                const escolha: {
                  conversation_id: string;
                  expected_revision?: number;
                  devolver_ao_automatico?: boolean;
                } = {
                  conversation_id: conversation.id,
                  expected_revision: conversation.service_revision,
                };
                if (contatoTravadoComEquipe) {
                  escolha.devolver_ao_automatico = devolverAoFechar;
                }
                close.mutate(escolha);
              }}
            >
              {t("Fechar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* A confirmação precisa dizer o que ACONTECE, e o que acontece depende
          do estado. `fn_conversation_set_status` trata `archived` como
          terminal: encerra o atendimento (grava `service_closed_at`,
          incrementa a revisão) e, com isso, desfaz a pausa do automático. Um
          atendente que leia "arquivar = tirar da vista, volto depois"
          encerraria o atendimento sem saber — e o robô voltaria a responder
          no próximo "oi" do cliente. Por isso a descrição só aparece quando
          `!encerrada`: quando já está encerrada, arquivar não muda o
          atendimento, só o lugar onde a conversa mora. */}
      <AlertDialog open={confirmArquivarOpen} onOpenChange={setConfirmArquivarOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Arquivar esta conversa?")}</AlertDialogTitle>
            {!encerrada && (
              <AlertDialogDescription>
                {t(
                  "Arquivar encerra este atendimento e guarda a conversa no histórico. Se o cliente escrever de novo, ela volta.",
                )}
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                arquivar.mutate({
                  conversation_id: conversation.id,
                  expected_revision: conversation.service_revision,
                })
              }
            >
              {t("Arquivar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* A confirmação diz o que ACONTECE ao marcar: a conversa fecha e sai do
          atendente, e o contato fica inutilizado para envio — sem apagar nada.
          Desmarcar é direto no botão porque só relista o que já está lá. */}
      <AlertDialog open={confirmPessoalOpen} onOpenChange={setConfirmPessoalOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Marcar este contato como pessoal?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "A conversa sai do inbox e o contato fica fora da operação: sem IA, sem follow-up, sem campanha e sem envio. O histórico continua no banco e volta à vista ao desmarcar; follow-ups e campanhas cancelados não voltam.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => marcarPessoal.mutate()}>
              {t("Marcar como pessoal")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {tarefaAberta && c?.id && (
        <NovaTarefaDaConversa
          contactId={c.id}
          demandaId={conversation.current_demanda_id ?? null}
          responsavelPadrao={user?.id}
          aoFechar={() => setTarefaAberta(false)}
        />
      )}
    </div>
  );
}
