"use client";

import { BotaoMarcarSemInteresse } from "@/components/contacts/BotaoMarcarSemInteresse";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { CartaoDaCarteira } from "@/components/contacts/CartaoDaCarteira";
import { AgendaDoContato } from "@/components/inbox/AgendaDoContato";
import { Switch } from "@/components/ui/switch";
import { RoteirosDoContato } from "@/components/contacts/RoteirosDoContato";
import { AcervoSearch } from "./AcervoSearch";
import { LeadEnrichment } from "./LeadEnrichment";
import { AnuncioDoContato, type AnuncioDeOrigem, type AnuncioMaisRecente } from "./AnuncioDoContato";
import { UltimasComprasDoContato } from "@/components/contacts/UltimasCompras";
import { CobrancasDoCliente } from "@/components/pagamentos/CobrancasDoCliente";
import { HospedagemDoContato } from "./HospedagemDoContato";
import type { ProspectEnrichment } from "@/lib/prospecting/schema";
import type { PersonalizacaoProspeccao } from "@/lib/prospecting/personalizar";
import type { SituacaoDaRecusaDeOfertas } from "@/lib/lgpd/sem-interesse";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { roleAtLeast } from "@/lib/auth/types";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useT } from "@/hooks/i18n/useT";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Receipt, CaretLeft, CaretRight, EnvelopeSimple, Phone, Plus, SlidersHorizontal, User, X } from "@/lib/ui/icons";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { toast } from "sonner";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { activityLabel, actorLabel, actorShape } from "@/lib/leads/activity-vocabulary";
import { autorDaIntegracao, type IntegracaoDaAtividade } from "@/lib/leads/integracao-da-atividade";
import { soChavesAlteradas } from "@/lib/leads/custom-fields-so-diff";
import { rotuloDaRecorrencia } from "@/lib/leads/valor-recorrente";
import { lerCampoDeMoeda, semAMoeda, valorDoCampoDeMoeda } from "@/lib/leads/campo-de-moeda";
import { MOEDA_PADRAO, formatValorDoNegocio, simboloDaMoeda } from "@/lib/money";
import { ConversationTagsEditor } from "./ConversationTagsEditor";
import { ContactTagsEditor } from "./ContactTagsEditor";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { ChecklistDoCard } from "./ChecklistDoCard";
import { TagsDoLead } from "./TagsDoLead";
import { TarefasDaDemanda } from "./TarefasDaDemanda";
import { FollowupDoContato } from "./FollowupDoContato";
import { DialogoDosModulos } from "./DialogoDosModulos";
import { PainelDoContato } from "./painel-do-contato";
import { SecaoDoPainel } from "./SecaoDoPainel";
import {
  modulosPadrao,
  type IdModuloDaLateral,
  type ModuloDaLateral,
} from "@/lib/inbox/modulos-da-lateral";
import { useDefaultPipeline } from "@/hooks/pipelines/useDefaultPipeline";
import { LoseLeadDialog } from "@/components/kanban/LoseLeadDialog";
import { WinLeadDialog } from "@/components/kanban/WinLeadDialog";
import { diasNaEtapa, montarBarraDeEtapas } from "@/lib/kanban/barra-de-etapas";
import { NewLeadDialog } from "@/components/kanban/NewLeadDialog";
import { MoveToOtherPipelineDialog } from "@/components/kanban/MoveToOtherPipelineDialog";
import { CustomFieldsEditor, type CustomFieldDef } from "@/components/contacts/CustomFieldsEditor";
import { useEditLead } from "@/hooks/kanban/useUpdateLead";
import { useBulkAction } from "@/hooks/kanban/useBulkAction";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { PROXIMO_PASSO_DA_MENSAGEM_NOVA } from "@/lib/atendimento/proximo-passo-padrao";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { NomeDoContatoEditavel } from "./NomeDoContatoEditavel";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { AtalhosDoNegocio } from "@/components/kanban/AtalhosDoCard";
import type { AtalhoDoCard } from "@/lib/leads/atalhos-do-card";
import { AnotacoesDoCliente } from "@/components/inbox/AnotacoesDoCliente";
import { VendasDoNegocio } from "@/components/vendas/VendasDoNegocio";
import { useVendasDoNegocio } from "@/hooks/vendas/useVendasRegistradas";

interface Props {
  conversation: ConversationWithContact | null;
  /**
   * O painel inteiro recolhido (issue #3004): em vez do conteúdo, desenha só o
   * trilho com o botão de expandir — e a tela (`InboxLayout`) devolve a largura
   * ao fio da conversa. São DOIS valores, um estado: `recolhido` diz como
   * desenhar, `onAlternarRecolhido` diz se há controle.
   */
  recolhido?: boolean;
  /**
   * O clique do controle. Só existe na coluna do desktop: o painel do celular
   * abre dentro de um `Sheet`, que já tem o próprio gesto de fechar — por isso o
   * controle é OPCIONAL, como o `showCollapseControl` do menu da esquerda, e o
   * `Sheet` do Inbox não o passa.
   */
  onAlternarRecolhido?: () => void;
  /**
   * Os módulos que ESTA pessoa escolheu mostrar, na ordem dela (#3008), já
   * lidos no servidor (`app/app/inbox/page.tsx`) para o primeiro paint sair
   * certo. Ausente = o padrão do produto, que é a lateral de hoje: quem nunca
   * abriu o diálogo não pode ver a tela mudar por causa desta feature.
   */
  modulosIniciais?: ModuloDaLateral[];
}

interface LeadRow {
  id: string;
  title: string;
  status: string;
  value_cents: number | null;
  /** Com venda registrada o valor é a soma das vendas (migration 9450) — ver `ValorDoNegocio`. */
  valor_pelas_vendas?: boolean;
  /** Mensalidade do negócio (fatia 1 da #3602); `null`/ausente = sem recorrência. */
  recurring_value_cents?: number | null;
  recurring_period?: string | null;
  recurring_months?: number | null;
  currency: string | null;
  updated_at: string;
  /** Entrada na etapa atual e nascimento do negócio: os dias da barra de etapas (`diasNaEtapa`). */
  stage_changed_at?: string | null;
  created_at?: string | null;
  pipeline_id: string;
  custom_fields: Record<string, unknown> | null;
  field_defs: CustomFieldDef[];
  funil_nome: string | null;
  etapa_nome: string | null;
  /** Etiquetas do NEGÓCIO (`crm_leads.tags`) — editáveis na seção `TagsDoLead`. */
  tags?: string[] | null;
  stage_id?: string;
  /** As etapas ativas do funil, na ordem do quadro (rota crm-summary). */
  etapas_do_funil?: Array<{ id: string; name: string; is_won: boolean; is_lost: boolean }>;
  motivos_de_perda?: string[];
  /** `settings.won_reasons` do funil, já pela mesma régua do quadro (#5181). */
  won_reasons?: string[];
  /** `settings.won_reason_required`: só com ele o Inbox pergunta antes de fechar. */
  won_reason_required?: boolean;
  /**
   * Os atalhos do card do funil deste negócio (#3487) — o MODELO de link, como
   * está em `crm_pipelines.settings.atalhos`. O painel do Inbox não tem o quadro
   * em cache, então a rota `crm-summary` manda junto.
   */
  atalhos?: AtalhoDoCard[];
}

interface OrderRow {
  id: string;
  external_id: string | null;
  status: string | null;
  total_cents: number | null;
  currency: string | null;
  created_at: string;
}

interface ActivityRow {
  id: string;
  type: string;
  source_module: string;
  performed_at: string;
  payload: Record<string, unknown> | null;
  /** 0071 — o porquê legível e quem agiu. */
  reason: string | null;
  actor_kind: string | null;
  /**
   * O NOME de quem agiu. `actor_kind` responde "uma pessoa ou o agente?"; esta
   * responde "qual pessoa?" — e é a diferença entre "Transferiu a conversa ·
   * Você/time" e "Transferiu a conversa · Maria Silva", que é a pergunta que o
   * painel existe para responder. `null` é estado declarado (sem service role),
   * e aí a linha volta ao rótulo genérico.
   */
  performed_by_name?: string | null;
  /**
   * Quando um TOKEN de API agiu (#5160): o nome da integração, ou `nome: null`
   * se não deu para ler. `null`/ausente = não foi token, segue o rótulo do ator.
   */
  integracao?: IntegracaoDaAtividade;
}

/**
 * Passo 4 do cap. 5 — a demanda no lugar onde o humano atende.
 *
 * As outras três listas contam o que já aconteceu (negócio, pedido, histórico).
 * Esta conta o que **ainda não acabou**, que é a pergunta que a pessoa do outro
 * lado está fazendo. Sem ela, o atendente encerra a conversa sem saber que a
 * demanda continua aberta e sem próximo passo — e o vazamento só reaparece
 * depois, como número numa métrica que ele não abre.
 */
interface DemandaRow {
  id: string;
  revision: number;
  aberta_em: string;
  origem: string;
  estado: string;
  /** O assunto (o título do item no protótipo); nulo quando ninguém o escreveu. */
  assunto?: string | null;
  proximo_passo: string | null;
  proximo_passo_em: string | null;
  prazo_em: string | null;
}

interface DesfechoDraft {
  conversationId: string;
  contactId: string;
  demandaId: string;
  revision: number;
  desfecho: string;
  salvando: boolean;
}

function EncerrarDemanda({ draft, onAbrir, onAlterar, onFechar, onPronto }: {
  draft: DesfechoDraft | null;
  onAbrir: () => void;
  onAlterar: (patch: Partial<Pick<DesfechoDraft, "desfecho" | "salvando">>) => void;
  onFechar: () => void;
  onPronto: () => void;
}) {
  const t = useT();
  if (!draft) return <Button size="sm" variant="ghost" onClick={onAbrir}>{t("Encerrar demanda")}</Button>;
  return <form className="mt-2 space-y-2" onSubmit={async (event) => {
    event.preventDefault(); onAlterar({ salvando: true });
    try {
      await apiClient.patch(`/api/v1/demandas/${draft.demandaId}`, { action: "encerrar", desfecho: draft.desfecho, expected_revision: draft.revision });
      toast.success(t("Desfecho registrado.")); onFechar(); onPronto();
    } catch { toast.error(t("Não foi possível encerrar. Cancele esta edição e abra novamente para revisar o desfecho.")); onPronto(); }
    finally { onAlterar({ salvando: false }); }
  }}>
    <label className="block">{t("Desfecho")}
      <select aria-label={t("Desfecho da demanda")} className="mt-1 w-full rounded-md border bg-background p-2" value={draft.desfecho} onChange={(e) => onAlterar({ desfecho: e.target.value })}>
        <option value="resolvida">{t("Resolvida")}</option><option value="convertida">{t("Convertida")}</option>
        <option value="nao_procede">{t("Não procede")}</option><option value="encerrada_pelo_cliente">{t("Encerrada pelo cliente")}</option>
        <option value="perdida">{t("Perdida")}</option><option value="expirada_sem_resposta">{t("Expirada sem resposta")}</option>
      </select>
    </label>
    <p>{t("Registra o resultado desta demanda. As conversas dos outros canais permanecem disponíveis.")}</p>
    <Button size="sm" disabled={draft.salvando} type="submit">{t("Confirmar desfecho")}</Button>
    <Button size="sm" variant="ghost" type="button" disabled={draft.salvando} onClick={onFechar}>{t("Cancelar")}</Button>
  </form>;
}

const DESFECHO_LEGIVEL: Record<string, string> = {
  resolvida: "Resolvida", convertida: "Convertida", nao_procede: "Não procede",
  encerrada_pelo_cliente: "Encerrada pelo cliente", perdida: "Perdida", expirada_sem_resposta: "Expirada sem resposta",
};

/** Vocabulário de quem atende, não o do banco. */
const ESTADO_LEGIVEL: Record<string, string> = {
  aberta: "Aberta",
  em_atendimento: "Em atendimento",
  aguardando_cliente: "Aguardando o cliente",
};

function horasDesde(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000));
}

/**
 * Marcar o próximo passo, no lugar onde o atendente já está.
 *
 * Fica FECHADO por padrão: a lista costuma ter mais de uma demanda, e um campo
 * de texto aberto em cada uma transformaria a seção de contexto em formulário.
 * O botão é a promessa; o campo aparece quando alguém aceita.
 *
 * Sem data de propósito nesta superfície. Obrigar hora aqui faria o atendente
 * inventar uma para se livrar do campo — e data inventada é pior que ausente,
 * porque o Radar passa a cobrar no dia errado. A rota aceita
 * `proximo_passo_em`; quem precisa de compromisso datado usa o retorno.
 */
function MarcarProximoPasso({ demandaId, onPronto }: { demandaId: string; onPronto: () => void }) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const passo = texto.trim();
    if (passo.length < 3) return;
    setSalvando(true);
    try {
      await apiClient.patch(`/api/v1/demandas/${demandaId}`, { proximo_passo: passo });
      setAberto(false);
      setTexto("");
      onPronto();
    } catch {
      // Falha NÃO fecha o campo: fechar devolveria a tela ao estado de sucesso
      // e o texto se perderia sem que ninguém tivesse gravado nada.
      toast.error(t("Não consegui salvar o próximo passo. Tente de novo."));
    } finally {
      setSalvando(false);
    }
  }

  if (!aberto) {
    return (
      <Button
        size="sm"
        variant="outline"
        className="max-lg:h-11"
        data-testid="marcar-proximo-passo"
        onClick={() => setAberto(true)}
      >
        {t("Marcar próximo passo")}
      </Button>
    );
  }

  return (
    <div className="mt-1.5 space-y-1.5">
      <input
        autoFocus
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void salvar();
          if (e.key === "Escape") setAberto(false);
        }}
        maxLength={500}
        placeholder={t("O que acontece a seguir?")}
        aria-label={t("Próximo passo desta demanda")}
        data-testid="campo-proximo-passo"
        className="w-full rounded-md border border-input bg-background px-2 py-1 text-base focus:outline-hidden focus:ring-1 focus:ring-ring md:text-xs"
      />
      <div className="flex gap-1.5">
        <Button
          size="sm"
          className="h-11 text-xs lg:h-7"
          disabled={salvando || texto.trim().length < 3}
          data-testid="salvar-proximo-passo"
          onClick={() => void salvar()}
        >
          {salvando ? t("Salvando…") : t("Salvar")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-11 text-xs lg:h-7"
          onClick={() => setAberto(false)}
        >
          {t("Cancelar")}
        </Button>
      </div>
    </div>
  );
}

function formatMoney(cents: number | null, currency: string | null): string {
  if (cents == null) return "—";
  const cur = currency ?? "BRL";
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: cur }).format(
      cents / 100,
    );
  } catch {
    return `${(cents / 100).toFixed(2)} ${cur}`;
  }
}

function shortDate(iso: string, locale: Locale): string {
  return format(new Date(iso), "dd/MM/yy HH:mm", { locale: locale });
}

/**
 * O que cada seção mostra quando não tem lista para mostrar.
 *
 * Peça única porque são TRÊS seções tomando a MESMA decisão — e foi por essa
 * decisão viver repetida em três lugares que as três mentiam juntas.
 *
 * Fora do componente de propósito: declarada dentro do corpo, ela vira um tipo
 * novo a cada render e o React remonta a peça inteira. O linter reprovou, com
 * razão — e eu tinha notado o cheiro e seguido em frente.
 *
 * Erro sem saída também é beco, por isso o botão.
 */
function SemLista({
  vazio,
  erro,
  onTentarDeNovo,
}: {
  vazio: string;
  erro: boolean;
  onTentarDeNovo: () => void;
}) {
  const t = useT();
  if (!erro) return <p className="mt-2 text-xs text-muted-foreground">{t(vazio)}</p>;
  return (
    <div className="mt-2 space-y-1">
      <p className="text-xs text-error-fg">{t("Não consegui ler estes dados.")}</p>
      <Button size="sm" variant="outline" onClick={onTentarDeNovo}>
        {t("Tentar de novo")}
      </Button>
    </div>
  );
}

/**
 * Só os campos do funil, no lugar onde a conversa acontece.
 *
 * Título e valor já têm casa no dossiê. Quem atende descobre o dado
 * customizado (CPF, plano, endereço) aqui — e tinha de ir no Kanban gravar.
 * As tags do negócio ficam na seção "Tags do lead" (`TagsDoLead`).
 */
/**
 * O banco guarda `open`/`won`/`lost`; a tela mostrava a palavra crua (#943).
 *
 * ⚠️ NÃO troque "Ganho"/"Perdido" por `crm_pipelines.vocabulary` sem antes
 * mudar o que essa coluna guarda. O DEFAULT dela é o de e-commerce (`won:
 * Pago`, `lost: Cancelado`, supabase/baseline.sql) e nenhum caminho normal a
 * reescreve: o onboarding troca só as ETAPAS pelo quadro do ramo
 * (`fn_aplicar_quadro_do_onboarding` atualiza nome e slug do funil), e
 * `POST /api/v1/pipelines` não a preenche — quem escreve é só a tela Etapas do
 * funil, à mão. Lida daqui, ela faria uma clínica recém-instalada ver "Pago"
 * ao lado de "Consulta marcada". Guardado em
 * tests/unit/inbox-leads-recentes-com-funil.test.tsx.
 */
const STATUS_DO_LEAD: Record<string, string> = { open: "Aberto", won: "Ganho", lost: "Perdido" };

/**
 * O painel abriu antes de alguém ligar `won_reason_required` (#5181, revisão).
 *
 * O `crm-summary` em mãos ainda diz que o funil não pergunta, então o seletor
 * vai pelo `/bulk`; o servidor, que é quem manda, recusa com
 * `required_fields_missing` e põe `won_reason` em `details.faltando`. É este
 * sinal que faz o painel reler a regra e abrir a caixa do motivo.
 */
function faltouMotivoDoGanho(erro: unknown, leadId: string): boolean {
  if (!(erro instanceof ApiError) || erro.code !== "required_fields_missing") return false;
  // O `/bulk` devolve `details.faltando` indexado pelo id do negócio
  // (`faltandoPorCard`); uma lista solta também é aceita.
  const bruto = erro.details?.faltando;
  const faltando = Array.isArray(bruto)
    ? bruto
    : bruto && typeof bruto === "object"
      ? (bruto as Record<string, unknown>)[leadId]
      : undefined;
  return Array.isArray(faltando) && faltando.some((c) => (c as { chave?: unknown } | null)?.chave === "won_reason");
}

/**
 * As iniciais do avatar do topo fixo (#5472, item 7).
 *
 * O CRM não guarda foto de contato, então o "avatar" é o círculo com a inicial
 * do primeiro e do último nome — o mesmo desenho que os avatares de equipe já
 * usam. Nome com uma palavra só devolve uma letra; nome vazio, nenhuma (e o
 * círculo fica vazio, nunca com "undefined").
 */
function iniciaisDoNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "";
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "";
  return `${primeira}${ultima}`.toUpperCase();
}

/**
 * "LEADS RECENTES" — a lista do protótipo dentro de "Últimas compras e pedidos"
 * (título à esquerda, valor à direita). Tocar num lead o põe em destaque (a
 * escolha que antes morava no bloco do lead). Funil, etapa e status (#943)
 * seguem na dica e no texto para leitor de tela: dois leads de mesmo título
 * continuam distinguíveis.
 */
function LeadsRecentes({
  leads,
  ativoId,
  onSelecionar,
  moedaDaOrg,
}: {
  leads: LeadRow[];
  ativoId: string | null;
  onSelecionar: (id: string) => void;
  moedaDaOrg: string;
}) {
  const t = useT();
  const ativo = leads.find((l) => l.id === ativoId)?.id ?? leads[0]?.id;
  return (
    <div className="grid gap-1.5">
      <h3 className="font-sans text-xs font-semibold text-text">{t("Leads recentes")}</h3>
      <ul className="grid gap-0.5 text-xs">
        {leads.map((l) => {
          const onde = `${ondeEstaOLead(l)} · ${t(STATUS_DO_LEAD[l.status] ?? l.status)}`;
          const recorrente = rotuloDaRecorrencia(l.recurring_value_cents, l.recurring_period, l.currency ?? "BRL", {
            sufixo: t("/mês"),
          });
          return (
            <li key={l.id}>
              <button
                type="button"
                data-testid={`inbox-lead-${l.id}`}
                aria-pressed={l.id === ativo}
                title={onde}
                onClick={() => onSelecionar(l.id)}
                className={cn(
                  "flex w-full min-w-0 items-baseline justify-between gap-2 rounded-sm py-0.5 text-left hover:bg-surface-elevated",
                  l.id === ativo && "font-semibold",
                )}
              >
                <span className="min-w-0 truncate">{l.title}</span>
                <span className="sr-only">{onde}</span>
                <span className="shrink-0 tabular-nums text-text-muted">
                  {formatMoney(l.value_cents, l.currency ?? moedaDaOrg)}
                  {recorrente && (
                    <span className="ml-1" data-testid={`inbox-lead-recorrente-${l.id}`}>
                      + {recorrente}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "Funil · Etapa" — sem isto dois leads de mesmo título ficam idênticos (#943). */
function ondeEstaOLead(l: LeadRow): string {
  return [l.funil_nome, l.etapa_nome].filter(Boolean).join(" · ");
}

/**
 * `line-clamp-2`, não `truncate` — e a diferença não depende de medir pixel.
 *
 * `truncate` corta numa linha só, e corte de texto some pela DIREITA: a metade
 * perdida é sempre a ETAPA, que é justamente a que diz onde o negócio está.
 * "Funil de Vendas Consultivas B2B · Proposta enviada" nesta coluna de 296px
 * viraria "Funil de Vendas Consul…" — o operador lê o funil, que ele já sabia,
 * e perde a etapa, que é o dado novo. A medida por ferramenta diria a partir de
 * QUE largura isso acontece; não muda QUAL metade morre, que é o defeito.
 *
 * Duas linhas dobram o orçamento sem mexer no texto (mesmo uso que
 * `Composer.tsx:259` e `MessageBubble.tsx:193` já fazem), e o `title` devolve a
 * frase inteira no hover para o resto — com o nome do funil cortado não há
 * outro lugar na tela onde lê-lo.
 *
 * ⚠️ NÃO medido: a largura em que a segunda linha também estoura, e o
 * comportamento em tela de celular (onde não há hover). Fica para quem rodar a
 * spec de tela com `getBoundingClientRect`.
 */
const CLASSES_DE_ONDE_ESTA = "line-clamp-2 text-muted-foreground";

/**
 * O LEAD EM DESTAQUE — a seção "Lead em destaque" do protótipo aprovado
 * (`contactPanel` › `sideSec('negocio', …)`), na ordem dele: título, valor
 * grande, valor previsto editável ao lado dos dias na etapa, a barra "etapa N
 * de M", o "Mover para" e os botões Abrir no funil / Levar para outro funil /
 * Novo lead.
 *
 * Nada de seletor novo nem de gravação nova: a etapa continua sendo o
 * `EtapaDoNegocio` (mesma rota `/api/v1/leads/bulk`, ação `move`), o valor o
 * `ValorDoNegocio` (#4546), a troca de funil o `LevarParaOutroFunil`. O que o
 * protótipo não tem e o app tem — as vendas registradas (#5124), as tags do
 * negócio (só leitura) e a escolha entre vários negócios do contato — fica no
 * pé da mesma seção, no mesmo padrão.
 *
 * A ETAPA DO NEGÓCIO aparece uma vez só na tela (#5472, item 8): duplicar o
 * seletor daria dois combobox com o mesmo nome acessível e duas leituras do
 * mesmo negócio.
 *
 * ABRIR O NEGÓCIO NO QUADRO DO FUNIL (issue #3004): a rota do funil entende
 * `?lead=`, o MESMO parâmetro que `app/app/leads/[id]/page.tsx` já usa para
 * jogar quem chega pela captação direto no negócio (`KanbanBoard.leadInicial`
 * abre o dossiê do card). Aqui só se reusa essa âncora com o `pipeline_id` do
 * negócio ativo — nada novo de rota, nada de quadro reimplementado.
 */
function LeadEmDestaque({
  leads,
  selecionadoId,
  onSalvo,
  podeLevarParaOutroFunil,
  podeEditarValor,
  moedaDaOrg,
  onTrocouDeNegocio,
  novoLead,
}: {
  leads: LeadRow[];
  selecionadoId: string | null;
  /** A escolha do lead em destaque mora em "Leads recentes" (seção de compras). */
  onSelecionar?: (id: string) => void;
  onSalvo: () => void;
  /** Mesmo portão do Kanban (`pipeline.move_card`) — ver `LevarParaOutroFunil`. */
  podeLevarParaOutroFunil: boolean;
  /** O MESMO piso de editar o card (`agent`+) — ver `ValorDoNegocio`. */
  podeEditarValor: boolean;
  /** Moeda da organização, reserva de `lead.currency` no valor do negócio. */
  moedaDaOrg: string;
  /** Recarrega o resumo e deixa o negócio NOVO (se algum nasceu) virar o ativo. */
  onTrocouDeNegocio: () => void;
  /** O botão "Novo negócio" — o diálogo é do painel, montado fora dos módulos. */
  novoLead: ReactNode;
}) {
  const t = useT();
  const ativo = leads.find((l) => l.id === selecionadoId) ?? leads[0]!;
  const status = (l: LeadRow) => t(STATUS_DO_LEAD[l.status] ?? l.status);
  /**
   * A MENSALIDADE do negócio, ao lado do valor único (fatia 1 da #3602).
   *
   * A régua é a mesma do card (`rotuloDaRecorrencia`), e `null` quando não há
   * recorrência: negócio de valor único continua mostrando um número só — a
   * mesma tela de antes. `sufixo` entra traduzido porque a frase é da tela, e a
   * regra de qual texto cabe em qual periodicidade é do módulo puro.
   */
  const recorrenteDoNegocio = (l: LeadRow) =>
    rotuloDaRecorrencia(l.recurring_value_cents, l.recurring_period, l.currency ?? "BRL", {
      sufixo: t("/mês"),
    });
  const moeda = ativo.currency ?? moedaDaOrg;
  const dias = diasNaEtapa(ativo);
  // A barra do protótipo ("etapa 2 de 5"): só as etapas ABERTAS contam, a mesma
  // régua da barra do dossiê (`montarBarraDeEtapas`). Negócio já ganho ou
  // perdido não está em etapa nenhuma dessa fila, e a barra não aparece.
  const barra = ativo.stage_id ? montarBarraDeEtapas(ativo.etapas_do_funil ?? [], ativo.stage_id) : null;
  const etapaAtual = barra?.passos.find((p) => p.estado === "atual") ?? null;
  const recorrenteAtivo = recorrenteDoNegocio(ativo);

  return (
    <div className="grid min-w-0 gap-3" data-testid="inbox-negocio-em-destaque">
      <div className="min-w-0" data-testid={leads.length === 1 ? "inbox-lead-unico" : undefined}>
        <p className="truncate text-sm font-semibold text-text" title={ativo.title}>
          {ativo.title}
        </p>
        <p
          className="font-display text-[22px] leading-tight font-[650] tabular-nums text-text"
          data-testid={leads.length === 1 ? "inbox-lead-unico-valor" : "inbox-lead-valor"}
        >
          {formatMoney(ativo.value_cents, moeda)}
          {/* A MENSALIDADE ao lado do valor único (fatia 1 da #3602): os dois
              aparecem, e o negócio de valor único fica sem este trecho — nada
              de "/mês" inventado. */}
          {recorrenteAtivo && (
            <span
              className="ml-1.5 align-middle font-sans text-xs font-normal text-text-muted"
              // Com vários negócios a mesma mensalidade aparece também na
              // lista "Leads recentes", que leva o id: aqui só no caso de um.
              data-testid={leads.length === 1 ? `inbox-lead-recorrente-${ativo.id}` : undefined}
            >
              + {recorrenteAtivo}
            </span>
          )}
        </p>
        <p className={cn(CLASSES_DE_ONDE_ESTA, "text-xs")} title={ondeEstaOLead(ativo)}>
          {ondeEstaOLead(ativo)} · {status(ativo)}
        </p>
      </div>

      <ValorDoNegocio
        key={`valor-${ativo.id}`}
        lead={ativo}
        moeda={moeda}
        podeEditar={podeEditarValor}
        onSalvo={onSalvo}
        dias={dias}
      />

      {barra && etapaAtual && (
        <div className="grid gap-2" data-testid="inbox-barra-de-etapas">
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate">{etapaAtual.nome}</span>
            <span className="shrink-0 text-text-muted">
              {t("etapa {n} de {total}")
                .replace("{n}", String(barra.posicaoAtual))
                .replace("{total}", String(barra.total))}
            </span>
          </div>
          <div className="flex gap-1" aria-hidden>
            {barra.passos.map((passo) => (
              <span
                key={passo.id}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  passo.estado === "anterior" && "bg-text",
                  passo.estado === "atual" && "bg-ouro",
                  passo.estado === "seguinte" && "bg-border",
                )}
              />
            ))}
          </div>
        </div>
      )}

      <EtapaDoNegocio key={`etapa-${ativo.id}`} lead={ativo} onMovido={onSalvo} />

      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href={`/app/pipelines/${ativo.pipeline_id}?lead=${ativo.id}`} data-testid="inbox-abrir-no-funil">
            {t("Abrir no funil")}
          </Link>
        </Button>
        <LevarParaOutroFunil
          key={`levar-${ativo.id}`}
          lead={ativo}
          podeLevar={podeLevarParaOutroFunil}
          onTrocouDeNegocio={onTrocouDeNegocio}
        />
        {/* "Registrar venda" na linha de ações do lead, depois de "Levar para
            outro funil" (protótipo). As vendas já registradas aparecem logo
            abaixo, só quando existem (#5124: uma porta só para "quanto vendeu"). */}
        <VendasDoNegocio
          key={`venda-${ativo.id}`}
          leadId={ativo.id}
          titulo={ativo.title}
          moeda={moeda.toUpperCase()}
          somenteLeitura={!podeEditarValor}
          aoMudar={onSalvo}
          parte="botao"
        />
        {novoLead}
      </div>

      <div data-testid="inbox-vendas">
        <VendasDoNegocio
          leadId={ativo.id}
          titulo={ativo.title}
          moeda={moeda.toUpperCase()}
          somenteLeitura={!podeEditarValor}
          aoMudar={onSalvo}
          compacto
          parte="lista"
        />
      </div>

    </div>
  );
}

/**
 * O VALOR DO NEGÓCIO — editável, no bloco do card (issue #4546).
 *
 * O painel já mostrava o valor em "Negócios recentes", mas SEMPRE para leitura:
 * preencher ou corrigir exigia sair da conversa, abrir o card no funil e voltar.
 * Na prática a venda fechava na conversa e o valor ficava em branco — o que
 * mente na previsão do funil, nas metas por vendedor e no Faturamento, que leem
 * o `value_cents` OFICIAL do negócio. É este campo que o alimenta.
 *
 * Nada de gravação nova: o caminho é o do quadro — `useEditLead`
 * (`PATCH /api/v1/leads/[id]`), cuja rota já aceita `value_cents` e cujo handler
 * já registra a edição na timeline do negócio (`lead_edited`, «o valor»). E nada
 * de máscara nova: a leitura é `lerCampoDeMoeda` e o eco é `formatValorDoNegocio`
 * (`lib/leads/campo-de-moeda.ts` / `lib/money.ts`), os mesmos do dossiê.
 *
 * PERMISSÃO: o piso é o de EDITAR O CARD — `agent`+, a mesma régua que
 * `resolveAuthDual({ role: "agent" })` cobra no `PATCH` e que o quadro usa. Quem
 * está abaixo vê o valor e só. O portão chega como prop (e não por
 * `usePermission`) pelo mesmo motivo do `LevarParaOutroFunil`: os dublês de
 * `useAuth` dos testes do painel não expõem aquele hook.
 *
 * CAMPO VAZIO NÃO APAGA: apagar o valor existente em silêncio é o efeito que
 * ninguém pediu. Vazio (ou sem número) recusa o salvamento e avisa.
 */
function ValorDoNegocio({
  lead,
  moeda,
  podeEditar,
  onSalvo,
  dias,
}: {
  lead: LeadRow;
  /** A moeda do NEGÓCIO; a da organização é a reserva (ver `LeadEmDestaque`). */
  moeda: string;
  /** `agent`+ — o MESMO piso de editar o card. */
  podeEditar: boolean;
  onSalvo: () => void;
  /** Dias na etapa atual (`diasNaEtapa`), a outra metade da linha do protótipo. */
  dias: number | null;
}) {
  const t = useT();
  const edit = useEditLead(lead.pipeline_id);
  // Uma porta só para "quanto vendeu" (#5124): o bloco Vendas, com "Registrar
  // venda" em cima e as vendas embaixo. O campo ao lado é a ESTIMATIVA, e só
  // existe enquanto o negócio não tem venda (doc 413, resposta B): ela alimenta
  // a previsão do funil, as metas e o Faturamento. Com venda, o valor é a soma
  // (gatilho da 9450) e o campo some. O critério é o do `EditLeadDialog`: a
  // lista OU a coluna do negócio, para o campo não piscar enquanto a lista carrega.
  const { data: vendas } = useVendasDoNegocio(lead.id);
  const temVenda = (Array.isArray(vendas) && vendas.length > 0) || lead.valor_pelas_vendas === true;
  // O símbolo fica colado ao lado do campo (o `input-affix` do protótipo); no
  // campo vai só o número, na régua da moeda («1.234,56»).
  const noCampo = (cents: number) => semAMoeda(valorDoCampoDeMoeda(cents / 100, moeda), moeda);
  const textoDoBanco = lead.value_cents == null ? "" : noCampo(lead.value_cents);
  // A estimativa salva pode ser relida pelo resumo ou ao apagar a última venda
  // (decisão 2B do doc 396). Nenhuma das duas respostas troca o rascunho que a
  // pessoa está digitando.
  const [salvo, setSalvo] = useState(textoDoBanco);
  const [rascunho, setRascunho] = useState<string | null>(null);
  const texto = rascunho ?? salvo;
  const [textoCarregado, setTextoCarregado] = useState(textoDoBanco);
  if (textoCarregado !== textoDoBanco) {
    setTextoCarregado(textoDoBanco);
    setSalvo(textoDoBanco);
  }
  const [erro, setErro] = useState<string | null>(null);
  // O eco do quadro: dinheiro nunca é interpretado em silêncio.
  const entendido = texto.trim() === "" ? null : lerCampoDeMoeda(texto, moeda);
  // O protótipo mostra só o campo: o "Salvar" aparece quando há o que salvar
  // (o Enter no campo grava do mesmo jeito).
  const mexido = texto !== textoCarregado || erro !== null;

  async function salvar() {
    if (edit.isPending) return;
    if (texto.trim() === "") {
      setErro(t("Informe o valor."));
      return;
    }
    const cents = lerCampoDeMoeda(texto, moeda);
    if (cents === null) {
      setErro(t("Valor inválido"));
      return;
    }
    setErro(null);
    try {
      await edit.mutateAsync({ leadId: lead.id, patch: { value_cents: cents } });
      // O que acabou de gravar fica escrito na régua da moeda — «1.234,56».
      const gravado = noCampo(cents);
      setSalvo(gravado);
      setTextoCarregado(gravado);
      setRascunho((current) => current === rascunho ? null : current);
      toast.success(t("Valor atualizado."));
      onSalvo();
    } catch {
      // o hook já mostrou o erro
    }
  }

  const previsto = temVenda ? null : podeEditar ? (
    <div className="min-w-0 space-y-1">
      <label className="block text-[13px] font-semibold text-text" htmlFor={`valor-${lead.id}`}>
        {t("Valor previsto")}
      </label>
      {/* O `input-affix` do protótipo: o símbolo da moeda colado no campo. */}
      <div className="flex h-10 min-w-0 items-stretch overflow-hidden rounded-md border border-border-control bg-surface focus-within:ring-2 focus-within:ring-ring">
        <span className="flex shrink-0 items-center border-r border-border bg-muted px-2.5 text-[13px] text-text-muted" aria-hidden>
          {simboloDaMoeda(moeda)}
        </span>
        <input
          id={`valor-${lead.id}`}
          data-testid="inbox-valor-input"
          className="min-w-0 flex-1 bg-transparent px-2.5 text-base tabular-nums text-text outline-hidden md:text-sm"
          inputMode="decimal"
          placeholder="0,00"
          value={texto}
          aria-invalid={erro ? true : undefined}
          onChange={(e) => {
            const value = e.target.value;
            setRascunho(!edit.isPending && value === salvo ? null : value);
            setErro(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void salvar();
            }
          }}
        />
      </div>
      {entendido !== null && mexido && (
        <p className="text-[11px] text-muted-foreground">= {formatValorDoNegocio(entendido, moeda)}</p>
      )}
      {erro && <p className="text-[11px] text-error-fg">{erro}</p>}
      {mexido && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          data-testid="inbox-valor-salvar"
          disabled={edit.isPending}
          onClick={() => void salvar()}
        >
          {t("Salvar")}
        </Button>
      )}
    </div>
  ) : (
    <div className="min-w-0 space-y-1">
      <span className="block text-[13px] font-semibold text-text">{t("Valor previsto")}</span>
      <p className="text-sm tabular-nums" data-testid="inbox-valor-somente-leitura">
        {formatMoney(lead.value_cents, lead.currency)}
      </p>
    </div>
  );

  if (!previsto && dias === null) return null;

  return (
    <div className="grid grid-cols-2 items-start gap-2" data-testid="inbox-valor-do-negocio">
      {previsto}
      {dias !== null && (
        <div className="min-w-0 space-y-1">
          <span className="block text-[13px] font-semibold text-text">{t("Dias na etapa atual")}</span>
          <b className="block pt-1.5 text-lg leading-none tabular-nums" data-testid="inbox-dias-na-etapa">
            {dias}
          </b>
        </div>
      )}
    </div>
  );
}

/**
 * Mover o negócio de etapa SEM sair da conversa — ex.: passar a "Pedido
 * confirmado" quando o cliente confirma pelo WhatsApp. Antes só dava pelo quadro
 * do funil: quem atendia tinha de sair da conversa, achar o card e arrastá-lo.
 *
 * Usa o MESMO caminho do "Mover para…" do quadro (`/api/v1/leads/bulk`, que
 * posiciona o card no banco e emite atividade, evento e auditoria), então a
 * etapa que avisa na Central avisa igual. A etapa de PERDA aparece também, mas
 * não move direto: ela pede o motivo, então abre o mesmo `LoseLeadDialog` do
 * quadro (issue #2871). A de GANHO só pede motivo quando o funil liga
 * `settings.won_reason_required` (#5181, item 2): aí abre o mesmo
 * `WinLeadDialog` do card e move pelo `POST /leads/[id]/move`, a escrita do
 * quadro — o `/win` fecharia o negócio mas perderia `lead.stage_changed`.
 */
function EtapaDoNegocio({
  lead,
  onMovido,
}: {
  lead: LeadRow;
  onMovido: () => void;
}) {
  const t = useT();
  const mover = useBulkAction(lead.pipeline_id);
  const qc = useQueryClient();
  const [perdendo, setPerdendo] = useState(false);
  const [ganhando, setGanhando] = useState(false);
  /**
   * A etapa de ganho escolhida no seletor. O diálogo é UM só e não conhece o
   * `<Select>`: ele devolve o motivo, e quem escreve é esta função — pelo
   * `/move`, com o `stage_id` que a pessoa clicou.
   */
  const [etapaDeGanho, setEtapaDeGanho] = useState<string | null>(null);
  /**
   * A etapa que o LOTE recusou por falta de motivo (#5181, revisão). Ela abre
   * a caixa quando a releitura do resumo confirma que o funil passou a exigir
   * o motivo; antes disso a `exigido` do diálogo ainda seria a velha.
   */
  const [etapaDeGanhoPendente, setEtapaDeGanhoPendente] = useState<string | null>(null);
  const etapas = lead.etapas_do_funil ?? [];
  const exigeMotivoDoGanho = lead.won_reason_required === true;

  useEffect(() => {
    if (etapaDeGanhoPendente && lead.won_reason_required === true) {
      setEtapaDeGanho(etapaDeGanhoPendente);
      setGanhando(true);
      setEtapaDeGanhoPendente(null);
    }
  }, [etapaDeGanhoPendente, lead.won_reason_required]);

  if (!lead.stage_id || etapas.length === 0) return null;

  async function escolher(stageId: string) {
    if (stageId === lead.stage_id) return;
    const destino = etapas.find((e) => e.id === stageId);
    if (destino?.is_lost) {
      setPerdendo(true);
      return;
    }
    if (destino?.is_won && exigeMotivoDoGanho) {
      setEtapaDeGanhoPendente(null);
      setEtapaDeGanho(stageId);
      setGanhando(true);
      return;
    }
    try {
      await mover.mutateAsync({ action: "move", lead_ids: [lead.id], params: { stage_id: stageId } });
      toast.success(t("Etapa atualizada."));
      onMovido();
    } catch (erro) {
      if (faltouMotivoDoGanho(erro, lead.id)) {
        // A regra mudou no servidor desde a leitura do resumo: relê e abre a
        // caixa quando `won_reason_required` chegar como true.
        setEtapaDeGanhoPendente(stageId);
        onMovido();
        return;
      }
      // o hook já mostrou o erro
    }
  }

  /**
   * A escrita do ganho pelo Inbox, quando o funil exige o motivo.
   *
   * O `WinLeadDialog` NÃO fecha pelo `/win` aqui: `/win` emite `lead.won` mas
   * não `lead.stage_changed`, e a etapa que avisa na Central deixaria de
   * avisar. O `/move` já aceita `won_reason`, grava na MESMA escrita e emite o
   * evento de etapa — é o caminho do quadro. O `expected_updated_at` é o do
   * resumo que o painel mostra; se o negócio mudou no meio, o 409 aparece na
   * caixa e o painel relê.
   */
  async function ganharComMotivo(wonReason: string) {
    if (!etapaDeGanho) return;

    // A LEITURA MAIS NOVA MANDA. Depois de um 409 o painel relê o resumo, e o
    // `lead` desta renderização pode já estar fechado por outra pessoa ou
    // apontar para uma etapa que deixou de ser a de ganho. Escrever aqui
    // sobrescreveria o motivo de quem ganhou antes (e emitiria um
    // `stage_changed` de ida e volta para a mesma etapa), ou moveria o
    // negócio para uma etapa que já não fecha como ganho.
    const destino = etapas.find((e) => e.id === etapaDeGanho);
    // Só o GANHO de outra pessoa bloqueia: um negócio perdido pode virar
    // ganho de propósito (o cliente voltou, o resultado foi marcado errado).
    if (lead.status === "won" || lead.stage_id === etapaDeGanho) {
      toast.error(
        t("Este negócio já está encerrado. Confira o estado atual antes de tentar de novo."),
      );
      setGanhando(false);
      setEtapaDeGanho(null);
      return;
    }
    if (!destino?.is_won) {
      toast.error(t("A etapa de ganho deste funil mudou. Escolha a etapa de novo."));
      setGanhando(false);
      setEtapaDeGanho(null);
      return;
    }

    try {
      await apiClient.post(`/api/v1/leads/${lead.id}/move`, {
        stage_id: etapaDeGanho,
        expected_updated_at: lead.updated_at,
        won_reason: wonReason,
      });
      // O painel do Inbox relê sozinho, mas o quadro e a lista do funil moram
      // no cache `["board", pipelineId]`; sem esta invalidação, quem acabou de
      // ganhar pela conversa volta ao funil e ainda vê o card aberto.
      qc.invalidateQueries({ queryKey: ["board", lead.pipeline_id] });
    } catch (erro) {
      // Relê em TODO erro: a lista do funil pode ter mudado entre abrir e
      // confirmar (é o caso do won_reason_invalid), e a caixa precisa das
      // opções novas para a segunda tentativa. O erro sobe para o diálogo,
      // que mostra o texto do servidor ou o toast dos outros casos.
      onMovido();
      throw erro;
    }
  }

  return (
    <div className="space-y-1.5" data-testid="inbox-etapa-do-negocio">
      {/* O "Mover para" do protótipo. A barra "etapa N de M" e os dias na
          etapa ficam logo acima, no `LeadEmDestaque` — este bloco é só o
          seletor (ganho e perda continuam nele, com os motivos). */}
      <label className="block text-[13px] font-semibold text-text" htmlFor={`etapa-${lead.id}`}>
        {t("Mover para")}
      </label>
      <Select value={lead.stage_id} onValueChange={(v) => void escolher(v)} disabled={mover.isPending}>
        <SelectTrigger id={`etapa-${lead.id}`} className="h-10 w-full text-sm" data-testid="inbox-etapa-select">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {etapas.map((e) => (
            <SelectItem key={e.id} value={e.id} className="text-sm">
              {e.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <LoseLeadDialog
        open={perdendo}
        onOpenChange={setPerdendo}
        leadId={lead.id}
        leadLabel={lead.title}
        pipelineId={lead.pipeline_id}
        onPerdido={onMovido}
        motivos={lead.motivos_de_perda}
      />
      {/*
        A JANELA DO GANHO É A MESMA DO CARD (#5181, item 2) — não uma segunda
        caixa. O funil só a vê quando `won_reason_required` está ligado; sem
        isso o caminho continua o movimento direto pelo lote, como antes. O
        `onConfirm` manda a escrita para o `/move` (e não para o `/win`), que
        preserva `lead.stage_changed`.
      */}
      <WinLeadDialog
        open={ganhando}
        onOpenChange={(aberto) => {
          setGanhando(aberto);
          if (!aberto) setEtapaDeGanho(null);
        }}
        leadId={lead.id}
        pipelineId={lead.pipeline_id}
        leadLabel={lead.title}
        motivos={lead.won_reasons ?? []}
        exigido={exigeMotivoDoGanho}
        onConfirm={ganharComMotivo}
        onGanho={onMovido}
      />
    </div>
  );
}

/**
 * "Levar para outro funil" no lead ATIVO da conversa — o que faltava ao lado de
 * "Etapa do funil". Antes, mudar de funil exigia sair, abrir o Kanban, achar o
 * card e usar a mesma ação lá.
 *
 * Nada de transferência é reimplementado aqui: abre o MESMO diálogo do quadro
 * (`components/kanban/MoveToOtherPipelineDialog`, o que `KanbanCardActions`
 * usa), que por sua vez reusa `useMoveLeadToPipeline` / `useDestinosDeFunil` e a
 * rota `POST /api/v1/leads/[id]/clone` — a rota cria o negócio no funil destino
 * (na etapa de entrada escolhida, ou na primeira aberta quando ninguém escolhe,
 * issue #3643) e encerra a origem com o motivo canônico.
 *
 * O portão é o do Kanban: `pipeline.move_card` (agent+) — a MESMA chave de
 * `usePermission` em `KanbanCardActions` e o mesmo piso que `POST /clone` exige
 * (`requireRole("agent")`). Aqui a régua entra escrita como `roleAtLeast` porque
 * este painel já resolve `podeCriarTarefa` assim (o `usePermission` não sobrevive
 * aos dublês de `useAuth` dos testes do painel); a semântica é idêntica — floor
 * `agent` mais o atalho do platform admin. Mostrar a ação a quem o servidor
 * recusaria seria prometer o que não se cumpre.
 *
 * O erro sai como toast pelo `onError` do hook (o próprio `showApiError` do
 * quadro, em `ApiErrorToast`), e o diálogo fica ABERTO para o operador ler e
 * corrigir — igual ao card.
 */
function LevarParaOutroFunil({
  lead,
  podeLevar,
  onTrocouDeNegocio,
}: {
  lead: LeadRow;
  podeLevar: boolean;
  onTrocouDeNegocio: () => void;
}) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  if (!podeLevar) return null;

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid="inbox-levar-para-outro-funil"
        onClick={() => setAberto(true)}
      >
        {t("Levar para outro funil")}
      </Button>
      <MoveToOtherPipelineDialog
        open={aberto}
        onOpenChange={(next) => {
          setAberto(next);
          // Fechar — confirmar OU cancelar — relê o resumo: quem decide se a
          // seleção muda é o diff de ids em `load`, não este evento. Assim um
          // cancelamento não troca o negócio ativo por engano.
          if (!next) onTrocouDeNegocio();
        }}
        leadId={lead.id}
        pipelineId={lead.pipeline_id}
      />
    </>
  );
}

function CamposDoFunil({
  leadId,
  pipelineId,
  fieldDefs,
  valores,
  onSalvo,
}: {
  leadId: string;
  pipelineId: string;
  fieldDefs: CustomFieldDef[];
  valores: Record<string, unknown> | null;
  onSalvo: () => void;
}) {
  const t = useT();
  const edit = useEditLead(pipelineId);
  const [customFields, setCustomFields] = useState(valores ?? {});
  const [camposCarregados, setCamposCarregados] = useState(valores ?? {});
  const [valoresRecebidos, setValoresRecebidos] = useState(valores);

  // A summary refresh can include edits by another operator or the agent.
  // Adopt the latest saved values while keeping the fields edited here (#2132).
  if (valoresRecebidos !== valores) {
    const draft = soChavesAlteradas(camposCarregados, customFields);
    setValoresRecebidos(valores);
    setCamposCarregados(valores ?? {});
    setCustomFields({ ...valores, ...draft });
  }

  // A divisão do protótipo (`CAMPOS_BLOCO`): os campos já preenchidos à vista
  // e os vazios recolhidos em "Campos vazios (N)". A régua é o valor CARREGADO:
  // digitar num campo vazio não o tira do lugar enquanto a pessoa escreve.
  const temValor = (k: string) => {
    const v = camposCarregados[k];
    return v !== null && v !== undefined && !(typeof v === "string" && v.trim() === "") && !(Array.isArray(v) && v.length === 0);
  };
  const cheios = fieldDefs.filter((fd) => temValor(fd.key));
  const vazios = fieldDefs.filter((fd) => !temValor(fd.key));
  const cabecalho = (
    <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[13px] leading-tight font-semibold text-text">
      <span>{t("Campos do lead")}</span>
      {/* Protótipo: a contagem à direita do título e o "Gerenciar campos" na
          linha de baixo, também à direita. */}
      {fieldDefs.length > 0 && (
        <>
          <span className="ml-auto text-[13px] font-medium text-text-muted">
            {t("{n} de {total} preenchidos")
              .replace("{n}", String(cheios.length))
              .replace("{total}", String(fieldDefs.length))}
          </span>
          <span className="basis-full" aria-hidden />
        </>
      )}
      {/* "Gerenciar campos" leva a Configurações › Funis, onde os campos de
          cada funil são criados e ordenados. */}
      <Button asChild size="sm" variant="ghost" className="ml-auto px-2 font-semibold text-text">
        <Link href="/app/settings/tenant/pipelines">
          <SlidersHorizontal size={14} aria-hidden />
          {t("Gerenciar campos")}
        </Link>
      </Button>
    </h3>
  );

  if (fieldDefs.length === 0) {
    return (
      <div className="grid gap-2.5">
        {cabecalho}
        <p className="text-xs text-muted-foreground">{t("Este funil não tem campos extras.")}</p>
      </div>
    );
  }

  async function salvar() {
    const payload = soChavesAlteradas(camposCarregados, customFields);
    try {
      await edit.mutateAsync({ leadId, patch: { custom_fields: payload } });
      // Only advance the baseline for the submitted fields. A refresh or
      // further edits may have arrived while the save was in flight.
      setCamposCarregados((current) => ({ ...current, ...payload }));
      toast.success(t("Campos atualizados"));
      onSalvo();
    } catch {
      // toast already shown
    }
  }

  return (
    <div className="grid gap-2.5">
      {cabecalho}
      {cheios.length > 0 ? (
        <CustomFieldsEditor
          fields={cheios}
          value={customFields}
          onChange={setCustomFields}
          mode="lead"
          leadId={leadId}
          className="gap-3 md:grid-cols-1"
        />
      ) : (
        <p className="text-xs text-muted-foreground">{t("Nenhum campo preenchido neste lead.")}</p>
      )}
      {vazios.length > 0 && (
        // O `details.campos-vazios` do protótipo: caixa tracejada, fechada.
        <details className="rounded-[10px] border border-dashed border-border px-3.5 py-2.5">
          <summary className="cursor-pointer text-[13px] font-semibold text-text">
            {t("Campos vazios ({n})").replace("{n}", String(vazios.length))}
          </summary>
          <div className="mt-3">
            <CustomFieldsEditor
              fields={vazios}
              value={customFields}
              onChange={setCustomFields}
              mode="lead"
              leadId={leadId}
              className="gap-3 md:grid-cols-1"
            />
          </div>
        </details>
      )}
      <div className="flex justify-end">
        <Button size="sm" className="max-lg:h-11" disabled={edit.isPending} onClick={() => void salvar()}>
          {edit.isPending ? t("Salvando…") : t("Salvar campos")}
        </Button>
      </div>
    </div>
  );
}

/**
 * O CONTROLE DE RECOLHER O PAINEL INTEIRO (issue #3004).
 *
 * Mesmo vocabulário do recolher do menu da esquerda (`BotaoDeRecolher` em
 * `components/shell/Sidebar.tsx`): o verbo "Recolher"/"Expandir" no rótulo. O
 * ÍCONE é o do protótipo do painel (a seta simples `›`, `CaretRight`, para
 * recolher; `CaretLeft` para expandir), e o botão é só o ícone — o texto vive
 * no `aria-label` e no `title`. O que muda é o ALVO na frase: aqui há dois recolhedores na mesma tela,
 * e um leitor de tela que ouvisse "Recolher" nos dois não saberia qual. O
 * alvo explícito ("painel do contato") é o que os distingue — o vocabulário
 * continua o mesmo.
 *
 * É `Link`/botão próprio e não o `Button` do design system porque o recolher da
 * esquerda também não é: é um controle de casca, discreto (`text-muted-foreground`
 * até o hover), que não compete com as ações do contato.
 */
function BotaoDeRecolherDoPainel({
  recolhido,
  onAlternar,
}: {
  recolhido: boolean;
  onAlternar: () => void;
}) {
  const t = useT();
  // Um rótulo só para `aria-label` e `title`: os dois nomeiam a MESMA ação.
  const rotulo = recolhido ? t("Expandir painel do contato") : t("Recolher painel do contato");
  return (
    <button
      type="button"
      onClick={onAlternar}
      // O protótipo: botão fantasma só com o ícone, 32 px, ao lado de
      // "Personalizar lateral" — a seta aponta para onde o painel vai.
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-elevated hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      aria-label={rotulo}
      aria-expanded={!recolhido}
      title={rotulo}
      data-testid="inbox-recolher-painel"
    >
      {recolhido ? <CaretLeft size={16} aria-hidden /> : <CaretRight size={16} aria-hidden />}
    </button>
  );
}

export function CRMSidePanel({
  conversation,
  recolhido = false,
  onAlternarRecolhido,
  modulosIniciais,
}: Props) {
  const { user, activeOrg } = useAuth();
  // As capacidades da organização decidem os blocos de módulo opcional
  // (`CAPACIDADE_DO_MODULO`): sem `hotelaria`, nem o bloco nem o diálogo o mostram.
  const capacidades = useMemo(() => activeOrg?.capacidades_ligadas ?? [], [activeOrg?.capacidades_ligadas]);
  const readonly = user.support?.access_mode === "support_readonly";
  // Criar tarefa é `agent`+ (a rota cobra `requireRole("agent")`): a MESMA régua
  // da tela de Tarefas (`app/app/tasks/page.tsx`). `readonly` sozinho deixava o
  // `viewer` ver "Nova tarefa", preencher e levar 403 ao salvar (#2842).
  const podeCriarTarefa = (user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "agent");
  // A MESMA régua do Kanban para "Levar para outro funil": `pipeline.move_card`
  // (agent+) é a chave que `KanbanCardActions` consulta e o piso que
  // `POST /api/v1/leads/[id]/clone` cobra no servidor. Escrita como `roleAtLeast`
  // pelo mesmo motivo de `podeCriarTarefa` acima — os dublês de `useAuth` dos
  // testes deste painel não expõem `usePermission`, e a semântica é a mesma.
  const podeLevarParaOutroFunil = (user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "agent");
  // EDITAR O VALOR DO NEGÓCIO é editar o CARD: `agent`+ é o piso que o
  // `PATCH /api/v1/leads/[id]` cobra (`resolveAuthDual({ role: "agent" })`) e a
  // régua do quadro. Abaixo disso o campo aparece só para leitura (#4546).
  const podeEditarValor = (user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "agent");
  // O MESMO piso da ficha do contato para o bloco da carteira (#2591): `agent`+
  // é quem LÊ a carteira (o GET da rota cobra `requireRole("agent")`), e o
  // `viewer` receberia 403. Escrever é outra régua — e ela NÃO é decidida aqui:
  // quem responde "posso mudar a carteira DESTE cliente?" é o servidor, no
  // `pode_alterar` do GET, e o `CartaoDaCarteira` lê essa resposta (#3746).
  const podeVerCarteira = (user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "agent");
  // A BIBLIOTECA do acervo é `manager`+ — a página `/app/ai/knowledge/sources`
  // redireciona o resto para /403 e o GET do conteúdo cobra o mesmo papel. A
  // CONSULTA ao lado é `agent`+ (a rota de busca). É por isso que a régua do
  // botão "abrir o material de origem" no trecho é ESTA, e não a da busca: o
  // painel mostra o nome da fonte a quem só pergunta, e o link a quem abre.
  const podeAbrirAcervo = (user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "manager");
  // "MARCAR SEM INTERESSE" (decisão D3): `agent`+, o piso que o
  // `POST /api/v1/contacts/[id]/sem-interesse` cobra — a mesma régua da ficha.
  const podeMarcarSemInteresse = (user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "agent");
  const localeDaData = useLocaleDeData();
  const t = useT();
  const contact = conversation?.contacts ?? null;
  const contactId = contact?.id ?? null;
  const [desfechoDraft, setDesfechoDraft] = useState<DesfechoDraft | null>(null);
  // A saída do filtro produz null enquanto o detalhe carrega. O rascunho não
  // some nessa lacuna; outra conversa/contato real o descarta, sem expô-lo.
  useEffect(() => {
    if (conversation && desfechoDraft && (conversation.id !== desfechoDraft.conversationId || contactId !== desfechoDraft.contactId)) setDesfechoDraft(null);
  }, [conversation, contactId, desfechoDraft]);


  const [enrichment, setEnrichment] = useState<(ProspectEnrichment & { collected_at: string }) | null>(null);
  const [enrichmentError, setEnrichmentError] = useState(false);
  const [personalizacao, setPersonalizacao] =
    useState<PersonalizacaoProspeccao | null>(null);
  const [leads, setLeads] = useState<LeadRow[] | null>(null);
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [activities, setActivities] = useState<ActivityRow[] | null>(null);
  const [demandas, setDemandas] = useState<DemandaRow[] | null>(null);
  const [fatos, setFatos] = useState<Array<{ id: string; headline: string; body: string }>>([]);
  const [historico, setHistorico] = useState<Array<{ id: string; desfecho: string; fechada_em: string }>>([]);
  const [anuncios, setAnuncios] = useState<{ origem: AnuncioDeOrigem | null; recente: AnuncioMaisRecente | null }>({ origem: null, recente: null });
  // A recusa de ofertas, decidida no servidor (`crm-summary`). `undefined` = ainda não
  // lida (ou a leitura falhou): nesse estado o botão NÃO aparece, para não oferecer
  // gravar uma recusa por cima de outra que a tela não conseguiu ver.
  const [recusaDeOfertas, setRecusaDeOfertas] = useState<SituacaoDaRecusaDeOfertas | undefined>(undefined);
  // E-mail e cidade/bairro do contato (`crm-summary`): o subtítulo sob o nome e
  // a linha de e-mail da seção Contato, como no protótipo. Sem dado, o lugar
  // fica vazio — nada é inventado.
  const [dadosDoContato, setDadosDoContato] = useState<{
    email: string | null;
    cidade: string | null;
    bairro: string | null;
  } | null>(null);
  const [summaryContactId, setSummaryContactId] = useState<string | null>(null);
  /**
   * O TERCEIRO ESTADO. Antes existiam dois — carregando e "tem N itens" — e a
   * falha era traduzida para lista vazia, virando "Sem leads.": uma afirmação
   * sobre o NEGÓCIO feita em cima de um erro de leitura. Distinguir "não tem"
   * de "não consegui ler" é a diferença entre informar e mentir.
   */
  const [erro, setErro] = useState(false);
  /**
   * A RELEITURA QUE FALHA NÃO É MOTIVO PARA APAGAR A LEITURA QUE DEU CERTO (#4508).
   *
   * O efeito abaixo relê o resumo por vários motivos que NÃO trocam de contato
   * — recebeu mensagem, o dono mudou, o caso foi pausado, alguém apertou
   * "Tentar de novo". Com o REST lento, essa releitura estoura o tempo e o
   * `catch` zerava TODAS as seções: quem estava lendo o histórico de um cliente
   * via "Não consegui ler estes dados." em cada bloco, com o dado que já tinha
   * na mão indo embora junto. `desatualizado` diz a verdade oposta — o painel
   * continua mostrando a última leitura DESTE contato e AVISA que ela é velha.
   *
   * `erro` segue significando o outro caso, o único em que não há o que
   * mostrar: falhou e não há leitura anterior deste contato.
   */
  const [desatualizado, setDesatualizado] = useState(false);
  /**
   * De QUEM é a última leitura que deu certo — a memória que separa "releitura
   * do mesmo contato falhou" (mantém) de "troquei de contato e falhou" (apaga).
   *
   * `useRef`, e não estado: é lida dentro do `catch` do efeito, e virar
   * dependência faria o efeito rodar de novo só porque a leitura terminou — o
   * segundo pedido que este painel não pode fazer. Não é `summaryContactId`
   * pelo mesmo motivo: aquele é estado de RENDERIZAÇÃO (`summaryContactId ===
   * contactId` decide o que pintar), este é memória de execução.
   */
  const contatoLido = useRef<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  /**
   * Os ids de negócio da ÚLTIMA leitura — a régua para achar o negócio NOVO de
   * uma troca de funil (ver `load`). `procurarNovoNegocio` só liga quando o
   * diálogo "Levar para outro funil" fecha, para o diff não mexer na seleção
   * fora de uma troca.
   */
  const idsDeNegocioVistos = useRef<Set<string>>(new Set());
  const procurarNovoNegocio = useRef(false);

  /**
   * A LATERAL DESTA PESSOA (#3008) — semeada pelo servidor, trocada pelo
   * diálogo. Estado local e não `useState` por prop pura porque o "Salvar" já
   * devolve a lista GRAVADA no metadata: redesenhar pelo retorno é o que faz o
   * clique ter efeito imediato sem esperar a próxima carga do Inbox.
   */
  const [modulos, setModulos] = useState<ModuloDaLateral[]>(() => modulosIniciais ?? modulosPadrao());

  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  // A linha "Carteira" mostra o dono; o seletor abre no "Trocar".
  const [trocandoCarteira, setTrocandoCarteira] = useState(false);
  const [leadDialogOpen, setLeadDialogOpen] = useState(false);
  const [leadAtivoId, setLeadAtivoId] = useState<string | null>(null);
  const defaultPipeline = useDefaultPipeline(leadDialogOpen);

  useEffect(() => {
    if (leadDialogOpen && defaultPipeline.isError) {
      toast.error(t("Nenhum funil configurado nesta organização."));
      setLeadDialogOpen(false);
    }
  }, [leadDialogOpen, defaultPipeline.isError, t]);

  useEffect(() => {
    if (!contactId) {
      setLeads(null);
      setOrders(null);
      setActivities(null);
      setDemandas(null);
      setFatos([]); setHistorico([]);
      setAnuncios({ origem: null, recente: null });
      setLeadAtivoId(null);
      idsDeNegocioVistos.current.clear();
      procurarNovoNegocio.current = false;
      // Sem contato não há "leitura anterior deste contato" para preservar: a
      // memória morre junto com a tela, senão voltar para a MESMA pessoa depois
      // de sair da conversa mostraria o aviso de desatualizado sobre seções
      // vazias.
      contatoLido.current = null;
      return;
    }
    const controller = new AbortController();

    setErro(false);
    setDesatualizado(false);

    // Pela ROTA, não pelo cliente de navegador: o cookie de sessão é httpOnly,
    // então o supabase-js do browser não vê a sessão e consultava como `anon`
    // (medido: role=anon com gerente logado). Ver o cabeçalho da rota.
    async function load() {
      try {
        const r = await apiClient.get<{
          data: {
            enrichment?: (ProspectEnrichment & { collected_at: string }) | null;
            enrichment_error?: boolean;
            personalizacao?: PersonalizacaoProspeccao | null;
            leads: LeadRow[];
            orders: OrderRow[];
            activities: ActivityRow[];
            demandas: DemandaRow[];
            fatos?: Array<{ id: string; headline: string; body: string }>;
            historico?: Array<{ id: string; desfecho: string; fechada_em: string }>;
            anuncio_de_origem?: AnuncioDeOrigem | null;
            anuncio_mais_recente?: AnuncioMaisRecente | null;
            recusa_de_ofertas?: SituacaoDaRecusaDeOfertas;
            contato?: { email: string | null; cidade: string | null; bairro: string | null };
          };
        }>(`/api/v1/contacts/${contactId}/crm-summary`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        contatoLido.current = contactId;
        setSummaryContactId(contactId);
        setEnrichment(r.data.enrichment ?? null);
        setEnrichmentError(r.data.enrichment_error ?? false);
        setPersonalizacao(r.data.personalizacao ?? null);
        setLeads(r.data.leads);
        // A TROCA DE FUNIL cria um negócio que ESTE painel nunca viu, e o
        // diálogo reusado do Kanban não devolve o id dele. O negócio novo é o
        // que não estava na leitura anterior — e é ele que passa a ser o ATIVO,
        // como a issue pede. Um cancelamento (nada novo no resumo) não mexe na
        // seleção: o diff simplesmente não acha id novo.
        const idsAgora = new Set(r.data.leads.map((l) => l.id));
        if (procurarNovoNegocio.current) {
          const novo = r.data.leads.find((l) => !idsDeNegocioVistos.current.has(l.id));
          procurarNovoNegocio.current = false;
          if (novo) setLeadAtivoId(novo.id);
        }
        idsDeNegocioVistos.current = idsAgora;
        setOrders(r.data.orders);
        setActivities(r.data.activities);
        // `?? []` e não `?? null`: aqui a leitura DEU CERTO. Cair em `null`
        // faria a lista vazia se disfarçar do terceiro estado e o painel
        // mostraria esqueleto para sempre num contato sem demanda aberta —
        // que é o caso saudável.
        setDemandas(r.data.demandas ?? []);
        setFatos(r.data.fatos ?? []); setHistorico(r.data.historico ?? []);
        setAnuncios({ origem: r.data.anuncio_de_origem ?? null, recente: r.data.anuncio_mais_recente ?? null });
        setRecusaDeOfertas(r.data.recusa_de_ofertas);
        setDadosDoContato(r.data.contato ?? null);
      } catch {
        if (controller.signal.aborted) return;
        // ─── RELEITURA DO MESMO CONTATO QUE FALHOU: MANTÉM E AVISA (#4508) ──
        //
        // O que está na tela é deste contato e veio de uma leitura que deu
        // certo. Apagar aqui é trocar um problema de rede por perda de dados na
        // mão de quem atende — e é o que fazia o painel inteiro virar "Não
        // consegui ler estes dados." a cada solavanco da REST. Desatualizado e
        // dito em voz alta é melhor que sumido.
        if (contatoLido.current === contactId) {
          setDesatualizado(true);
          return;
        }
        // Falha NÃO vira lista vazia. Os dados ficam `null` e o painel diz que
        // não conseguiu ler — nunca que não há. Sem leitura anterior deste
        // contato não há o que preservar: apagar é o certo, e é o que impede o
        // CRM de um cliente aparecer na conversa de outro.
        // Apagou: não há mais leitura de ninguém na tela. Sem zerar, voltar ao
        // contato lido antes cairia no ramo de cima sobre seções vazias.
        contatoLido.current = null;
        setErro(true);
        setLeads(null);
        setOrders(null);
        setActivities(null);
        setDemandas(null);
        setFatos([]); setHistorico([]);
        setAnuncios({ origem: null, recente: null });
        setRecusaDeOfertas(undefined);
        setDadosDoContato(null);
      }
    }

    void load();
    return () => {
      controller.abort();
    };
    // AS DUAS DEPS NOVAS SÃO O REFETCH DA TROCA DE COMANDO.
    //
    // Este painel não usa react-query: ele busca num `useEffect` e guarda em
    // `useState`, então `invalidateQueries` não o alcança — e os hooks de
    // claim/transfer/release/pausar invalidam só as chaves de conversa. Resultado
    // medido: as quatro atividades novas ("Assumiu a conversa" e irmãs) nasciam no
    // banco e a seção "Atividade" ao lado NUNCA as mostrava, porque `contactId` não
    // muda quando o dono muda e o painel fica montado o tempo todo.
    //
    // Depender do DADO que muda é mais honesto que um contador de invalidação:
    // `assigned_to_user_id` cobre assumir/transferir/liberar e `bot_silenced_until`
    // cobre pausar e devolver — que são exatamente os quatro gestos que geram linha.
  }, [contactId, contact?.is_anonymized, tentativa, conversation?.assigned_to_user_id, conversation?.bot_silenced_until, conversation?.service_revision, conversation?.current_demanda_id]);

  // Recarrega o resumo pelo MESMO caminho do "Tentar de novo": o efeito depende
  // de `tentativa`, então a demanda recém-marcada volta do servidor em vez de
  // ser apagada da lista no cliente. Sumir no otimismo esconderia uma escrita
  // que falhou depois — e escrita que parece ter dado certo é o defeito que
  // esta tela inteira combate.
  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);

  /**
   * A troca de funil recarrega pelo MESMO caminho do "Tentar de novo" — este
   * painel não usa react-query, então `invalidateQueries` não o alcança — e
   * marca que um negócio novo pode ter nascido: `load` o elege como ativo.
   */
  const aoTrocarDeNegocio = useCallback(() => {
    procurarNovoNegocio.current = true;
    setTentativa((n) => n + 1);
  }, []);

  const tags = contact?.tags ?? [];
  const displayName = rotuloParaAEquipe(contact, t);
  // EDITAR O NOME no próprio painel (21/12/2026): o piso do `PATCH
  // /api/v1/contacts/[id]` (`agent`+), fora do suporte somente leitura, e nunca
  // em contato anonimizado (o servidor devolveria 403 `lgpd_anonymization_irreversible`).
  const podeEditarNome = podeEditarValor && !readonly && !contact?.is_anonymized;

  // `erro` PRIMEIRO, e não é detalhe: as três listas voltam a `null` quando a
  // leitura falha, e este derivado lê `null` como "ainda não chegou". Sem esta
  // guarda o painel mostraria esqueleto para sempre e o estado de falha nunca
  // apareceria — o mesmo colapso de significados que criou o defeito original,
  // só que trocando "erro→vazio" por "erro→carregando".
  const sectionsLoading = useMemo(
    () =>
      !erro &&
      (summaryContactId !== contactId || (leads === null && orders === null && activities === null && demandas === null)),
    [erro, summaryContactId, contactId, leads, orders, activities, demandas],
  );

  /**
   * O negócio ATIVO do contato, se houver: a tarefa criada no inbox também o
   * aponta (#2818). `leadAtivoId` é o que o editor de leads marcou (o contato
   * pode ter vários negócios); sem escolha, o primeiro da lista, que é o que
   * `InboxLeadEditor` mostra como ativo.
   */
  const negocioAtivoId = leadAtivoId ?? leads?.[0]?.id ?? null;
  /**
   * O negócio ATIVO, a LINHA (não só o id): os atalhos do card (#3487) precisam
   * do `custom_fields` dele para `{{erp_id}}` e afins. Mesma escolha do
   * `InboxLeadEditor`, para os dois não apontarem para negócios diferentes na
   * mesma tela.
   */
  const negocioAtivo = (leads ?? []).find((l) => l.id === negocioAtivoId) ?? leads?.[0] ?? null;

  /**
   * RECOLHIDO (issue #3004): só o trilho, com o botão de expandir. Sem o
   * controle — o caso do `Sheet` do celular — o trilho não teria porta de volta,
   * então nesse caso o painel desenha inteiro, como sempre desenhou.
   */
  if (recolhido && onAlternarRecolhido) {
    return (
      <aside
        className="flex h-full flex-col items-center border-l border-border bg-background py-2"
        data-testid="inbox-painel-recolhido"
      >
        <BotaoDeRecolherDoPainel recolhido onAlternar={onAlternarRecolhido} />
      </aside>
    );
  }

  if (!conversation) {
    return (
      <aside className="relative flex h-full items-center justify-center border-l border-border p-4 text-center text-xs text-muted-foreground">
        {onAlternarRecolhido && (
          <div className="absolute top-2 right-2">
            <BotaoDeRecolherDoPainel recolhido={false} onAlternar={onAlternarRecolhido} />
          </div>
        )}
        {t("Selecione uma conversa para ver detalhes do contato.")}
      </aside>
    );
  }

  /**
   * O CONTEÚDO DE CADA MÓDULO DA LATERAL (#3008) — o mapa que a ordem e a
   * visibilidade escolhidas pela pessoa percorrem. Cada módulo é uma (ou mais)
   * seção recolhível do protótipo (`SecaoDoPainel`), com a própria linha de
   * baixo: desligar um módulo não deixa traço solto.
   *
   * A condição de DADO (sem contato, sem permissão de carteira, contato
   * anonimizado) continua dentro do módulo — preferência decide o que a pessoa
   * quer ver; dado decide o que existe.
   *
   * O `NewLeadDialog` fica FORA do mapa, montado sempre, porque o botão que o
   * abre mora no módulo do lead: se ele morasse junto de outro bloco, esconder
   * esse bloco faria o "Novo negócio" parar de abrir qualquer coisa — defeito que
   * só apareceria na lateral de quem configurou.
   */
  const visivel = (id: IdModuloDaLateral) => modulos.some((m) => m.id === id && m.visivel);
  // Dois módulos moram DENTRO de outra seção, como no protótipo: a carteira na
  // seção Contato ("Carteira: Fulano · Trocar") e os pedidos em "Últimas
  // compras e pedidos". Com a seção anfitriã desligada, eles voltam a ser
  // seção própria — preferência não pode sumir com um bloco que a pessoa quer.
  const carteiraNoContato = visivel("contato");
  const pedidosNasCompras = visivel("compras");
  const embutidos: IdModuloDaLateral[] = [
    ...(carteiraNoContato ? (["carteira"] as const) : []),
    ...(pedidosNasCompras ? (["pedidos"] as const) : []),
  ];

  /* O BLOCO CARTEIRA NO PAINEL DO INBOX (#3026) — de quem é este cliente,
     respondido onde quem atende está. O componente é o MESMO da ficha
     (`CartaoDaCarteira`) e a gravação sai pela MESMA porta
     (`PATCH /api/v1/contacts/[id]/carteira` -> `fn_definir_carteira_do_cliente`).
     O piso do BLOCO é `agent`+ (`podeVerCarteira`), o mesmo da ficha: `viewer`
     não vê o bloco em vez de levar 403. No painel o cartão é o COMPACTO
     (#5472, item 7), sem a moldura: vira a linha "Carteira" da seção Contato. */
  const carteira =
    contactId && podeVerCarteira ? (
      <div
        data-testid="inbox-bloco-carteira"
        data-trocando={trocandoCarteira ? "sim" : "nao"}
        className={cn(
          "group/carteira flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1",
          // O cartão sem a moldura e sem o ícone próprio: a linha já tem o dela.
          "[&_[data-testid=carteira-do-contato]]:min-w-0 [&_[data-testid=carteira-do-contato]]:flex-1 [&_[data-testid=carteira-do-contato]]:border-0 [&_[data-testid=carteira-do-contato]]:bg-transparent [&_[data-testid=carteira-do-contato]]:p-0 [&_[data-testid=carteira-do-contato]]:shadow-none [&_[data-testid=carteira-do-contato]>div>svg]:hidden",
          // O seletor fica atrás do "Trocar", como no protótipo.
          !trocandoCarteira && "[&_div:has(>div>[data-testid=carteira-seletor])]:hidden",
        )}
      >
        <CartaoDaCarteira contactId={contactId} compacto />
        {/* "Trocar" só existe quando o cartão oferece o seletor — quem decide é
            o servidor (`pode_alterar`, #3746), lido pelo próprio cartão. */}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="hidden px-2 text-[13px] font-semibold text-text group-has-[[data-testid=carteira-seletor]]/carteira:inline-flex"
          aria-expanded={trocandoCarteira}
          onClick={() => setTrocandoCarteira((v) => !v)}
        >
          {trocandoCarteira ? t("Cancelar") : t("Trocar")}
        </Button>
      </div>
    ) : null;

  const listaDePedidos = sectionsLoading ? (
    <Skeleton className="h-14 w-full" />
  ) : orders && orders.length > 0 ? (
    <ul className="grid gap-1.5">
      {orders.map((o) => (
        <li key={o.id} className="flex min-w-0 items-center justify-between gap-2 text-xs">
          <span className="flex min-w-0 items-center gap-1 truncate font-medium">
            <Receipt size={12} weight="regular" aria-hidden />
            {o.external_id ?? o.id.slice(0, 8)}
          </span>
          <span className="shrink-0 text-muted-foreground">
            {o.status ?? "—"} · {formatMoney(o.total_cents, o.currency)}
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <SemLista vazio="Nenhuma compra ainda." erro={erro} onTentarDeNovo={() => setTentativa((n) => n + 1)} />
  );

  // O "+ Novo lead" do protótipo, na seção do lead. O rótulo continua "Novo
  // negócio": é o título do diálogo que ele abre (#908 — o botão tem o nome do
  // que abre) e o nome do mesmo botão no quadro.
  const botaoNovoLead = (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="px-2"
      disabled={readonly || !contactId || (leadDialogOpen && defaultPipeline.isLoading)}
      onClick={() => setLeadDialogOpen(true)}
    >
      <Plus size={14} weight="regular" aria-hidden />
      {leadDialogOpen && defaultPipeline.isLoading ? t("Carregando…") : t("Novo lead")}
    </Button>
  );

  const conteudo: Record<IdModuloDaLateral, ReactNode> = {
    contato: (
      <SecaoDoPainel
        id="contato"
        testId="inbox-contato"
        titulo={t("Contato")}
        acao={
          contactId ? (
            <Button asChild size="sm" variant="ghost" className="px-2 text-[13px] font-semibold text-text">
              <Link href={`/app/contacts/${contactId}`}>{t("Ver contato")}</Link>
            </Button>
          ) : null
        }
      >
        {/* O `kv` do protótipo: ícone de 18 px e o dado ao lado — telefone,
            e-mail (do `crm-summary`; sem e-mail salvo, a linha não aparece) e a
            carteira. */}
        <div className="grid min-w-0 grid-cols-[22px_1fr] items-center gap-x-2.5 gap-y-2 text-[13px]">
          {contact?.phone_number && (
            <>
              <Phone size={18} className="text-text-muted" aria-hidden />
              <span className="tabular-nums wrap-anywhere">{phoneForDisplay(contact.phone_number)}</span>
            </>
          )}
          {summaryContactId === contactId && dadosDoContato?.email ? (
            <>
              <EnvelopeSimple size={18} className="text-text-muted" aria-hidden />
              <a
                href={`mailto:${dadosDoContato.email}`}
                className="min-w-0 text-inherit wrap-anywhere no-underline hover:underline"
                data-testid="inbox-email-do-contato"
              >
                {dadosDoContato.email}
              </a>
            </>
          ) : null}
          {carteiraNoContato && visivel("carteira") && carteira ? (
            <div data-modulo="carteira" className="contents">
              <User size={18} className="self-start text-text-muted" aria-hidden />
              {carteira}
            </div>
          ) : null}
        </div>
        {/*
          OS ATALHOS DO CARD (#3487), logo abaixo do telefone — que é o dado
          que eles usam. `tel:` aqui é o caso (a) da issue: um clique disca no
          softphone do PABX, em vez de copiar o número e colar. Sem atalho
          configurado no funil, nada aparece.
        */}
        <AtalhosDoNegocio atalhos={negocioAtivo?.atalhos} lead={negocioAtivo} contactId={contactId} />
      </SecaoDoPainel>
    ),

    /* O bloco de notas da equipe sobre o cliente — o mesmo campo
       "Observações da equipe" da aba Diagnóstico da ficha. */
    anotacoes: contactId && !contact?.is_anonymized ? (
      <AnotacoesDoCliente
        key={contactId}
        contactId={contactId}
        usuarioId={user.id}
        podeEditar={podeEditarValor && !readonly}
        noPainel
      />
    ) : null,

    /*
      TAGS DA CONVERSA — a seção do protótipo. As tags do CONTATO subiram para o
      topo do painel ("Tags do contato", com o "+"), como no protótipo; esta
      seção fica com as da conversa. As duas fontes continuam separadas e cada
      uma com o seu rótulo, porque ao tirar uma a pessoa precisa saber se está
      mexendo no cadastro do cliente (vale para todo o histórico) ou só nesta
      conversa (#5212, item 3). O editor da conversa é o mesmo
      (`ConversationTagsEditor`), e só aparece para quem pode escrever: sem
      permissão a fonte da conversa continua VISÍVEL, só não editável.
    */
    tags:
      !readonly || (conversation.tags ?? []).length > 0 ? (
        <SecaoDoPainel id="tags-da-conversa" testId="inbox-tags" titulo={t("Tags da conversa")}>
          {readonly ? (
            <div className="flex flex-wrap gap-1">
              {(conversation.tags ?? []).map((tag) => (
                <ChipDeEtiqueta key={tag} tag={tag} className="h-5 px-1.5 text-[11px]" />
              ))}
            </div>
          ) : (
            <ConversationTagsEditor
              conversationId={conversation.id}
              orgId={conversation.organization_id}
              tags={conversation.tags ?? []}
              noPainel
            />
          )}
        </SecaoDoPainel>
      ) : null,

    // Com a seção Contato desligada a carteira não tem onde morar: vira seção.
    carteira:
      !carteiraNoContato && carteira ? (
        <SecaoDoPainel id="carteira" titulo={t("Carteira")}>
          {carteira}
        </SecaoDoPainel>
      ) : null,

    anuncio:
      contactId && summaryContactId === contactId && !erro ? (
        <AnuncioDoContato contactId={contactId} origem={anuncios.origem} recente={anuncios.recente} />
      ) : null,

    "perfil-enriquecido": (
      <LeadEnrichment
        data={summaryContactId === contactId && !erro && !contact?.is_anonymized ? enrichment : null}
        loading={sectionsLoading}
        error={erro || (summaryContactId === contactId && enrichmentError)}
        onRetry={recarregar}
        sobrescritaVocabulario={personalizacao?.vocabulario ?? null}
      />
    ),

    /* Demanda é o que precisa acabar (doutrina cap. 5): lead é o negócio,
       conversa é o canal. A seção diz o que ainda está pendente, e é por ela
       que se marca o próximo passo, o compromisso e o desfecho. */
    demandas: (
      <SecaoDoPainel id="demandas" testId="inbox-demandas" titulo={t("Demandas abertas")}>
        {sectionsLoading ? (
          <Skeleton className="h-14 w-full" />
        ) : demandas && demandas.length > 0 ? (
          <ul className="grid gap-2">
            {demandas.map((d) => {
              const idDaLinhaDeAcoes =
                demandas.find((x) => x.id === conversation.current_demanda_id)?.id ?? demandas[0]?.id;
              const semPasso = !d.proximo_passo;
              return (
                <li
                  key={d.id}
                  data-testid={semPasso ? "demanda-sem-proximo-passo" : "demanda-com-proximo-passo"}
                  className="grid gap-1 border-t border-border pt-2 text-[13px] first:border-t-0 first:pt-0"
                >
                  {/* O `tag--info` do protótipo. */}
                  {d.id === conversation.current_demanda_id && (
                    <span className="inline-flex h-5 items-center justify-self-start rounded-full bg-info-bg px-2 text-xs font-medium text-info-fg">
                      {t("Demanda vigente neste canal")}
                    </span>
                  )}
                  {/* O item do protótipo: o assunto em negrito e "aberta há N h";
                      sem assunto gravado, o estado da demanda no lugar. */}
                  <div>
                    <b className="font-semibold">
                      {d.assunto?.trim() ? d.assunto.trim() : t(ESTADO_LEGIVEL[d.estado] ?? d.estado)}
                    </b>
                    <span className="text-text-muted">
                      {" · "}
                      {t("aberta há {tempo}").replace("{tempo}", `${horasDesde(d.aberta_em)} h`)}
                    </span>
                  </div>
                  {/* O invariante 4 na frase, não só na cor: quem enxerga mal
                      cor precisa ler a mesma informação. A mensagem nova do
                      cliente é o botão do protótipo, que leva ao campo de
                      mensagem. */}
                  {d.proximo_passo === PROXIMO_PASSO_DA_MENSAGEM_NOVA ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="justify-self-start px-0 font-semibold text-text"
                      onClick={() =>
                        document.querySelector<HTMLTextAreaElement>("textarea[data-composer-texto]")?.focus()
                      }
                    >
                      {t("Responder à nova mensagem do cliente")}
                    </Button>
                  ) : (
                    <div className="text-text-muted">
                      {d.proximo_passo
                        ? t("Próximo passo: {passo}").replace("{passo}", d.proximo_passo)
                        : t("Sem próximo passo definido")}
                    </div>
                  )}
                  {/* A SAÍDA. Sem ela esta seção só denunciava: o atendente via o
                      vazamento e tinha de sair da tela para resolver — peça que
                      só recebe é ilha pelo invariante 1. */}
                  <div className="flex flex-wrap items-start gap-2">
                    {semPasso && !readonly ? <MarcarProximoPasso demandaId={d.id} onPronto={recarregar} /> : null}
                    {/* "Marcar compromisso" mora na linha de ações da demanda vigente
                        (ou da primeira), entre o próximo passo e o encerrar, como no
                        protótipo. Leva à Agenda já com o contato e a conversa. */}
                    {contactId && d.id === idDaLinhaDeAcoes ? (
                      <Button asChild size="sm" variant="outline" className="justify-self-start">
                        <Link href={`/app/agenda?contato=${contactId}&conversa=${conversation.id}`}>
                          {t("Marcar compromisso")}
                        </Link>
                      </Button>
                    ) : null}
                    {!readonly && <EncerrarDemanda
                      draft={desfechoDraft?.conversationId === conversation.id && desfechoDraft.contactId === contactId && desfechoDraft.demandaId === d.id ? desfechoDraft : null}
                      onAbrir={() => { if (contactId) setDesfechoDraft({ conversationId: conversation.id, contactId, demandaId: d.id, revision: d.revision, desfecho: "resolvida", salvando: false }); }}
                      onAlterar={(patch) => setDesfechoDraft((current) => current?.conversationId === conversation.id && current.contactId === contactId && current.demandaId === d.id ? { ...current, ...patch } : current)}
                      onFechar={() => setDesfechoDraft((current) => current?.conversationId === conversation.id && current.contactId === contactId && current.demandaId === d.id ? null : current)}
                      onPronto={recarregar}
                    />}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <SemLista
            vazio="Nenhuma demanda aberta."
            erro={erro}
            onTentarDeNovo={() => setTentativa((n) => n + 1)}
          />
        )}
        {/* Sem demanda aberta, o "Marcar compromisso" fica sozinho na seção. */}
        {contactId && !(demandas && demandas.length > 0) ? (
          <Button asChild size="sm" variant="outline" className="justify-self-start">
            <Link href={`/app/agenda?contato=${contactId}&conversa=${conversation.id}`}>
              {t("Marcar compromisso")}
            </Link>
          </Button>
        ) : null}
      </SecaoDoPainel>
    ),

    /* A TAREFA DO ATENDIMENTO (#2818): fica logo DEPOIS da demanda porque é
       dela que a tarefa pende. Sem demanda vigente, a seção mostra as tarefas
       abertas do contato (#4630). Só a demanda vigente AINDA ABERTA
       (`current_demanda_id` continua apontando depois de "Encerrar demanda"). */
    tarefas: (
      <>
        <TarefasDaDemanda
          demandaId={demandas?.find((d) => d.id === conversation.current_demanda_id)?.id ?? null}
          contactId={contactId}
          leadId={negocioAtivoId}
          podeEditar={podeCriarTarefa}
        />
      </>
    ),

    /* O FOLLOW-UP NA CONVERSA (#3178): a seção se AUTO-OCULTA quando não há
       enrollment vivo nem fluxo ativo.

       INICIAR (#3746): o Atendente inscreve o cliente que ele atende. O piso e
       o escopo de posse são do SERVIDOR (`lib/carteira/posse.ts`), e a seção lê
       o resultado no `meta.pode_inscrever` do próprio GET — não há comparação de
       papel aqui.

       PARAR: o `POST .../[id]/cancel` continua `manager`+ — fora do recorte do
       #3746 —, e é a única régua de papel que sobra neste bloco. Ela é dita como
       tal, e não esconde a leitura de quem não pode parar. */
    followup: contactId && !contact?.is_anonymized ? (
      <FollowupDoContato
        key={contactId}
        contactId={contactId}
        conversationId={conversation?.id ?? null}
        somenteLeitura={Boolean(user.support)}
        podeParar={
          !readonly && ((user.is_platform_admin && !user.support) || roleAtLeast(activeOrg?.role, "manager"))
        }
      />
    ) : null,

    memoria: (
      <SecaoDoPainel id="memoria" testId="inbox-memoria" titulo={t("Memória do contato")}>
        <p className="text-[13px] text-text-muted">{t("Fatos duráveis registrados nas notas. Pendências pertencem à demanda vigente.")}</p>
        {!sectionsLoading && fatos.length > 0 && (
          <ul className="grid gap-1.5 text-[13px]">
            {fatos.map((f) => (
              <li key={f.id}>
                {/* Numa linha só: a régua #1802 lê o <summary> e o <p> juntos. */}
                {/* prettier-ignore */}
                <details><summary className="cursor-pointer wrap-anywhere">{f.headline}</summary><p className="mt-1 whitespace-pre-wrap wrap-anywhere text-text-muted">{f.body}</p></details>
              </li>
            ))}
          </ul>
        )}
        {!sectionsLoading && fatos.length === 0 && <p className="text-[13px] text-text-muted">{t("Nenhum fato durável registrado.")}</p>}
        {!sectionsLoading && historico.length > 0 && (
          <div className="text-[13px]">
            <h3 className="font-semibold">{t("Histórico encerrado — sem tarefas pendentes")}</h3>
            {historico.map((h) => (
              <p key={h.id}>
                {t(DESFECHO_LEGIVEL[h.desfecho] ?? h.desfecho)}
                {h.fechada_em ? ` · ${shortDate(h.fechada_em, localeDaData)}` : ""}
              </p>
            ))}
          </div>
        )}
      </SecaoDoPainel>
    ),

    /* O que os roteiros de atendimento coletaram (módulo opcional; desligado
       ou sem roteiro, não desenha nada — e a seção some junto). O título é o
       da seção: o do componente da ficha sai daqui. */
    roteiros: contactId && !contact?.is_anonymized ? (
      <SecaoDoPainel
        id="roteiros"
        titulo={t("Respostas do roteiro")}
        className="[&_[data-testid=roteiros-do-contato]>h3]:hidden"
      >
        <RoteirosDoContato contactId={contactId} variante="painel" />
      </SecaoDoPainel>
    ) : null,

    leads: (
      /* `contents`: o id de sempre abraça as DUAS seções do negócio — o lead em
         destaque e os campos do funil — sem virar caixa no layout. */
      <div data-testid="inbox-campos-lead" className="contents">
        <SecaoDoPainel id="lead-em-destaque" titulo={t("Lead em destaque")}>
          {sectionsLoading ? (
            <Skeleton className="h-14 w-full" />
          ) : leads && leads.length > 0 ? (
            /* `min-w-0`: o `fieldset` nasce com `min-width: min-content` (padrão
               do navegador) e repassaria para a `aside` a largura de qualquer
               conteúdo que não quebra linha (um título longo, um valor), e a
               coluna inteira rolaria de lado. */
            <fieldset disabled={readonly} className="min-w-0">
              <LeadEmDestaque
                leads={leads}
                selecionadoId={leadAtivoId}
                onSelecionar={setLeadAtivoId}
                onSalvo={recarregar}
                podeLevarParaOutroFunil={podeLevarParaOutroFunil}
                // Somente leitura (acompanhamento) também tira o campo e o botão de
                // venda: o bloco de vendas mora dentro deste fieldset.
                podeEditarValor={podeEditarValor && !readonly}
                moedaDaOrg={activeOrg?.currency ?? MOEDA_PADRAO}
                onTrocouDeNegocio={aoTrocarDeNegocio}
                novoLead={botaoNovoLead}
              />
            </fieldset>
          ) : (
            <>
              <SemLista
                vazio={t("Sem negócios.")}
                erro={erro}
                onTentarDeNovo={() => setTentativa((n) => n + 1)}
              />
              <div className="flex flex-wrap gap-2">{botaoNovoLead}</div>
            </>
          )}
        </SecaoDoPainel>
        {/* OS CAMPOS DO FUNIL — o "Campos do lead" do protótipo (`CAMPOS_BLOCO`),
            logo depois do lead em destaque. Quem atende descobre o dado
            customizado (CPF, plano, endereço) aqui, sem ir ao quadro gravar. */}
        {!sectionsLoading && negocioAtivo ? (
          // O `.dossier-sec` do protótipo: bloco logo abaixo do lead, com o
          // título em negrito na própria linha (sem recolher).
          <section data-secao="campos-do-lead" className="grid min-w-0 gap-2.5 border-b border-border px-5 py-3.5">
            <fieldset disabled={readonly} className="min-w-0">
              <CamposDoFunil
                key={negocioAtivo.id}
                leadId={negocioAtivo.id}
                pipelineId={negocioAtivo.pipeline_id}
                fieldDefs={negocioAtivo.field_defs ?? []}
                valores={negocioAtivo.custom_fields}
                onSalvo={recarregar}
              />
            </fieldset>
          </section>
        ) : null}
      </div>
    ),

    /* AS ÚLTIMAS COMPRAS (issue #3179): o que este cliente JÁ comprou —
       negócios ganhos em TODOS os funis. Em agência de viagens é a pergunta
       mais comum do atendimento ("para onde esse cliente já foi?"). No
       protótipo a seção é "Últimas compras e pedidos": os pedidos recentes
       moram aqui dentro, como subtítulo. */
    compras: (
      <SecaoDoPainel id="compras" testId="inbox-compras" titulo={t("Últimas compras e pedidos")}>
        {contactId && !contact?.is_anonymized ? <UltimasComprasDoContato contactId={contactId} /> : null}
        {/* Upstream 1.180: as cobranças moram no bloco das compras. */}
        {contactId && !contact?.is_anonymized ? <CobrancasDoCliente contactId={contactId} /> : null}
        {pedidosNasCompras && visivel("pedidos") ? (
          <div data-modulo="pedidos" data-testid="inbox-pedidos" className="grid gap-2">
            <h3 className="font-sans text-xs font-semibold text-text">{t("Pedidos recentes")}</h3>
            {listaDePedidos}
          </div>
        ) : null}
        {/* "Leads recentes" do protótipo: tocar num lead o põe em destaque. */}
        {!sectionsLoading && leads && leads.length > 0 ? (
          <LeadsRecentes
            leads={leads}
            ativoId={leadAtivoId}
            onSelecionar={setLeadAtivoId}
            moedaDaOrg={activeOrg?.currency ?? MOEDA_PADRAO}
          />
        ) : null}
      </SecaoDoPainel>
    ),

    /*
      OFERTAS — a seção do protótipo (`sideSec('ofertas')`): o interruptor "Sem
      interesse em ofertas" com a dica "Fica fora de campanhas e ofertas.".
      Rodada de fidelidade: o "Marcar sem interesse" (decisão D3) saiu da seção
      Contato e veio para cá; ligar o interruptor abre a MESMA confirmação e
      grava pela MESMA porta. Só com a recusa LIDA: com recusa registrada, o
      interruptor aparece ligado e travado (só um administrador desfaz, na aba
      LGPD); sem conseguir ler, a seção não afirma nada.
    */
    ofertas:
      contactId && !contact?.is_anonymized && summaryContactId === contactId && !erro &&
      recusaDeOfertas !== undefined ? (
        <SecaoDoPainel id="ofertas" testId="inbox-ofertas" titulo={t("Ofertas")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium">{t("Sem interesse em ofertas")}</p>
              <p className="text-xs text-text-muted">{t("Fica fora de campanhas e ofertas.")}</p>
            </div>
            {recusaDeOfertas === null && !readonly && podeMarcarSemInteresse ? (
              <BotaoMarcarSemInteresse contactId={contactId} comoInterruptor onMarcado={recarregar} />
            ) : (
              <Switch
                checked={recusaDeOfertas !== null}
                disabled
                aria-label={t("Sem interesse em ofertas")}
                data-testid={recusaDeOfertas !== null ? "sem-interesse-registrado" : undefined}
                title={
                  recusaDeOfertas !== null
                    ? t("Só um administrador desfaz, na aba LGPD.")
                    : undefined
                }
              />
            )}
          </div>
        </SecaoDoPainel>
      ) : null,

    /* AGENDA — o próximo horário com este contato e o "Marcar" (protótipo). */
    agenda:
      contactId && !contact?.is_anonymized && conversation?.id ? (
        <AgendaDoContato contactId={contactId} conversationId={conversation.id} />
      ) : null,

    /* HOSPEDAGEM (módulo opcional Hotelaria, T7): a estadia do contato. O bloco
       some sozinho sem a capacidade `hotelaria`. */
    hospedagem:
      contactId && !contact?.is_anonymized && capacidades.includes("hotelaria") ? (
        <HospedagemDoContato contactId={contactId} />
      ) : null,

    // Só desenha aqui quando "Últimas compras e pedidos" está desligada.
    pedidos: pedidosNasCompras ? null : (
      <SecaoDoPainel id="pedidos" testId="inbox-pedidos" titulo={t("Pedidos recentes")}>
        {listaDePedidos}
      </SecaoDoPainel>
    ),

    /* A LINHA DO TEMPO do protótipo (`K.timeline`): o marcador redondo à
       esquerda, a frase e quem/quando embaixo. Rótulo do vocabulário único
       (activity-vocabulary), nunca o tipo cru: a tela e o banco divergiram
       justamente por manter duas listas. Marcador por ator, forma e não cor
       (§5). */
    /* "TAGS DO LEAD" e "CHECKLIST DO CARD" (protótipo, depois da atividade):
       as tags de `crm_leads` do lead em destaque e o plano aplicado a ele
       (#4717). Sem plano, o checklist mostra o vazio do protótipo. */
    "tags-do-lead": (
      <TagsDoLead
        leadId={sectionsLoading ? null : negocioAtivoId}
        tags={leads?.find((l) => l.id === negocioAtivoId)?.tags}
        podeEditar={podeEditarValor && !readonly}
        onSalvo={recarregar}
      />
    ),
    checklist: <ChecklistDoCard leadId={negocioAtivoId} podeEditar={podeCriarTarefa} />,
    atividade: (
      <SecaoDoPainel id="atividade" testId="inbox-atividade" titulo={t("Atividade")}>
        {sectionsLoading ? (
          <Skeleton className="h-14 w-full" />
        ) : activities && activities.length > 0 ? (
          <ul className="grid">
            {activities.map((a) => (
              <li
                key={a.id}
                className="relative grid grid-cols-[28px_1fr] gap-2.5 pb-4 before:absolute before:top-7 before:bottom-0 before:left-[13px] before:w-[1.5px] before:bg-border last:pb-0 last:before:hidden"
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-surface-elevated" aria-hidden>
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0",
                      actorShape(a.actor_kind) === "filled" && "rounded-full bg-accent",
                      actorShape(a.actor_kind) === "ring" &&
                        "rounded-full border border-accent bg-surface",
                      actorShape(a.actor_kind) === "dashed" &&
                        "rounded-full border border-dashed border-border-strong",
                    )}
                  />
                </span>
                <div className="min-w-0 pt-1 text-[13px]">
                  <div className="font-medium">{t(activityLabel(a.type))}</div>
                  {a.reason && <div className="mt-0.5 truncate text-text-muted">{t(a.reason)}</div>}
                  {/* `wrap-anywhere`: o nome do token vem do operador (até 100
                      caracteres, sem espaço às vezes) e não pode empurrar o
                      painel para os lados (#5160). */}
                  <div data-rodape-da-atividade className="mt-0.5 font-mono text-xs text-text-muted wrap-anywhere">
                    {a.performed_by_name ??
                      (a.integracao ? autorDaIntegracao(a.integracao, t) : t(actorLabel(a.actor_kind)))}{" "}
                    · {shortDate(a.performed_at, localeDaData)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <SemLista vazio="Sem atividade." erro={erro} onTentarDeNovo={() => setTentativa((n) => n + 1)} />
        )}
      </SecaoDoPainel>
    ),

    /* Perguntar ao acervo — a MESMA busca que a IA faz, com a origem de cada
       trecho. Colocada DEPOIS das seções de trabalho: é consulta, não é o que o
       atendente abre a conversa para fazer. */
    acervo: (
      <SecaoDoPainel id="acervo" testId="inbox-bloco-acervo" titulo={t("Perguntar ao acervo")}>
        <p className="text-[13px] text-text-muted">
          {t("Pergunte como a IA perguntaria — a resposta vem com a origem de cada trecho.")}
        </p>
        <AcervoSearch podeAbrirFonte={podeAbrirAcervo} />
      </SecaoDoPainel>
    ),
  };

  return (
    <aside className="flex h-full min-w-0 flex-col overflow-x-hidden overflow-y-auto border-l border-border bg-surface">
      <PainelDoContato
        topo={
          /*
            O TOPO DO PROTÓTIPO, centralizado: avatar grande, o nome em fonte de
            título, as tags do contato com o "+", e a linha "Personalizar
            lateral" + recolher. Não é fixo: rola com as seções, como no
            protótipo.

            A linha de baixo existe MESMO sem `onAlternarRecolhido` (o `Sheet`
            do celular, que já tem o próprio gesto de fechar): é por ela que o
            painel do celular chega à personalização.
          */
          <div
            data-testid="inbox-identidade-do-contato"
            className="grid justify-items-center gap-3 px-5 pt-6 pb-4 text-center"
          >
            {/*
              O avatar: a foto do contato quando existe (a mesma rota da lista),
              senão as iniciais. Ele é decoração — `aria-hidden` —, e o nome
              logo abaixo é o texto que o leitor de tela lê.
            */}
            <Avatar data-testid="inbox-avatar-do-contato" aria-hidden className="h-[72px] w-[72px]">
              {contact?.avatar_storage_path && !contact.is_anonymized ? (
                <AvatarImage src={`/api/v1/contacts/${contact.id}/avatar`} alt="" className="object-cover" />
              ) : null}
              <AvatarFallback
                className="bg-surface-elevated font-display text-[27px] font-semibold text-text-muted"
                style={estiloDoAvatar(contact?.is_anonymized ? null : contact?.id)}
              >
                {iniciaisDoNome(displayName)}
              </AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 justify-items-center gap-1">
              {/*
                O NOME, EDITÁVEL ali mesmo (PR #90, 21/12/2026): o lápis abre o
                campo; sem permissão (`podeEditarNome`) fica o título de sempre.
              */}
              {contactId ? (
                <NomeDoContatoEditavel
                  key={contactId}
                  contactId={contactId}
                  nome={contact?.name}
                  rotulo={displayName}
                  podeEditar={podeEditarNome}
                  onSalvo={recarregar}
                  elemento="h2"
                  className="max-w-full font-display text-lg leading-tight font-[650] text-text"
                />
              ) : (
                <h2
                  className="max-w-full font-display text-lg leading-tight font-[650] wrap-anywhere text-text"
                  title={displayName}
                >
                  {displayName}
                </h2>
              )}
              {/* O subtítulo do protótipo: "Cidade — Bairro", do endereço do
                  contato (`contacts.city`/`district`, migration 9041). Sem
                  bairro, só a cidade; sem cidade salva, nada. */}
              {summaryContactId === contactId && dadosDoContato?.cidade ? (
                <p className="text-[13px] text-text-muted" data-testid="inbox-cidade-do-contato">
                  {dadosDoContato.bairro?.trim()
                    ? `${dadosDoContato.cidade} — ${dadosDoContato.bairro.trim()}`
                    : dadosDoContato.cidade}
                </p>
              ) : null}
              {/*
                Ficam aqui os selos do
                contato. O TIPO DO CONTATO (issue 3005, fatia 1) é lido da
                COLUNA (`contacts.contact_type`, migration 0763), nunca da
                etiqueta `fornecedor`: remover a tag não pode apagar o que o
                banco diz. Só o fornecedor ganha selo porque cliente é o padrão.
              */}
              {contact?.contact_type === "fornecedor" && (
                <div className="flex flex-wrap justify-center gap-1">
                  <Badge variant="secondary">{t("Fornecedor")}</Badge>
                </div>
              )}
            </div>

            {/* TAGS DO CONTATO (`contacts.tags`): as etiquetas e o "+" que abre o
                editor de sempre (`ContactTagsEditor`). Com o editor aberto, as
                etiquetas aparecem nele (com o "x" e a cor), e não duas vezes. */}
            <div data-testid="inbox-tags-do-contato" className="grid w-full justify-items-center gap-1">
              <span className="text-[13px] text-text-muted">{t("Tags do contato")}</span>
              <div className="flex flex-wrap items-center justify-center gap-1">
                {!tagEditorOpen &&
                  (readonly || !contactId ? (
                    tags.map((tag) => <ChipDeEtiqueta key={tag} tag={tag} className="h-5 px-1.5 text-[11px]" />)
                  ) : (
                    // O chip com o "x" do protótipo: tirar a etiqueta sem abrir o editor.
                    <TagsDoContatoComX contactId={contactId} tags={tags} />
                  ))}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="w-11 px-0 lg:w-8"
                  disabled={readonly || !contactId}
                  // Aberto, o mesmo botão fecha o editor — e muda de nome: o campo
                  // do editor já se chama "Adicionar tag ao contato".
                  aria-label={tagEditorOpen ? t("Fechar tags do contato") : t("Adicionar tag ao contato")}
                  title={tagEditorOpen ? t("Fechar tags do contato") : t("Adicionar tag ao contato")}
                  aria-expanded={tagEditorOpen}
                  onClick={() => setTagEditorOpen((v) => !v)}
                >
                  {tagEditorOpen ? (
                    <X size={16} weight="regular" aria-hidden />
                  ) : (
                    <Plus size={16} weight="regular" aria-hidden />
                  )}
                </Button>
              </div>
              {tagEditorOpen && contactId && (
                // Contexto de PESSOA: a etiqueta vai para `contacts.tags` (#2979).
                <div className="w-full text-left">
                  <ContactTagsEditor entityId={contactId} orgId={conversation.organization_id} tags={tags} />
                </div>
              )}
            </div>

            <div className="flex items-center gap-1" data-testid="inbox-cabecalho-do-painel">
              <DialogoDosModulos modulos={modulos} capacidades={capacidades} onSalvos={setModulos} />
              {onAlternarRecolhido ? (
                <BotaoDeRecolherDoPainel recolhido={false} onAlternar={onAlternarRecolhido} />
              ) : null}
            </div>
          </div>
        }
        aviso={
          /*
            O AVISO DA RELEITURA QUE FALHOU (#4508) — `role="status"` e não
            `alert`, pelo mesmo critério da faixa da lista (`ConversationList`):
            ele CONVIVE com o conteúdo, não substitui a tela. Fica logo abaixo
            do topo, antes das seções que ele avisa estarem velhas.
          */
          desatualizado ? (
            <div
              data-testid="painel-desatualizado"
              role="status"
              aria-live="polite"
              className="mx-5 mt-4 flex shrink-0 flex-col gap-1 rounded-md border border-warning-border bg-warning-bg/40 p-2 text-xs"
            >
              <p className="text-foreground">
                {t("A última leitura deste contato falhou. Os dados abaixo são da leitura anterior.")}
              </p>
              <Button size="sm" variant="outline" className="mt-1 self-start" onClick={recarregar}>
                {t("Tentar de novo")}
              </Button>
            </div>
          ) : null
        }
        modulos={modulos}
        conteudo={conteudo}
        embutidos={embutidos}
      />

      {/* Montado sempre, fora da ordem: o botão que o abre mora no módulo do
          lead, e ele não pode depender de outro módulo estar visível. */}
      {contactId && defaultPipeline.data && (
        <NewLeadDialog
          open={leadDialogOpen}
          onOpenChange={setLeadDialogOpen}
          pipelineId={defaultPipeline.data.pipeline.id}
          stages={defaultPipeline.data.stages}
          // #3038: mesmo recorte do funil — os campos exigidos pela etapa vão
          // no `settings` do funil padrão que este painel já carregou.
          settings={defaultPipeline.data.pipeline.settings}
          contactId={contactId}
          onCreated={() => {
            setLeadAtivoId(null);
            recarregar();
          }}
        />
      )}
    </aside>
  );
}

/**
 * AS TAGS DO CONTATO NO TOPO DO PAINEL, com o "x" de cada chip (protótipo
 * `#/inbox/c/v1`). Tirar grava pela MESMA porta do editor (`useUpdateContact`,
 * `contacts.tags`); pôr continua no "+".
 */
function TagsDoContatoComX({ contactId, tags }: { contactId: string; tags: string[] }) {
  const t = useT();
  const atualizar = useUpdateContact(contactId);
  return (
    <>
      {tags.map((tag) => (
        <ChipDeEtiqueta key={tag} tag={tag} className="h-5 gap-1 px-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => atualizar.mutate({ tags: tags.filter((v) => v !== tag) })}
            disabled={atualizar.isPending}
            aria-label={`${t("Remover tag")} ${tag}`}
            className="rounded-sm hover:text-destructive"
          >
            <X size={10} weight="bold" aria-hidden />
          </button>
        </ChipDeEtiqueta>
      ))}
    </>
  );
}
