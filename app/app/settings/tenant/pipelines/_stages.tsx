"use client";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Aviso } from "@/components/ui/aviso";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAgentMapping,
  type EtapaDoFunil,
  type MapaDoAgente,
} from "@/hooks/pipelines/useAgentMapping";
import {
  useArquivarEtapa,
  useCriarEtapa,
  useEditarEtapa,
  type PatchDeEtapa,
} from "@/hooks/pipelines/useStages";
import { useAgentsList } from "@/hooks/ai/useAgents";
import { useTaxasDasEtapas } from "@/hooks/pipelines/useWinRates";
import { LEAD_STAGES, type LeadStage } from "@/lib/agent-engine/agent/lead-state";
import { ApiError } from "@/lib/api/types";
import { ROTULO_DO_PASSO } from "@/lib/leads/agent-mapping";
import { TETO_DA_DESCRICAO_DA_ETAPA } from "@/lib/leads/stage-editing";
import type { TaxaDaEtapa } from "@/lib/metrics/taxa-da-etapa";
import {
  Archive,
  CaretLeft,
  CaretRight,
  DragHandle,
  FlowArrow,
  Plus,
  Trash,
  Trophy,
  X,
} from "@/lib/ui/icons";
import { SeloDeAutoria } from "@/components/operacao/SeloDeAutoria";
import { CorDaEtapa } from "./_cor-da-etapa";
import { corDaEtapaValida } from "@/lib/leads/cor-da-etapa";
import { cn } from "@/lib/utils";
import { CampoDoForm, ChaveEmLinha, ComSufixo, RodapeDoForm, SecaoDoForm } from "./_form";
import { useT } from "@/hooks/i18n/useT";

import { mensagemDeErro } from "./_mapping";

/**
 * Onde o dono do negócio transforma o funil que veio de fábrica no funil dele.
 *
 * ⚠️ ESTA TELA EXISTE PORQUE O SISTEMA JÁ DECIDE POR QUEM INSTALA. O gatilho
 * `trg_seed_default_pipeline_for_org` semeia um funil de e-commerce em TODA
 * organização criada — uma clínica abre o produto e vê "Carrinho abandonado",
 * "Aguardando pagamento", "Em separacao". Até aqui não havia tela, rota nem
 * action que renomeasse, criasse ou tirasse uma etapa do quadro.
 *
 * ⚠️ AS REGRAS SÃO DA API; AQUI SÓ HÁ REFLEXO. Nada nesta tela recalcula o que
 * `lib/leads/stage-editing.ts` já decide — quando a operação é impossível, quem
 * diz é o servidor, e a frase dele (escrita para leigo, citando o nome da etapa)
 * vai inteira para a tela. O que a tela faz por conta própria é só o que ela
 * pode saber antes de perguntar: não OFERECER um destino que a API recusaria
 * (etapa de fechamento ou de perda receberia negócios e os daria por encerrados)
 * e avisar ANTES que marcar o fechamento aqui o tira de lá.
 *
 * ⚠️ ARQUIVAR É O ÚNICO "REMOVER" QUE EXISTE, e não é eufemismo:
 * `crm_leads_stage_id_fkey` é `ON DELETE RESTRICT` — o histórico dos negócios
 * aponta para a etapa e apagá-la levaria o histórico junto.
 */

/** A âncora desta seção. O mapeamento linka para cá quando aponta uma lacuna do funil. */
export const ancoraDasEtapas = (pipelineId: string) => `etapas-${pipelineId}`;

/** O papel de uma etapa no desfecho do negócio. `nenhum` é a maioria das colunas. */
export type Papel = "nenhum" | "won" | "lost";

/** O valor do seletor de agente da etapa que quer dizer "nenhum" (o Select não aceita vazio). */
const SEM_AGENTE = "__roteador__";

export function papelDaEtapa(etapa: EtapaDoFunil): Papel {
  if (etapa.is_won) return "won";
  if (etapa.is_lost) return "lost";
  return "nenhum";
}

/**
 * O papel escolhido traduzido no corpo do PATCH.
 *
 * ⚠️ SÓ O QUE MUDA VIAJA. Mandar `is_lost: false` numa etapa que já não é de
 * perda faria a API validar uma desmarcação que ninguém pediu — e ela recusa
 * desmarcação (o funil precisa de uma etapa de perda). O campo do papel que a
 * etapa ABANDONA entra de propósito: sem ele, virar a etapa de perda em etapa de
 * fechamento pediria "ganho e perda ao mesmo tempo".
 */
export function patchDePapel(etapa: EtapaDoFunil, papel: Papel): PatchDeEtapa {
  const patch: PatchDeEtapa = {};
  const querWon = papel === "won";
  const querLost = papel === "lost";
  if (etapa.is_won !== querWon) patch.is_won = querWon;
  if (etapa.is_lost !== querLost) patch.is_lost = querLost;
  return patch;
}

/**
 * As etapas que podem receber os negócios de uma que está sendo arquivada.
 *
 * ⚠️ FECHAMENTO E PERDA FICAM DE FORA, e o motivo é grave o bastante para não
 * ser detalhe de lista: `fn_crm_lead_close_on_stage` fecha o negócio pelo
 * estágio. Mandar N negócios para a etapa de fechamento os marcaria como
 * vendidos, com data de fechamento — receita mexida por alguém arrumando o
 * quadro. A API recusa; a tela nem oferece, porque oferecer é convidar ao erro.
 */
export function destinosPossiveis(etapas: EtapaDoFunil[], etapaId: string): EtapaDoFunil[] {
  return etapas.filter((e) => e.id !== etapaId && !e.is_won && !e.is_lost);
}

/**
 * O vizinho da ESQUERDA depois de levar a etapa da casa `de` para a casa `para`
 * (`null` = primeira coluna) — a única conta que o arrasto e as setas fazem (#4802).
 *
 * É o que o PATCH espera: quem solta a coluna sabe onde ela vai parar, não qual
 * fração de `position` isso vira. A conta é feita na lista SEM a etapa movida,
 * porque é assim que a API mede (`ativas` sem o alvo em `stage-operations.ts`):
 * na lista que ainda a contém, descer "depois da vizinha de baixo" e subir
 * "depois de quem estava duas casas atrás" seriam dois casos; aqui é um só.
 */
export function vizinhoAoSoltar(etapas: EtapaDoFunil[], de: number, para: number): string | null {
  const semAMovida = etapas.filter((_, j) => j !== de);
  return semAMovida[para - 1]?.id ?? null;
}

/** O vizinho da ESQUERDA depois de mover a etapa uma casa, pelas setas. */
export function vizinhoAoMover(
  etapas: EtapaDoFunil[],
  i: number,
  direcao: "subir" | "descer",
): string | null {
  return vizinhoAoSoltar(etapas, i, direcao === "subir" ? i - 1 : i + 1);
}

/** Passo do assistente que cada etapa representa — `mapeamento` do avesso. */
function passoPorEtapa(mapa: MapaDoAgente): Map<string, LeadStage> {
  const m = new Map<string, LeadStage>();
  for (const passo of LEAD_STAGES) {
    const id = mapa[passo];
    if (id) m.set(id, passo);
  }
  return m;
}

/**
 * "1 lead", "4 leads" — a tela recompõe a frase, então pluraliza como o
 * servidor. «Lead» é o nome que o protótipo dá ao card nesta tela.
 */
export function contagemDeNegocios(
  n: number,
  t: (texto: string) => string = (texto) => texto,
): string {
  return `${n} ${n === 1 ? t("lead") : t("leads")}`;
}

/**
 * O que o 422 do arquivamento diz sobre o caso — contagem e QUAL regra recusou.
 *
 * ⚠️ `precisaDestino` VEM DO SERVIDOR, não é re-derivado aqui. A tela troca essa
 * recusa específica por uma pergunta; decidir isso por conta própria ("tem
 * negócio e não é de ganho/perda") faria qualquer recusa NOVA sobre uma etapa
 * comum com negócios sumir atrás da pergunta.
 */
function casoDoErro(e: unknown): { negocios: number | null; precisaDestino: boolean } {
  const d = e instanceof ApiError ? (e.details as Record<string, unknown> | undefined) : undefined;
  return {
    negocios: typeof d?.negocios === "number" ? d.negocios : null,
    precisaDestino: d?.precisa_destino === true,
  };
}

/** O que o painel de arquivamento está esperando do usuário. */
type Arquivamento = {
  etapaId: string;
  /** `null` enquanto a tela ainda não perguntou ao servidor quantos negócios há. */
  negocios: number | null;
  destino: string | null;
  erro: string | null;
};

/** A ajuda curta abaixo do campo — o que o assistente faz com o texto. */
export const AJUDA_DO_CRITERIO =
  "O assistente lê este texto para decidir quando mover o lead para esta etapa.";

/**
 * A frase da taxa histórica (issue #1753) — a CONTAGEM com a amostra à vista.
 *
 * Três formas, e as três são honestas com o que a conta sabe:
 *
 * - `total: 0` → «sem dados». NUNCA «0%»: zero porcento afirmaria «já
 *   passaram 20 e nenhum fechou», que é o oposto do silêncio — e é o número
 *   que a previsão usaria para derrubar a etapa para perto de perda.
 * - com amostra pequena → a fração aparece (é dado), mas o convite não: com 7
 *   casos, arredondar é chute com cara de regra (`MINIMO_DE_CASOS`).
 * - com amostra suficiente → a fração e a régua, para quem opera decidir.
 *
 * O `ganhos`/`total` sai daqui como frase, não como «40%» solto: toda medida
 * publicada vem com a amostra (doutrina `sistema-vivo`, §medida do propósito).
 */
export function fraseDaTaxa(
  taxa: TaxaDaEtapa,
  t: (texto: string) => string = (texto) => texto,
): string {
  if (taxa.total === 0 || taxa.percentual === null) {
    return t("Sem dados no período — nenhum lead encerrado passou por esta etapa.");
  }
  const passaram = `${contagemDeNegocios(taxa.total, t)} ${
    taxa.total === 1
      ? t("encerrado passou por esta etapa")
      : t("encerrados passaram por esta etapa")
  }`;
  const fechamento = `${taxa.ganhos} ${
    taxa.ganhos === 1 ? t("foi ganho") : t("foram ganhos")
  } (${taxa.percentual}%)`;
  const veredito = taxa.sugestao === null ? ` ${t("Poucos casos para sugerir.")}` : "";
  return `${passaram}; ${fechamento}.${veredito}`;
}

/**
 * A ORIGEM do número, sem a qual «39%» é um chute que ninguém consegue
 * contestar. Data numérica em vez de «12 meses»: o texto não envelhece quando
 * a janela muda por query string, e `dd/MM/yyyy` é o mesmo em pt e em es.
 */
export function periodoDaTaxa(
  inicio: string,
  fim: string,
  t: (texto: string) => string = (texto) => texto,
): string {
  return t("Período: de {inicio} a {fim}")
    .replace("{inicio}", format(new Date(inicio), "dd/MM/yyyy"))
    .replace("{fim}", format(new Date(fim), "dd/MM/yyyy"));
}

/**
 * A frase da ETAPA ATUAL (issue #2032) — quem está NA coluna AGORA, medido
 * pela ENTRADA do negócio na etapa (`crm_leads.stage_changed_at`, carimbada
 * pelo trigger da 0071, com `created_at` de reserva para quem não tem carimbo).
 *
 * Duas honestidades nesta frase:
 *
 * - `null` sem ninguém. Etapa vazia não ganha frase — «0 h» afirmaria que
 *   alguém acabou de entrar, que é o oposto do silêncio.
 * - A origem está ESCRITA junto, porque a taxa logo acima é de OUTRA
 *   população (quem passou pela etapa na janela de dias) e este número é de
 *   quem está aqui fora de qualquer janela. Sem as duas frases dizerem qual é
 *   qual, o leitor soma medida que não se soma.
 */
export function fraseDeTempoNaEtapa(
  linha: { quantidade: number; horas_mediana: number | null },
  t: (texto: string) => string = (texto) => texto,
): string | null {
  if (linha.quantidade === 0 || linha.horas_mediana === null) return null;
  const mediana = t("mediana de {horas} h desde a entrada (stage_changed_at)").replace(
    "{horas}",
    String(linha.horas_mediana),
  );
  return `${contagemDeNegocios(linha.quantidade, t)} ${t("nesta etapa agora")} — ${mediana}.`;
}

/**
 * A frase READ-ONLY dos fluxos armados nesta etapa (issue #3603).
 *
 * O gatilho por etapa já existia — quem configurou sabe que ele existe, quem
 * abre o funil depois não descobre: nenhuma tela dizia «entrar aqui dispara uma
 * sequência de toques». Esta linha é só a ponte entre o editor de follow-up e a
 * configuração do funil; ela NÃO edita nada (não há botão, não há seletor), e o
 * texto é o nome que o dono do fluxo deu a ele.
 *
 * Fluxo que pede IA e que nenhum agente com follow-up ligado arma sai com o
 * aviso entre parênteses: o motor o barra, e a linha não pode prometê-lo.
 *
 * `null` quando o campo veio ausente — a leitura dos fluxos falhou ou é cache
 * antigo. Nesse caso a tela não diz nem «tem» nem «não tem»: `[]` é a única
 * situação em que «nenhum fluxo» é afirmação verdadeira.
 */
export function fraseDosFluxosDaEtapa(
  etapa: EtapaDoFunil,
  t: (texto: string) => string = (texto) => texto,
): string | null {
  if (!Array.isArray(etapa.fluxos)) return null;
  if (etapa.fluxos.length === 0) return t("Nenhum fluxo de follow-up armado nesta etapa.");
  // O fluxo que o motor barra por falta de agente aparece, mas marcado: ele
  // existe e está parado, e é esse o conserto que quem lê precisa fazer.
  const aviso = t("não dispara: nenhum agente com follow-up ligado arma este fluxo");
  const nomes = etapa.fluxos.map((f) => (f.sem_agente ? `${f.name} (${aviso})` : f.name)).join(", ");
  return `${t("Fluxos de follow-up armados nesta etapa:")} ${nomes}.`;
}

/**
 * A contagem ao lado do campo de probabilidade, com o convite só quando a
 * amostra sustenta — no protótipo, a dica do campo: «Usar 46%?» e a amostra.
 *
 * ⚠️ NADA GRAVA SOZINHO — este componente só CHAMA `aoAceitar`, que põe o
 * número no campo da chance; quem grava é o «Salvar etapa». A decisão continua
 * sendo de quem opera, e é por isso que a proposta não toca em
 * `crm_lead_scores` nem em nenhuma outra tabela.
 */
function SugestaoDeTaxa({
  taxa,
  inicio,
  fim,
  truncado,
  desabilitado,
  fraseDeTempo,
  tempoTestId,
  aoAceitar,
}: {
  taxa: TaxaDaEtapa;
  inicio: string;
  fim: string;
  /** A leitura bateu o teto da rota: o número é parte do período, não todo. */
  truncado: boolean;
  desabilitado: boolean;
  /** Quem está NA etapa agora (#2032) — outra população, dita à parte. */
  fraseDeTempo: string | null;
  tempoTestId: string;
  aoAceitar: (valor: number) => void;
}) {
  const t = useT();
  const sugestao = taxa.sugestao;
  return (
    <span>
      {sugestao !== null ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-auto px-2 py-1 lg:h-auto"
          disabled={desabilitado}
          data-testid={`usar-taxa-${taxa.etapa_id}`}
          onClick={() => aoAceitar(sugestao)}
        >
          {t("Usar {chance}%?").replace("{chance}", String(sugestao))}
        </Button>
      ) : null}{" "}
      <span data-testid={`taxa-${taxa.etapa_id}`}>
        {fraseDaTaxa(taxa, t)} {periodoDaTaxa(inicio, fim, t)}
        {truncado ? ` ${t("Amostra limitada: este número cobre só parte do período.")}` : ""}
      </span>
      {fraseDeTempo ? (
        <>
          {" · "}
          <span data-testid={tempoTestId}>{fraseDeTempo}</span>
        </>
      ) : null}
    </span>
  );
}

/** `.kb__icon`: o quadrado de 40px com o ícone, no fundo `surface-2`. */
function IconeDaLinha({ children, cor }: { children: ReactNode; cor?: string }) {
  return (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted"
      style={cor ? { color: cor } : undefined}
      aria-hidden
    >
      {children}
    </span>
  );
}

/** Horas da janela → o número e a unidade que o campo mostra («5 dias», «30 horas»). */
export function janelaParaCampo(horas: number | null | undefined): {
  valor: string;
  unidade: "dias" | "horas";
} {
  if (horas == null) return { valor: "", unidade: "dias" };
  if (horas % 24 === 0) return { valor: String(horas / 24), unidade: "dias" };
  return { valor: String(horas), unidade: "horas" };
}

/**
 * O número e a unidade do campo → horas, na régua da rota (1 a 8760).
 * `null` = vazio (a etapa volta ao padrão de 24 h); `"invalido"` = fora da régua.
 */
export function janelaDoCampo(valor: string, unidade: "dias" | "horas"): number | null | "invalido" {
  const bruto = valor.trim().replace(",", ".");
  if (bruto === "") return null;
  const n = Number(bruto);
  if (!Number.isFinite(n) || n <= 0) return "invalido";
  const horas = unidade === "dias" ? n * 24 : n;
  if (!Number.isInteger(horas) || horas < 1 || horas > 8760) return "invalido";
  return horas;
}

/** Os dias da linha curta da lista: a mesma janela, sempre em dias (até uma casa). */
export function diasDaJanela(horas: number | null | undefined): string {
  if (horas == null) return "";
  const dias = horas / 24;
  return Number.isInteger(dias) ? String(dias) : String(Math.round(dias * 10) / 10).replace(".", ",");
}

const ROTULO_DO_PAPEL_NO_FORM: Readonly<Record<Papel, string>> = {
  nenhum: "Normal",
  won: "De fechamento (ganho)",
  lost: "De perda",
};

type RascunhoDaLinha = { nome?: string; dias?: string };
type EtapaNova = { chave: string; nome: string };
type Confirmacao = { etapaId: string; papel: Papel; texto: string; patch: PatchDeEtapa };

export function StagesSection({
  pipelineId,
  ancoraMapeamento,
  aoLerEtapas,
  entre,
  aoPedirMotivos,
}: {
  pipelineId: string;
  /** Para onde mandar quem precisa desfazer o vínculo de uma etapa com o assistente. */
  ancoraMapeamento: string;
  /**
   * Os nomes das etapas a cada leitura deste editor — a primeira e a releitura
   * depois de criar, renomear ou arquivar. A busca da lista de funis (#4593) lê
   * daqui, para não ficar com os nomes de quando a página abriu. `lidasEm` é
   * o instante da leitura (`dataUpdatedAt`): quem recebe decide se ela é mais
   * nova que o que já tem.
   */
  aoLerEtapas?: (nomes: readonly string[], lidasEm: number) => void;
  /**
   * O que mora ENTRE a lista das etapas e o cartão «Etapas deste funil» — no
   * protótipo, a busca dos funis (`K.toolbar` com «Buscar por nome ou etapa…»).
   */
  entre?: ReactNode;
  /** «Motivos de perda» da linha Ganho/Perdido: abre o editor do funil nos motivos (admin). */
  aoPedirMotivos?: () => void;
}) {
  const t = useT();
  const consulta = useAgentMapping(pipelineId);
  const etapasLidas = consulta.data?.etapas;
  const lidasEm = consulta.dataUpdatedAt;
  useEffect(() => {
    if (etapasLidas) aoLerEtapas?.(etapasLidas.map((e) => e.name), lidasEm);
  }, [etapasLidas, lidasEm, aoLerEtapas]);
  const taxas = useTaxasDasEtapas(pipelineId);
  // A15: os agentes que a etapa pode escolher. A lista da tela de Agentes já
  // esconde os arquivados; quem passa a conversa conferirá o roteador na hora.
  // Confere o FORMATO, como as taxas abaixo: um corpo de outra leitura parado no cache não derruba a tela.
  const agentesLidos = useAgentsList().data;
  const agentes = Array.isArray(agentesLidos) ? agentesLidos : [];
  // Confere o FORMATO antes de confiar: esta chave pode receber o corpo de
  // outra leitura parada no cache, e corpo errado não pode virar «sem dados» na
  // tela do gestor.
  const corpoDasTaxas = taxas.data && Array.isArray(taxas.data.taxas) ? taxas.data : null;
  const criar = useCriarEtapa(pipelineId);
  const editar = useEditarEtapa(pipelineId);
  const arquivar = useArquivarEtapa(pipelineId);

  const [erro, setErro] = useState<
    { etapaId: string | null; texto: string; sobrePapel?: boolean } | null
  >(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const [arquivamento, setArquivamento] = useState<Arquivamento | null>(null);
  const [criando, setCriando] = useState<string | null>(null);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  // ⚠️ A LISTA CURTA É UM FORMULÁRIO (protótipo `data-guard`): nome e dias de
  // cada coluna ficam em rascunho até «Salvar etapas», e «Descartar» volta ao
  // gravado. Um PATCH por tecla gravaria "P", "Pr", "Pro"… e dispararia a
  // validação de nome duplicado no meio da digitação.
  const [rascunho, setRascunho] = useState<Record<string, RascunhoDaLinha>>({});
  const [novas, setNovas] = useState<EtapaNova[]>([]);
  const [salvandoLista, setSalvandoLista] = useState(false);
  const contadorDeNovas = useRef(0);

  // A busca dos funis (`entre`) não espera as etapas: ela escolhe o funil, e
  // não pode sumir enquanto este carrega ou falha.
  if (consulta.isError) {
    return (
      <>
        <p className="text-sm text-text-muted" data-testid="etapas-erro-leitura">
          {t("Não foi possível carregar as etapas deste funil agora. Recarregue a página.")}
        </p>
        {entre}
      </>
    );
  }
  if (!consulta.data) {
    return (
      <>
        <p className="text-sm text-text-muted" data-testid="etapas-carregando">
          {t("Carregando as etapas deste funil…")}
        </p>
        {entre}
      </>
    );
  }

  const etapas = consulta.data.etapas;
  // Ganho e Perdido moram na linha fixa do fim da lista (protótipo): a lista
  // numerada é a das colunas em aberto, na ordem do quadro.
  const abertas = etapas.filter((e) => !e.is_won && !e.is_lost);
  const ganho = etapas.find((e) => e.is_won) ?? null;
  const perdido = etapas.find((e) => e.is_lost) ?? null;
  const passos = passoPorEtapa(consulta.data.mapeamento);
  const ocupado =
    criar.isPending || editar.isPending || arquivar.isPending || consulta.isFetching || salvandoLista;
  const selecionada =
    etapas.find((e) => e.id === selecionadaId) ?? abertas[0] ?? etapas[0] ?? null;

  function aplicar(etapaId: string, patch: PatchDeEtapa, aoGravar?: () => void) {
    if (Object.keys(patch).length === 0) return;
    setErro(null);
    setConfirmacao(null);
    // ⚠️ SÓ RECUSA DE PAPEL GANHA O LINK PARA O MAPEAMENTO. O vínculo com o
    // assistente é o que trava trocar ganho/perda; ele não tem nada a ver com
    // nome duplicado nem com ordem.
    const sobrePapel = patch.is_won !== undefined || patch.is_lost !== undefined;
    editar.mutate(
      { stageId: etapaId, patch },
      {
        onSuccess: () => {
          toast.success(t("Etapa atualizada."));
          aoGravar?.();
        },
        onError: (e) => {
          const texto = mensagemDeErro(e, t);
          setErro({ etapaId, texto, sobrePapel });
          toast.error(texto);
        },
      },
    );
  }

  /** Salva a «Etapa selecionada» — pergunta antes quando o papel muda de lugar. */
  function salvarSelecionada(etapa: EtapaDoFunil, patch: PatchDeEtapa, papel: Papel, aoGravar: () => void) {
    if (Object.keys(patch).length === 0) return;
    // ⚠️ O AVISO CITA A ETAPA QUE PERDE A MARCAÇÃO, e é a única informação que
    // importa aqui: "só uma pode" é regra abstrata; «Pago» é a coluna que vai
    // deixar de fechar negócio quando ele confirmar.
    const mudaPapel = patch.is_won !== undefined || patch.is_lost !== undefined;
    const atual = etapas.find((e) => e.id !== etapa.id && (papel === "won" ? e.is_won : e.is_lost));
    if (mudaPapel && (papel === "won" || papel === "lost") && atual) {
      setErro(null);
      setConfirmacao({
        etapaId: etapa.id,
        papel,
        patch,
        texto:
          papel === "won"
            ? `${t("Só uma etapa pode ser a de fechamento. Marcar esta desmarca")} «${atual.name}».`
            : `${t("Só uma etapa pode ser a de perda. Marcar esta desmarca")} «${atual.name}».`,
      });
      return;
    }
    aplicar(etapa.id, patch, aoGravar);
  }

  function pedirArquivamento(etapa: EtapaDoFunil, destino: string | null) {
    setErro(null);
    arquivar.mutate(
      { stageId: etapa.id, destinoId: destino },
      {
        onSuccess: () => {
          setArquivamento(null);
          if (selecionadaId === etapa.id) setSelecionadaId(null);
          toast.success(`«${etapa.name}» ${t("saiu do quadro.")}`);
        },
        onError: (e) => {
          // Negócios parados na etapa não é recusa final: é a pergunta "para
          // onde eles vão?" — e QUEM DIZ que é esse o caso é o servidor
          // (`precisa_destino`), não uma re-derivação daqui.
          const caso = casoDoErro(e);
          setArquivamento({
            etapaId: etapa.id,
            negocios: caso.negocios,
            destino: null,
            erro: caso.precisaDestino ? null : mensagemDeErro(e, t),
          });
        },
      },
    );
  }

  // O arrasto (#4802) só diz de qual casa para qual: a conta do vizinho é a
  // mesma das setas (`vizinhoAoSoltar`), e o pedido é o mesmo PATCH. A lista é
  // a das colunas em aberto — Ganho e Perdido ficam na linha fixa do fim.
  function aoSoltarEtapa(resultado: DropResult) {
    const { source, destination } = resultado;
    if (!destination || destination.index === source.index) return;
    const etapa = abertas[source.index];
    if (!etapa) return;
    aplicar(etapa.id, { depois_de: vizinhoAoSoltar(abertas, source.index, destination.index) });
  }

  /** As setas na alça (protótipo): uma casa para cima ou para baixo, gravando na hora. */
  function moverPelaAlca(e: KeyboardEvent<HTMLElement>, i: number) {
    if (ocupado) return;
    if (e.key === "ArrowUp" && i > 0) {
      e.preventDefault();
      aplicar(abertas[i]!.id, { depois_de: vizinhoAoMover(abertas, i, "subir") });
    }
    if (e.key === "ArrowDown" && i < abertas.length - 1) {
      e.preventDefault();
      aplicar(abertas[i]!.id, { depois_de: vizinhoAoMover(abertas, i, "descer") });
    }
  }

  function mudarLinha(etapaId: string, campo: keyof RascunhoDaLinha, valor: string) {
    setRascunho((antes) => ({ ...antes, [etapaId]: { ...antes[etapaId], [campo]: valor } }));
  }

  function descartarLista() {
    setRascunho({});
    setNovas([]);
    setErro(null);
  }

  /** «Salvar etapas»: um PATCH por coluna que mudou, e um POST por coluna nova. */
  async function salvarLista() {
    const pedidos: Array<{ etapa: EtapaDoFunil; patch: PatchDeEtapa }> = [];
    for (const etapa of abertas) {
      const linha = rascunho[etapa.id];
      if (!linha) continue;
      const patch: PatchDeEtapa = {};
      if (linha.nome !== undefined) {
        const nome = linha.nome.trim();
        if (nome && nome !== etapa.name) patch.name = nome;
      }
      if (linha.dias !== undefined && linha.dias.trim() !== diasDaJanela(etapa.expected_duration_hours)) {
        const horas = janelaDoCampo(linha.dias, "dias");
        if (horas === "invalido") {
          toast.error(t("A janela de esfriando vai de 1 hora a 8760 horas (365 dias)."));
          return;
        }
        if (horas !== (etapa.expected_duration_hours ?? null)) patch.expected_duration_hours = horas;
      }
      if (Object.keys(patch).length > 0) pedidos.push({ etapa, patch });
    }
    const nomesNovos = novas.map((n) => n.nome.trim()).filter((n) => n.length > 0);
    if (pedidos.length === 0 && nomesNovos.length === 0) {
      descartarLista();
      return;
    }
    setErro(null);
    setSalvandoLista(true);
    try {
      for (const { etapa, patch } of pedidos) {
        try {
          await editar.mutateAsync({ stageId: etapa.id, patch });
        } catch (e) {
          const texto = mensagemDeErro(e, t);
          setErro({ etapaId: null, texto });
          toast.error(texto);
          return;
        }
      }
      for (const nome of nomesNovos) {
        try {
          await criar.mutateAsync(nome);
          toast.success(`«${nome}» ${t("entrou no fim do funil.")}`);
        } catch (e) {
          setErro({ etapaId: null, texto: mensagemDeErro(e, t) });
          return;
        }
      }
      if (pedidos.length > 0) toast.success(t("Etapa atualizada."));
      descartarLista();
    } finally {
      setSalvandoLista(false);
    }
  }

  function criarNoFim() {
    const nome = (criando ?? "").trim();
    if (!nome) return;
    setErro(null);
    criar.mutate(nome, {
      onSuccess: () => {
        setCriando(null);
        toast.success(`«${nome}» ${t("entrou no fim do funil.")}`);
      },
      onError: (e) => setErro({ etapaId: null, texto: mensagemDeErro(e, t) }),
    });
  }

  const arquivada = arquivamento ? (etapas.find((e) => e.id === arquivamento.etapaId) ?? null) : null;
  const passoDaArquivada = arquivada ? (passos.get(arquivada.id) ?? null) : null;
  const destinos = arquivada ? destinosPossiveis(etapas, arquivada.id) : [];
  const confirmando = confirmacao ? (etapas.find((e) => e.id === confirmacao.etapaId) ?? null) : null;
  const listaDaSelecionada =
    selecionada && !selecionada.is_won && !selecionada.is_lost ? abertas : etapas;
  const posicaoDaSelecionada = selecionada ? listaDaSelecionada.indexOf(selecionada) : -1;

  return (
    <>
      {/* A busca (`entre`) fica SEMPRE na 2ª posição do fragmento, aqui e no
          carregando/erro: o React a preserva quando as etapas chegam, e quem
          está digitando não perde a caixa. */}
      <>
      <p className="text-[13px] text-text-subtle" id={`ajuda-das-etapas-${pipelineId}`}>
        {t(
          "Arraste pela alça ou use as setas do teclado na alça para mudar a ordem. Renomeie à vontade: o funil se adapta ao seu jeito de vender.",
        )}
      </p>

      {/* ─── 1. A LISTA CURTA (`cfgEtapas`) ─────────────────────────────── */}
      <form
        className="rounded-md border border-border bg-surface"
        noValidate
        data-testid={`etapas-lista-${pipelineId}`}
        onSubmit={(e) => {
          e.preventDefault();
          void salvarLista();
        }}
        onReset={(e) => {
          e.preventDefault();
          descartarLista();
        }}
      >
        {/* O arrasto é o mesmo desenho dos campos do card (#4043, `@hello-pangea/dnd`),
            e as setas na alça continuam porque arrastar sozinho exclui quem usa teclado. */}
        <DragDropContext onDragEnd={aoSoltarEtapa}>
          <Droppable droppableId={`etapas-do-funil-${pipelineId}`}>
            {(lista) => (
              <ol
                ref={lista.innerRef}
                {...lista.droppableProps}
                className="m-0 list-none p-0"
                aria-describedby={`ajuda-das-etapas-${pipelineId}`}
              >
                {abertas.map((etapa, i) => {
                  const linha = rascunho[etapa.id] ?? {};
                  return (
                    <Draggable
                      key={`${etapa.id}:${etapa.name}`}
                      draggableId={etapa.id}
                      index={i}
                      isDragDisabled={ocupado}
                    >
                      {(arrastavel, instantaneo) => (
                        <li
                          ref={arrastavel.innerRef}
                          {...arrastavel.draggableProps}
                          className={cn(
                            "flex min-h-14 items-center gap-2 border-b border-border bg-surface px-4 py-3",
                            instantaneo.isDragging && "opacity-50",
                          )}
                          data-testid={`etapa-${etapa.id}`}
                          onFocusCapture={() => setSelecionadaId(etapa.id)}
                          onClick={() => setSelecionadaId(etapa.id)}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0 cursor-grab lg:size-8"
                            {...arrastavel.dragHandleProps}
                            aria-label={t("Mover {nome}, posição {n} de {total}. Use seta para cima ou para baixo.")
                              .replace("{nome}", etapa.name)
                              .replace("{n}", String(i + 1))
                              .replace("{total}", String(abertas.length))}
                            aria-roledescription={t("item reordenável")}
                            data-testid={`arrastar-${etapa.id}`}
                            disabled={ocupado}
                            onKeyDown={(e) => moverPelaAlca(e, i)}
                          >
                            <DragHandle size={16} aria-hidden />
                          </Button>
                          <span className="w-[18px] shrink-0 text-center font-mono text-[13px] text-text-subtle">
                            {i + 1}
                          </span>
                          <Input
                            value={linha.nome ?? etapa.name}
                            maxLength={80}
                            aria-label={`${t("Nome da etapa")} ${i + 1}`}
                            data-testid={`nome-${etapa.id}`}
                            disabled={ocupado}
                            onChange={(e) => mudarLinha(etapa.id, "nome", e.target.value)}
                            className="min-w-0 flex-1"
                          />
                          <label className="sr-only" htmlFor={`dias-${etapa.id}`}>
                            {t("Dias para alerta de parado")}
                          </label>
                          <Input
                            id={`dias-${etapa.id}`}
                            value={linha.dias ?? diasDaJanela(etapa.expected_duration_hours)}
                            inputMode="numeric"
                            placeholder="1"
                            title={t("Dias até avisar que o lead está parado")}
                            data-testid={`dias-${etapa.id}`}
                            disabled={ocupado}
                            onChange={(e) => mudarLinha(etapa.id, "dias", e.target.value)}
                            className="w-14 shrink-0 text-center"
                          />
                          <span className="hidden text-[13px] text-text-subtle sm:inline">
                            {t("dias")}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0 lg:size-8"
                            aria-label={`${t("Arquivar")} «${etapa.name}»`}
                            data-testid={`arquivar-${etapa.id}`}
                            disabled={ocupado}
                            onClick={() => {
                              setErro(null);
                              setArquivamento({ etapaId: etapa.id, negocios: null, destino: null, erro: null });
                            }}
                          >
                            <Trash size={16} aria-hidden />
                          </Button>
                        </li>
                      )}
                    </Draggable>
                  );
                })}
                {lista.placeholder}
                {novas.map((nova, j) => (
                  <li
                    key={nova.chave}
                    className="flex min-h-14 items-center gap-2 border-b border-border bg-surface px-4 py-3"
                    data-testid="etapa-nova-linha"
                  >
                    <span className="size-8 shrink-0" aria-hidden />
                    <span className="w-[18px] shrink-0 text-center font-mono text-[13px] text-text-subtle">
                      {abertas.length + j + 1}
                    </span>
                    <Input
                      autoFocus
                      value={nova.nome}
                      maxLength={80}
                      aria-label={`${t("Nome da etapa")} ${abertas.length + j + 1}`}
                      data-testid="nova-etapa-nome"
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) =>
                        setNovas((antes) =>
                          antes.map((n) => (n.chave === nova.chave ? { ...n, nome: e.target.value } : n)),
                        )
                      }
                      className="min-w-0 flex-1"
                    />
                    <span className="w-14 shrink-0" aria-hidden />
                    <span className="hidden text-[13px] text-text-subtle sm:inline" aria-hidden>
                      {t("dias")}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 lg:size-8"
                      aria-label={`${t("Tirar")} «${nova.nome}»`}
                      onClick={() => setNovas((antes) => antes.filter((n) => n.chave !== nova.chave))}
                    >
                      <Trash size={16} aria-hidden />
                    </Button>
                  </li>
                ))}
              </ol>
            )}
          </Droppable>
        </DragDropContext>

        {/* Ganho e Perdido: o fim do funil, sempre por último. Tocar abre a
            etapa embaixo, em «Etapa selecionada», como as outras. */}
        <div className="flex min-h-14 flex-wrap items-center gap-2 px-4 py-3">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
            data-testid="etapa-ganho"
            disabled={!ganho}
            onClick={() => ganho && setSelecionadaId(ganho.id)}
          >
            <IconeDaLinha cor="var(--color-success)">
              <Trophy size={20} aria-hidden />
            </IconeDaLinha>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{ganho?.name ?? t("Ganho")}</span>
              <span className="block truncate text-[13px] text-text-subtle">
                {t("Fim do funil, sempre por último")}
              </span>
            </span>
          </button>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
            data-testid="etapa-perdido"
            disabled={!perdido}
            onClick={() => perdido && setSelecionadaId(perdido.id)}
          >
            <IconeDaLinha cor="var(--color-error)">
              <X size={20} aria-hidden />
            </IconeDaLinha>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{perdido?.name ?? t("Perdido")}</span>
              <span className="block truncate text-[13px] text-text-subtle">
                {t("Pede o motivo da perda")}
              </span>
            </span>
          </button>
          {aoPedirMotivos ? (
            <Button type="button" variant="outline" size="sm" onClick={aoPedirMotivos}>
              {t("Motivos de perda")}
            </Button>
          ) : null}
        </div>

        {erro?.etapaId === null && (
          <div className="px-4 pb-3">
            <Aviso tipo="warning" data-testid="etapas-erro">
              {erro.texto}
            </Aviso>
          </div>
        )}

        <RodapeDoForm className="justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="nova-etapa"
            disabled={ocupado}
            onClick={() => {
              contadorDeNovas.current += 1;
              setNovas((antes) => [
                ...antes,
                { chave: `nova-${contadorDeNovas.current}`, nome: t("Nova etapa") },
              ]);
            }}
          >
            <Plus size={16} aria-hidden />
            {t("Nova etapa")}
          </Button>
          <div className="flex items-center gap-2">
            <Button type="reset" variant="outline" size="sm" disabled={ocupado} data-testid="descartar-etapas">
              {t("Descartar")}
            </Button>
            <Button type="submit" size="sm" disabled={ocupado} data-testid="salvar-etapas">
              {t("Salvar etapas")}
            </Button>
          </div>
        </RodapeDoForm>
      </form>

      </>

      {entre}

      <>

      {/* ─── 2. «ETAPAS DESTE FUNIL» E A «ETAPA SELECIONADA» ─────────────── */}
      <div
        className="scroll-mt-20 rounded-md border border-border bg-surface"
        id={ancoraDasEtapas(pipelineId)}
        data-testid={`etapas-${pipelineId}`}
      >
        <SecaoDoForm
          titulo={t("Etapas deste funil")}
          subtitulo={t(
            "Estas são as colunas do seu quadro, na ordem em que o cliente avança. Você pode renomear, criar, reordenar e arquivar.",
          )}
        >
          <p className="text-[13px] text-text-subtle">
            {t("Para mudar a ordem, arraste a coluna pela alça ou use as setas.")}{" "}
            {t("Duas colunas têm papel especial: a")} <b>{t("de fechamento")}</b>{" "}
            {t("é onde o lead vira venda, e a")} <b>{t("de perda")}</b>{" "}
            {t(
              "é onde ele se perde. Cada funil precisa de uma de cada — por isso a marcação se muda de lugar, não se apaga.",
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid={selecionada ? `subir-${selecionada.id}` : undefined}
              disabled={!selecionada || posicaoDaSelecionada <= 0 || ocupado}
              onClick={() =>
                selecionada &&
                aplicar(selecionada.id, {
                  depois_de: vizinhoAoMover(listaDaSelecionada, posicaoDaSelecionada, "subir"),
                })
              }
            >
              <CaretLeft size={16} aria-hidden />
              {t("Mover uma coluna para trás")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid={selecionada ? `descer-${selecionada.id}` : undefined}
              disabled={
                !selecionada || posicaoDaSelecionada >= listaDaSelecionada.length - 1 || ocupado
              }
              onClick={() =>
                selecionada &&
                aplicar(selecionada.id, {
                  depois_de: vizinhoAoMover(listaDaSelecionada, posicaoDaSelecionada, "descer"),
                })
              }
            >
              <CaretRight size={16} aria-hidden />
              {t("Mover uma coluna para frente")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="acrescentar-etapa"
              disabled={ocupado}
              onClick={() => setCriando("")}
            >
              <Plus size={16} aria-hidden />
              {t("Acrescentar etapa ao fim")}
            </Button>
          </div>
        </SecaoDoForm>

        {selecionada ? (
          <EtapaSelecionada
            // Remonta quando a etapa muda OU o servidor relê: rascunho velho
            // nunca fica escondendo o que outra aba gravou.
            key={`${selecionada.id}:${lidasEm}`}
            etapa={selecionada}
            passo={passos.get(selecionada.id) ?? null}
            ancoraMapeamento={ancoraMapeamento}
            agentes={agentes}
            taxas={corpoDasTaxas}
            ocupado={ocupado}
            erro={erro?.etapaId === selecionada.id ? erro : null}
            aoSalvar={(patch, papel, aoGravar) => salvarSelecionada(selecionada, patch, papel, aoGravar)}
            aoArquivar={() => {
              setErro(null);
              setArquivamento({ etapaId: selecionada.id, negocios: null, destino: null, erro: null });
            }}
          />
        ) : null}
      </div>

      {/* ─── A pergunta do papel (protótipo `M['etapa-papel']`) ─────────── */}
      <Dialog open={confirmacao !== null} onOpenChange={(aberto) => !aberto && setConfirmacao(null)}>
        <DialogContent data-testid={confirmacao ? `confirmar-papel-${confirmacao.etapaId}` : undefined}>
          <DialogHeader>
            <DialogTitle>
              {confirmacao?.papel === "lost"
                ? t("Marcar como etapa de perda?")
                : t("Marcar como etapa de fechamento?")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm leading-relaxed">{confirmacao?.texto}</p>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmacao(null)}>
              {t("Cancelar")}
            </Button>
            <Button
              type="button"
              data-testid={confirmacao ? `confirmar-papel-sim-${confirmacao.etapaId}` : undefined}
              onClick={() => {
                if (!confirmacao || !confirmando) return;
                aplicar(confirmando.id, confirmacao.patch);
              }}
            >
              {t("Marcar mesmo assim")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Acrescentar etapa ao fim (protótipo `M['etapa-nova']`) ─────── */}
      <Dialog open={criando !== null} onOpenChange={(aberto) => !aberto && setCriando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Acrescentar etapa ao fim")}</DialogTitle>
          </DialogHeader>
          <CampoDoForm rotulo={t("Nome da nova etapa")} htmlFor={`nova-etapa-${pipelineId}`}>
            <Input
              id={`nova-etapa-${pipelineId}`}
              autoFocus
              value={criando ?? ""}
              maxLength={80}
              placeholder={t("Nome da nova coluna")}
              data-testid="nova-etapa-dialogo"
              onChange={(e) => setCriando(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") criarNoFim();
              }}
            />
          </CampoDoForm>
          {erro?.etapaId === null && <Aviso tipo="warning">{erro.texto}</Aviso>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setCriando(null)}>
              {t("Cancelar")}
            </Button>
            <Button
              type="button"
              data-testid="nova-etapa-criar"
              disabled={ocupado || (criando ?? "").trim().length === 0}
              onClick={criarNoFim}
            >
              {t("Criar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Arquivar etapa (protótipo `M['etapa-arquivar']`) ───────────── */}
      <Dialog open={arquivamento !== null} onOpenChange={(aberto) => !aberto && setArquivamento(null)}>
        <DialogContent data-testid={arquivada ? `arquivar-painel-${arquivada.id}` : undefined}>
          {arquivada && arquivamento ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("Arquivar etapa")} “{arquivada.name}”
                </DialogTitle>
              </DialogHeader>
              {arquivamento.erro ? (
                <p className="text-sm leading-relaxed" data-testid={`arquivar-erro-${arquivada.id}`}>
                  {arquivamento.erro}
                </p>
              ) : (
                <>
                  <p className="text-sm leading-relaxed">
                    {t(
                      "A coluna sai do quadro e para de receber leads novos. Nada é apagado — o histórico de quem passou por ela continua guardado —, mas",
                    )}{" "}
                    <b>{t("não dá para trazer a coluna de volta por aqui")}</b>.
                  </p>
                  {arquivamento.negocios === null ? null : destinos.length === 0 ? (
                    // Sem destino possível não há pergunta a fazer — e mandar
                    // escolher entre nada seria um beco sem saída.
                    <Aviso tipo="warning" data-testid={`arquivar-sem-destino-${arquivada.id}`}>
                      {contagemDeNegocios(arquivamento.negocios, t)}{" "}
                      {arquivamento.negocios === 1
                        ? t("está nesta etapa e não há outra coluna em aberto para recebê-lo.")
                        : t("estão nesta etapa e não há outra coluna em aberto para recebê-los.")}{" "}
                      <b>
                        {t("Crie uma etapa antes de arquivar")} «{arquivada.name}».
                      </b>
                    </Aviso>
                  ) : (
                    <>
                      <p className="text-[13px]" data-testid={`arquivar-pergunta-${arquivada.id}`}>
                        {contagemDeNegocios(arquivamento.negocios, t)}{" "}
                        {arquivamento.negocios === 1
                          ? t("está nesta etapa. Para onde ele vai?")
                          : t("estão nesta etapa. Para onde eles vão?")}
                      </p>
                      <CampoDoForm rotulo={`${t("Para onde vão os leads de")} ${arquivada.name}`}>
                        <Select
                          value={arquivamento.destino ?? ""}
                          onValueChange={(v) => setArquivamento({ ...arquivamento, destino: v })}
                        >
                          <SelectTrigger
                            aria-label={`${t("Para onde vão os leads de")} «${arquivada.name}»`}
                            data-testid={`destino-${arquivada.id}`}
                          >
                            <SelectValue placeholder={t("Escolha a etapa")} />
                          </SelectTrigger>
                          <SelectContent>
                            {destinos.map((d) => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </CampoDoForm>
                    </>
                  )}
                  {/* ⚠️ A SEGUNDA IRREVERSIBILIDADE, e ela era silenciosa.
                      `validarArquivamento` recusa arquivar a etapa de ganho/perda,
                      mas NÃO olha `agent_stage_hint`, e o DELETE não limpa o hint —
                      arquivar simplesmente desliga esse passo do assistente.
                      Avisar da coluna e calar sobre isto era contar metade. */}
                  {passoDaArquivada && (
                    <Aviso tipo="warning" data-testid={`arquivar-perde-passo-${arquivada.id}`}>
                      {t("Esta etapa é a que o assistente usa para")}{" "}
                      <b>{minusculaNoComeco(t(ROTULO_DO_PASSO[passoDaArquivada]))}</b>.{" "}
                      {t(
                        "Arquivando, ele para de mover o card nesse passo até você escolher outra etapa em",
                      )}{" "}
                      <b>{t("Para onde o card vai em cada passo")}</b>.
                      <div className="mt-2">
                        <Button asChild type="button" variant="ghost" size="sm">
                          <a href={`#${ancoraMapeamento}`} onClick={() => setArquivamento(null)}>
                            {t("Ir para o mapeamento do assistente")}
                          </a>
                        </Button>
                      </div>
                    </Aviso>
                  )}
                </>
              )}
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setArquivamento(null)}>
                  {arquivamento.erro ? t("Fechar") : t("Cancelar")}
                </Button>
                {!arquivamento.erro && !(arquivamento.negocios !== null && destinos.length === 0) && (
                  <Button
                    type="button"
                    variant="destructive"
                    data-testid={`arquivar-confirmar-${arquivada.id}`}
                    // Com negócios na etapa, arquivar sem destino não é
                    // oferecido: perder o rastro deles não pode ser um
                    // clique de distância.
                    disabled={ocupado || (arquivamento.negocios !== null && !arquivamento.destino)}
                    onClick={() => pedirArquivamento(arquivada, arquivamento.destino)}
                  >
                    {arquivamento.negocios === null ? t("Arquivar") : t("Mover os leads e arquivar")}
                  </Button>
                )}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      </>
    </>
  );
}

/** «Agendar visita» → «agendar visita»: o passo no meio da frase, como o protótipo. */
function minusculaNoComeco(texto: string): string {
  return texto.charAt(0).toLocaleLowerCase("pt-BR") + texto.slice(1);
}

/**
 * A «ETAPA SELECIONADA» (protótipo `CFG_EXTRA.etapas`): tudo o que a coluna tem,
 * num formulário com «Descartar» e «Salvar etapa».
 *
 * ⚠️ RASCUNHO ATÉ SALVAR. Nada grava a cada tecla nem ao sair do campo: o PATCH
 * sai inteiro no «Salvar etapa», só com o que mudou (`.strict()` na rota, e
 * PATCH vazio é 422). As réguas de cada campo continuam as de antes, conferidas
 * aqui antes de mandar: chance 0–100, janela de 1 a 8760 horas, critério até
 * `TETO_DA_DESCRICAO_DA_ETAPA` caracteres. Vazio é valor legítimo: a chance
 * volta a "sem calibração", a janela ao padrão de 24 h e o critério a `null`.
 */
function EtapaSelecionada({
  etapa,
  passo,
  ancoraMapeamento,
  agentes,
  taxas,
  ocupado,
  erro,
  aoSalvar,
  aoArquivar,
}: {
  etapa: EtapaDoFunil;
  passo: LeadStage | null;
  ancoraMapeamento: string;
  agentes: Array<{ id: string; name: string }>;
  taxas: {
    taxas: TaxaDaEtapa[];
    inicio: string;
    fim: string;
    truncado: boolean;
    tempo_na_etapa?: {
      etapas: Array<{ etapa_id: string; quantidade: number; horas_mediana: number | null }>;
      truncado?: boolean;
    } | null;
  } | null;
  ocupado: boolean;
  erro: { texto: string; sobrePapel?: boolean } | null;
  aoSalvar: (patch: PatchDeEtapa, papel: Papel, aoGravar: () => void) => void;
  aoArquivar: () => void;
}) {
  const t = useT();
  const janela = janelaParaCampo(etapa.expected_duration_hours);
  const inicial = {
    nome: etapa.name,
    cor: corDaEtapaValida(etapa.color) ? (etapa.color as string) : null,
    papel: papelDaEtapa(etapa),
    chance: etapa.win_probability == null ? "" : String(etapa.win_probability),
    janelaValor: janela.valor,
    janelaUnidade: janela.unidade,
    avisar: etapa.avisar_na_central === true,
    agente: etapa.agent_id ?? SEM_AGENTE,
    criterio: etapa.description ?? "",
  };
  const [f, setF] = useState(inicial);
  const muda = <K extends keyof typeof inicial>(campo: K, valor: (typeof inicial)[K]) =>
    setF((antes) => ({ ...antes, [campo]: valor }));

  // Ganho e perda valem 100 e 0 na regra (`lib/leads/previsao.ts`): o número
  // gravado ali seria lido por ninguém e entenderia mal quem lê a tela.
  const fixa = f.papel !== "nenhum";
  const taxa = taxas?.taxas.find((linha) => linha.etapa_id === etapa.id) ?? null;
  const tempo = taxas?.tempo_na_etapa?.etapas.find((linha) => linha.etapa_id === etapa.id) ?? null;
  const fraseDeTempo = tempo && !etapa.is_won && !etapa.is_lost ? fraseDeTempoNaEtapa(tempo, t) : null;
  const usados = f.criterio.trim().length;
  const excedeu = usados > TETO_DA_DESCRICAO_DA_ETAPA;

  function salvar() {
    const patch: PatchDeEtapa = {};
    const nome = f.nome.trim();
    if (nome && nome !== etapa.name) patch.name = nome;
    if (f.cor !== inicial.cor) patch.color = f.cor;
    Object.assign(patch, patchDePapel(etapa, f.papel));
    if (!fixa && f.chance.trim() !== inicial.chance) {
      const bruto = f.chance.trim().replace(/%$/, "");
      if (bruto === "") patch.win_probability = null;
      else {
        const numero = Number(bruto);
        if (!Number.isInteger(numero) || numero < 0 || numero > 100) {
          toast.error(t("A chance de fechamento vai de 0 a 100."));
          return;
        }
        patch.win_probability = numero;
      }
    }
    if (f.janelaValor !== inicial.janelaValor || f.janelaUnidade !== inicial.janelaUnidade) {
      const horas = janelaDoCampo(f.janelaValor, f.janelaUnidade);
      if (horas === "invalido") {
        toast.error(t("A janela de esfriando vai de 1 hora a 8760 horas (365 dias)."));
        return;
      }
      if (horas !== (etapa.expected_duration_hours ?? null)) patch.expected_duration_hours = horas;
    }
    if (f.avisar !== inicial.avisar) patch.avisar_na_central = f.avisar;
    if (f.agente !== inicial.agente) patch.agent_id = f.agente === SEM_AGENTE ? null : f.agente;
    const criterio = f.criterio.trim();
    if (criterio !== (etapa.description ?? "")) {
      if (criterio.length > TETO_DA_DESCRICAO_DA_ETAPA) {
        toast.error(
          t("O critério da etapa vai até {teto} caracteres.").replace(
            "{teto}",
            String(TETO_DA_DESCRICAO_DA_ETAPA),
          ),
        );
        return;
      }
      patch.description = criterio === "" ? null : criterio;
    }
    aoSalvar(patch, f.papel, () => undefined);
  }

  return (
    <form
      noValidate
      data-testid={`etapa-selecionada-${etapa.id}`}
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
      onReset={(e) => {
        e.preventDefault();
        setF(inicial);
      }}
    >
      <SecaoDoForm
        className="border-t border-border"
        titulo={`${t("Etapa selecionada:")} ${etapa.name}`}
        subtitulo={t("Toque numa etapa da lista acima para ajustar.")}
      >
        {/* Uma coluna que apareceu no quadro sem o dono ter criado precisa
            dizer de onde veio — senão o assistente muda o funil e a única
            pista fica no log que nenhuma tela lê. */}
        <SeloDeAutoria
          kind={etapa.last_change_actor_kind ?? null}
          em={etapa.last_change_at ?? null}
          className={`etapa-autoria-${etapa.id}`}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <CampoDoForm rotulo={t("Nome da etapa")} htmlFor={`sel-nome-${etapa.id}`}>
            <Input
              id={`sel-nome-${etapa.id}`}
              value={f.nome}
              maxLength={80}
              disabled={ocupado}
              data-testid={`nome-selecionada-${etapa.id}`}
              onChange={(e) => muda("nome", e.target.value)}
            />
          </CampoDoForm>
          {/* #4802 (item 2): a cor que o QUADRO já pintava — `crm_stages.color`,
              a MESMA coluna que o `StageColumn` lê, pelo PATCH de etapa. */}
          <CampoDoForm rotulo={t("Cor da etapa")}>
            <CorDaEtapa
              etapa={{ id: etapa.id, name: etapa.name, color: f.cor }}
              desabilitado={ocupado}
              aoEscolher={(cor) => muda("cor", cor)}
            />
          </CampoDoForm>
          <CampoDoForm
            rotulo={t("Papel da etapa")}
            dica={`${t("Papel de")} ${etapa.name} ${t("no funil")}`}
          >
            <Select value={f.papel} onValueChange={(v) => muda("papel", v as Papel)} disabled={ocupado}>
              <SelectTrigger
                aria-label={`${t("Papel de")} «${etapa.name}» ${t("no funil")}`}
                data-testid={`papel-${etapa.id}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["nenhum", "won", "lost"] as const).map((p) => (
                  <SelectItem key={p} value={p}>
                    {t(ROTULO_DO_PAPEL_NO_FORM[p])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CampoDoForm>
          {/* A calibração da previsão (issue #1535). Ganho e perda valem 100 e
              0 NA REGRA, então o campo fica desabilitado ali. */}
          <CampoDoForm
            rotulo={t("Chance de fechamento")}
            htmlFor={`sel-chance-${etapa.id}`}
            dica={
              fixa ? (
                t("Etapa de fechamento ou de perda: a chance vale 100 e 0 na regra, sem calibração.")
              ) : taxas && taxa ? (
                <SugestaoDeTaxa
                  taxa={taxa}
                  inicio={taxas.inicio}
                  fim={taxas.fim}
                  truncado={taxas.truncado}
                  desabilitado={ocupado}
                  fraseDeTempo={
                    fraseDeTempo
                      ? `${fraseDeTempo}${
                          taxas.tempo_na_etapa?.truncado
                            ? ` ${t("Amostra limitada: este número cobre só parte dos leads abertos do funil.")}`
                            : ""
                        }`
                      : null
                  }
                  tempoTestId={`tempo-etapa-${etapa.id}`}
                  aoAceitar={(valor) => muda("chance", String(valor))}
                />
              ) : fraseDeTempo ? (
                <span data-testid={`tempo-etapa-${etapa.id}`}>{fraseDeTempo}</span>
              ) : null
            }
          >
            <ComSufixo sufixo="%">
              <Input
                id={`sel-chance-${etapa.id}`}
                inputMode="numeric"
                value={fixa ? "" : f.chance}
                disabled={ocupado || fixa}
                placeholder={fixa ? (f.papel === "won" ? "100" : "0") : "—"}
                data-testid={`probabilidade-${etapa.id}`}
                onChange={(e) => muda("chance", e.target.value)}
              />
            </ComSufixo>
          </CampoDoForm>
          {/* #1532: a janela de "esfriando", em horas no banco
              (`expected_duration_hours`), em dias ou horas na tela. */}
          <CampoDoForm
            rotulo={t("Janela de esfriando (vazio = 24 h de padrão)")}
            htmlFor={`sel-janela-${etapa.id}`}
          >
            <Input
              id={`sel-janela-${etapa.id}`}
              inputMode="numeric"
              value={f.janelaValor}
              disabled={ocupado}
              data-testid={`janela-${etapa.id}`}
              onChange={(e) => muda("janelaValor", e.target.value)}
            />
          </CampoDoForm>
          <CampoDoForm rotulo={t("Janela de esfriando")}>
            <Select
              value={f.janelaUnidade}
              onValueChange={(v) => muda("janelaUnidade", v as "dias" | "horas")}
              disabled={ocupado}
            >
              <SelectTrigger
                aria-label={`${t("Janela de esfriando")} — «${etapa.name}»`}
                data-testid={`janela-unidade-${etapa.id}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dias">{t("dias")}</SelectItem>
                <SelectItem value="horas">{t("horas")}</SelectItem>
              </SelectContent>
            </Select>
          </CampoDoForm>
          {/* Numa venda com pagamento na entrega o momento que pede ação é o
              pedido confirmado, não o ganho — e quem sabe qual etapa é essa é
              a organização. Ver a migration 0440. */}
          <div className="grid content-center">
            <ChaveEmLinha rotulo={t("Avisar a equipe na Central quando um lead entrar aqui")}>
              <Switch
                checked={f.avisar}
                onCheckedChange={(v) => muda("avisar", v)}
                disabled={ocupado}
                aria-label={`${t("Avisar a equipe na Central quando um lead entrar em")} «${etapa.name}»`}
                data-testid={`avisar-${etapa.id}`}
              />
            </ChaveEmLinha>
          </div>
          {/* A15: quando um negócio entra aqui, a conversa do contato passa para
              este agente, a partir da próxima mensagem do cliente. Sem escolha,
              a etapa não troca nada e o roteador decide, como sempre. */}
          <CampoDoForm
            rotulo={t("Agente que atende nesta etapa")}
            dica={t(
              "Vale nos números com roteador de agentes que mantém o agente da conversa, para agentes que fazem parte dele.",
            )}
          >
            <Select value={f.agente} onValueChange={(v) => muda("agente", v)} disabled={ocupado}>
              <SelectTrigger
                aria-label={`${t("Agente que atende em")} «${etapa.name}»`}
                data-testid={`agente-${etapa.id}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_AGENTE}>{t("O roteador decide")}</SelectItem>
                {agentes.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CampoDoForm>
          {/* #4836 — O CRITÉRIO DA ETAPA: o agente lê `crm_stages.description`
              (`crm_list_stages`) para decidir quando mover o card. Sem
              `maxLength` de propósito: o navegador truncaria a colagem em
              silêncio; aqui a recusa é visível e o contador aparece no excesso. */}
          <CampoDoForm
            rotulo={t("Critério da etapa")}
            opcional
            largo
            htmlFor={`criterio-${etapa.id}`}
            dica={
              excedeu ? (
                <span
                  className="font-medium text-warning-fg"
                  data-testid={`criterio-contagem-${etapa.id}`}
                  aria-live="polite"
                >
                  {usados}/{TETO_DA_DESCRICAO_DA_ETAPA}
                </span>
              ) : (
                t(AJUDA_DO_CRITERIO)
              )
            }
          >
            <Textarea
              id={`criterio-${etapa.id}`}
              value={f.criterio}
              rows={3}
              disabled={ocupado}
              data-testid={`criterio-${etapa.id}`}
              onChange={(e) => muda("criterio", e.target.value)}
              placeholder={t(
                "Ex.: entra aqui quando o cliente aprova o orçamento e pede o link de pagamento.",
              )}
            />
          </CampoDoForm>
        </div>

        {passo && (
          <Aviso tipo="info" data-testid={`passo-de-${etapa.id}`}>
            {t("O assistente usa esta etapa para")}{" "}
            <b>{minusculaNoComeco(t(ROTULO_DO_PASSO[passo]))}</b>.{" "}
            <a className="underline underline-offset-2" href={`#${ancoraMapeamento}`}>
              {t("Mudar isso")}
            </a>
          </Aviso>
        )}

        {/* #3603 — «quais fluxos disparam ao entrar aqui» é LEITURA: o fluxo se
            configura no editor de follow-up; o funil só diz o que já está
            armado. Sem o campo (leitura falhou ou cache antigo), nada aparece. */}
        {Array.isArray(etapa.fluxos) ? (
          <div className="grid gap-1.5" data-testid={`fluxos-de-${etapa.id}`}>
            {etapa.fluxos.length === 0 ? (
              <p className="text-[13px] text-text-subtle">
                {t("Nenhum fluxo de follow-up armado nesta etapa.")}
              </p>
            ) : (
              <>
                <b className="text-[13px]">{t("Fluxos de follow-up armados nesta etapa:")}</b>
                <ul className="m-0 list-none p-0">
                  {etapa.fluxos.map((fluxo) => (
                    <li
                      key={fluxo.id}
                      className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 last:border-b-0"
                    >
                      <IconeDaLinha>
                        <FlowArrow size={20} aria-hidden />
                      </IconeDaLinha>
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{fluxo.name}</div>
                        {fluxo.sem_agente ? (
                          <div className="text-[13px] text-text-subtle">
                            {t("não dispara: nenhum agente com follow-up ligado arma este fluxo")}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid={`arquivar-selecionada-${etapa.id}`}
            disabled={ocupado}
            onClick={aoArquivar}
          >
            <Archive size={16} aria-hidden />
            {t("Arquivar")}
          </Button>
        </div>

        {erro && (
          <Aviso tipo="warning" data-testid={`etapa-erro-${etapa.id}`}>
            {erro.texto}
            {passo && erro.sobrePapel && (
              <>
                {" "}
                <a className="underline underline-offset-2" href={`#${ancoraMapeamento}`}>
                  {t("Ir para o mapeamento do assistente")}
                </a>
                .
              </>
            )}
          </Aviso>
        )}
      </SecaoDoForm>
      <RodapeDoForm>
        <Button type="reset" variant="outline" disabled={ocupado} data-testid={`descartar-etapa-${etapa.id}`}>
          {t("Descartar")}
        </Button>
        <Button type="submit" disabled={ocupado} data-testid={`salvar-etapa-${etapa.id}`}>
          {t("Salvar etapa")}
        </Button>
      </RodapeDoForm>
    </form>
  );
}
