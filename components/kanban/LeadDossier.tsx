"use client";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { useActiveOrg, usePermission, useUser } from "@/hooks/auth/AuthProvider";
import { ROLE_RANK } from "@/lib/auth/types";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useLeadTimeline } from "@/hooks/leads/useLeadTimeline";
import { useContatosRelacionados } from "@/hooks/leads/useContatosRelacionados";
import type { Lead } from "@/lib/types/leads";
import { PencilSimple } from "@/lib/ui/icons";
import { ContatoDoNegocio } from "./ContatoDoNegocio";
import { EditLeadDialog } from "./EditLeadDialog";
import { FotoDoContato } from "./FotoDoContato";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { KanbanCardActions, MoverEtapaNoCelular } from "./KanbanCardActions";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { cn } from "@/lib/utils";
import { BarraDaSubtela, ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { CONFIGURAR_DA_AREA, itensVisiveis } from "@/lib/navigation/areas";
import {
  AcoesRapidasDaGaveta,
  CabecalhoDaGaveta,
  LinhaDoTelefoneEChance,
  ProximoPassoDaGaveta,
  Sobretitulo,
  SugestaoDaIaNaGaveta,
} from "./GavetaDoLead";
import { AnotacoesDoCliente } from "@/components/inbox/AnotacoesDoCliente";
import { podeEditarDiagnostico } from "@/lib/contacts/diagnostico-do-contato";
import { NiveisDaOrigem } from "@/components/contacts/NiveisDaOrigem";
import { origemDoContato } from "@/lib/leads/origem-do-contato";
import { AtalhosDoNegocio } from "./AtalhosDoCard";
import { ConversaNoDossie } from "./ConversaNoDossie";
import { ConversasDosNumeros } from "./ConversasDosNumeros";
import { LeadFieldsForm, type ControleDosCamposDoNegocio } from "./LeadFieldsForm";
import { RevisaoDoDocumento } from "./RevisaoDoDocumento";
import { ScoreSlot } from "./ScoreSlot";
import { ClassificacaoComercial } from "./ClassificacaoComercial";
import { LeadTimeline } from "./LeadTimeline";
import { PropostasDoNegocio } from "./PropostasDoNegocio";
import { TarefasDoNegocio } from "./TarefasDoNegocio";
import { EtapaNoDossie } from "./EtapaNoDossie";
import { BarraDeEtapas } from "./BarraDeEtapas";
import { diasNaEtapa, type EtapaDaBarra } from "@/lib/kanban/barra-de-etapas";
import { SecaoDoDossie, useSecoesRecolhidas } from "./SecaoDoDossie";
import { CobrancasDoCliente } from "@/components/pagamentos/CobrancasDoCliente";
import { VendasDoNegocio } from "@/components/vendas/VendasDoNegocio";
import { FinanceiroDoVinculo } from "@/components/financeiro/FinanceiroDoVinculo";
import { resolveLeadOwner } from "@/lib/kanban/owner";
import type { AtalhoDoCard } from "@/lib/leads/atalhos-do-card";
import { formatValorDoNegocio, MOEDA_PADRAO } from "@/lib/money";
import type { CustomFieldDef } from "@/components/contacts/CustomFieldsEditor";

interface Props {
  /**
   * No painel, quem manda é a gaveta. Na página inteira não há o que fechar — o
   * padrão é aberto e o valor não é lido.
   */
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  /**
   * A MOLDURA (#4151): `painel` é a gaveta lateral de sempre; `pagina` é a
   * página inteira, com cabeçalho próprio e duas colunas no desktop.
   *
   * ─── Por que uma VARIANTE, e não um componente de conteúdo extraído ────────
   *
   * O caminho preferido era extrair o conteúdo para um `ConteudoDoDossie` e
   * montá-lo dos dois lados. A extração ameaça o drawer: cinco provas de
   * regressão leem `LeadDossier.tsx` como FONTE — a ordem `ConversaNoDossie`
   * antes de `LeadTimeline` (`tests/unit/dossie-atalho-conversa`), o
   * `LeadFieldsForm` montado aqui (`campo-condicional-nos-pontos-de-renderizacao`),
   * o `<ContatoDoNegocio contactId={lead.contact_id} pipelineId={pipelineId}>`
   * (`funil-mostra-dados-do-cliente`), o `<EtapaNoDossie … onMudar={onMudarEtapa}>`
   * com a régua de mover card (`etapa-pelo-dossie`) e a presença dos dois blocos
   * que o card compacto esconde (`KanbanCard.densidade`). Mover o conteúdo é
   * mover a composição que esses testes cobram do arquivo — e o conserto seria
   * reescrever teste alheio para acompanhar o refactor, que é exatamente o que
   * esta onda não faz.
   *
   * Com a variante, o drawer continua montando o que sempre montou, os blocos
   * são os MESMOS objetos nos dois formatos (as variáveis abaixo), e a página não
   * ganha uma segunda cópia de nada.
   */
  variante?: "painel" | "pagina";
  /**
   * O endereço da página inteira do negócio (`/app/leads/[id]/pagina?voltar=…`).
   * Só o QUADRO passa: a lista e o calendário continuam abrindo o painel, e o
   * botão não aparece onde não há página para onde ir.
   */
  expandirHref?: string;
  /** O destino do "Voltar" da página inteira — ver `lib/leads/pagina-do-negocio`. */
  voltarHref?: string;
  lead: Lead;
  pipelineId: string;
  fieldDefs?: CustomFieldDef[];
  stageName: string;
  ownerNames?: Map<string, string | null>;
  /**
   * As etapas do funil e quem move. Presentes (o quadro passa), o cabeçalho
   * troca o nome da etapa por um seletor — ver `EtapaNoDossie` — e ganha a
   * barra de etapas no topo (`BarraDeEtapas`), que lê `is_won`/`is_lost` para
   * deixar os desfechos de fora. Ausentes (o calendário, por enquanto), fica o
   * texto de antes, sem barra.
   */
  etapas?: EtapaDaBarra[];
  onMudarEtapa?: (stageId: string) => void;
  /**
   * OS ATALHOS DO CARD (#3487): o que está em `crm_pipelines.settings.atalhos`,
   * já lido por `atalhosDoFunil`. Quem monta o dossiê tem o funil em mão — o
   * quadro, a lista e o calendário recebem `pipeline`/`funil` inteiros —, então
   * a lista vem por prop em vez de o dossiê sair buscando por conta própria.
   * Ausente = nenhum botão, que é o comportamento de antes da entrega.
   */
  atalhos?: AtalhoDoCard[];
}

function formatValor(cents: number | null, currency: string | null): string {
  // Mesma régua e mesmo locale do card e do total da coluna (`formatValorDoNegocio`).
  if (cents === null) return "—";
  return formatValorDoNegocio(cents, currency ?? MOEDA_PADRAO, { semCentavos: true });
}

/**
 * O dossiê do negócio: cabeçalho vivo → Contato → Dados do negócio → Linha do
 * tempo (issue #3181).
 *
 * ─── A ORDEM, e por que ela inverteu ────────────────────────────────────────
 *
 * A ordem antiga era Contato → Linha do tempo → Dados do negócio, e o argumento
 * dela era bom: quem abre um lead quer primeiro saber O QUE ACONTECEU. O que ela
 * não previu foi o crescimento da linha do tempo. Com uso real, mensagens,
 * mudanças de etapa, automações e follow-ups empurram os CAMPOS DO FUNIL para
 * baixo de uma parede de rolagem — e os campos são justamente o que se preenche
 * durante o atendimento (destino, datas, passageiros, produtos vendidos). A
 * ordem dos campos já segue a lógica do atendimento; com a linha do tempo no
 * meio, essa lógica se perdia e os campos ficavam vazios.
 *
 * A inversão não joga a linha do tempo fora: ela passa a ser a CONSULTA, depois
 * do que se PREENCHE. E as três seções viraram recolhíveis, com o estado
 * lembrado, para quem quiser o contrário de volta.
 *
 * ─── O estado lembrado é POR NAVEGADOR ──────────────────────────────────────
 *
 * A preferência que já existe (`interface_settings`) é da ORGANIZAÇÃO e exige
 * papel de admin para ser escrita — reclinar uma seção mudaria a tela de todo
 * mundo. O pedido foi "por usuário", então o estado vai para o `localStorage`
 * (ver `SecaoDoDossie.tsx`, que declara o custo). Não nasceu schema novo.
 *
 * Fora deste PR: a sugestão 3 do autor (ordem das seções configurável por
 * funil) — ela pede uma preferência por FUNIL, que hoje não existe em lugar
 * nenhum, e não caberia sem inventar schema.
 *
 * SALVAR NÃO FECHA. Quem edita precisa ver a atividade que acabou de gerar
 * entrar na timeline; fechar esconderia o registro justamente de quem o
 * produziu, e a funcionalidade que prova "sua ação fica registrada" provaria
 * isso para todo mundo menos para o autor.
 *
 * ─── A PÁGINA INTEIRA (#4151) ───────────────────────────────────────────────
 *
 * O painel de 28rem é bom para espiar e ruim para trabalhar: duas colunas de
 * campos, a descrição e a linha do tempo não cabem lado a lado, e o histórico
 * empurra o formulário para fora da vista. A `variante="pagina"` desenha o MESMO
 * conteúdo em página: cabeçalho com nome, etapa e valor; dados e descrição à
 * esquerda, tarefas e linha do tempo à direita no desktop; uma coluna na tela
 * estreita. Nada aqui é uma segunda implementação — são as mesmas variáveis de
 * bloco montadas noutra moldura.
 */

/** Quantas entradas a linha do tempo mostra com a seção recolhida (#3181). */
const ENTRADAS_COM_A_LINHA_RECOLHIDA = 3;

export function LeadDossier({
  open = true,
  onOpenChange,
  variante = "painel",
  expandirHref,
  voltarHref,
  lead,
  pipelineId,
  fieldDefs = [],
  stageName,
  ownerNames,
  etapas,
  onMudarEtapa,
  atalhos,
}: Props) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const origem = origemDoContato(lead.source_metadata, lead.source);
  // Sem prop, nenhum botão: quem abre o dossiê TEM o funil em mão (o quadro, a
  // lista e o calendário passam `atalhos`) e é de lá que sai o `settings`. Ler
  // o cache do react-query aqui dentro custaria um `QueryClientProvider`
  // obrigatório em todo teste que monta o dossiê — inclusive os que existiam
  // antes desta entrega — para economizar uma prop que o chamador já tem.
  const atalhosDoCard = atalhos ?? [];
  const campos = useRef<HTMLDivElement | null>(null);
  const formulario = useRef<ControleDosCamposDoNegocio | null>(null);
  const naPagina = variante === "pagina";
  // A página inteira não tem "aberto/fechado": ela É o negócio. A gaveta
  // continua lendo a prop — é ela que diz quando buscar a linha do tempo.
  const emFoco = naPagina || open;
  const timeline = useLeadTimeline(emFoco ? lead.id : null, lead.contact_id);
  /**
   * As pessoas relacionadas, aqui, para decidir se a seção dos números existe
   * (#3669). O hook é o MESMO que `ContatoDoNegocio` usa — a chave de cache é
   * uma só, então isto não é uma consulta a mais: é a mesma resposta, lida por
   * dois componentes. Negócio sem relação não monta a seção, e é assim que quem
   * não usa a lista vê exatamente a tela de antes.
   *
   * `emFoco`, e não `open`: a página inteira não tem aberto/fechado, e sem isto
   * a seção dos números nunca apareceria nela.
   */
  const relacionadas = useContatosRelacionados(emFoco ? lead.id : null);
  const temPessoaRelacionada = (relacionadas.data?.data.length ?? 0) > 0;
  const { fechadas, alternar, abrir } = useSecoesRecolhidas();
  const timelineRecolhida = fechadas.has("linha-do-tempo");
  // As três MAIS RECENTES: a rota devolve `performed_at` decrescente, então o
  // corte é no início da lista, não no fim.
  const itensDaTimeline = timelineRecolhida
    ? timeline.itens.slice(0, ENTRADAS_COM_A_LINHA_RECOLHIDA)
    : timeline.itens;
  const temMaisNaTimeline = timeline.itens.length > ENTRADAS_COM_A_LINHA_RECOLHIDA;
  // O atalho do cabeçalho precisa rolar DEPOIS de a seção estar aberta: rolar
  // num mesmo tique mediria a altura de antes, com os campos ainda escondidos.
  const [pedidoDeRolagem, setPedidoDeRolagem] = useState(0);
  const [editando, setEditando] = useState(false);
  /** Celular: onde o "⋯" (Mais ações do lead) entra, no topo da página do lead. */
  const [alvoDoMenuDoLead, setAlvoDoMenuDoLead] = useState<HTMLElement | null>(null);
  const celular = useTelaDeCelular();
  useEffect(() => {
    if (pedidoDeRolagem === 0) return;
    campos.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pedidoDeRolagem]);
  const owner = resolveLeadOwner(lead, ownerNames);
  const score = lead.score ?? null;
  // N1 — o atalho "Nova proposta" é manager+ (mesmo gate do envio, mesma
  // régua do BulkActionBar). O dossiê não tinha nenhuma checagem de papel;
  // esta é a primeira, no padrão já estabelecido do kanban.
  const user = useUser();
  const activeOrg = useActiveOrg();
  const podeCriarProposta =
    user.is_platform_admin ||
    (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager) ||
    false;
  // A MESMA régua do arrasto e do "Mover para…" do card (`KanbanCardActions`).
  const podeMoverCard = usePermission("pipeline.move_card");
  const podeCriarContato = usePermission("contact.create");
  // Tarefas são `agent`+, a mesma régua da tela de Tarefas e da rota — e o
  // suporte temporário só lê, como lá (`requireSupportWrite`).
  const podeEditarTarefas =
    (user.is_platform_admin && !user.support) ||
    (activeOrg ? ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent : false);
  // Confirmar o que o documento disse é EDITAR O CARD: `agent`+, a MESMA régua
  // que a rota de decisão exige (`requireRole("agent")`). Abaixo disso a fila
  // ainda aparece — ler o que a IA leu é informação —, mas sem os botões.
  const podeConfirmarDoDocumento = podeEditarTarefas;
  /**
   * AS ANOTAÇÕES DO CLIENTE (#5713): quem edita o bloco do topo.
   *
   * A régua é a MESMA da aba Diagnóstico da ficha — `podeEditarDiagnostico`, a
   * função que a ficha usa: `agent`+ e o acompanhamento administrativo só
   * grava em `full`. O contato anonimizado o próprio bloco confere, porque é
   * ele quem lê a ficha; aqui só existe o `contact_id`.
   */
  const podeEditarAnotacao = podeEditarDiagnostico({}, user, activeOrg?.role ?? null);
  // Classificar como não comercial é decisão sobre o negócio: a rota exige
  // `requireRole("agent")` + `requireSupportWrite`, a MESMA régua de editar
  // tarefas (suporte temporário lê, não escreve).

  /**
   * As props da linha do tempo, montadas UMA vez e usadas nos dois estados da
   * seção. Duplicar o bloco seria a maneira mais fácil de os dois divergirem —
   * e o recolhido é justamente o estado menos olhado por quem revisa.
   *
   * São as props, e não o elemento da linha do tempo já montado numa variável
   * lá em cima: `tests/unit/dossie-atalho-conversa` prova que o bloco da
   * conversa aparece ANTES da linha do tempo lendo a posição do primeiro
   * elemento dela no arquivo, e uma variável içada para o topo do componente
   * inverteria essa leitura sem nada ter mudado na tela — o teste passaria a
   * medir a posição de uma variável, e não da seção.
   */
  const propsDaLinhaDoTempo = {
    itens: itensDaTimeline,
    chegouAoVivo: timeline.chegouAoVivo,
    isLoading: timeline.isLoading,
    isError: timeline.isError,
  };

  /**
   * ⭐ OS BLOCOS, MONTADOS UMA VEZ (#4151).
   *
   * Cada variável é o MESMO elemento nos dois formatos: a gaveta empilha, a
   * página distribui em colunas. Antes desta entrega, uma página inteira só
   * existiria como uma segunda cópia desta composição — e a cópia que ninguém
   * revisita é a que diverge.
   */
  /**
   * AS ANOTAÇÕES DO CLIENTE (#5713) — no TOPO, e não numa seção no meio.
   *
   * O componente é o MESMO do Inbox (`AnotacoesDoCliente`): mesma fonte
   * (`custom_fields.diag_observacoes`), mesma gravação que relê a ficha antes
   * do `PATCH` e toca só essa chave, mesmas regras de permissão. Um segundo
   * editor aqui divergiria na primeira mudança de regra.
   *
   * A POSIÇÃO é o pedido: quem abre o card quer ler a anotação antes de
   * decidir qual conversa retomar, sem rolar. Por isso o bloco fica logo abaixo
   * do cabeçalho (onde mora a barra de etapas) e acima das seções recolhíveis.
   * Negócio sem contato vinculado não monta nada — não há ficha para ler.
   */
  const anotacoesDoCliente = lead.contact_id ? (
    <div data-testid="dossie-anotacoes" className="rounded-md border border-border p-3">
      <AnotacoesDoCliente
        key={lead.contact_id}
        contactId={lead.contact_id}
        usuarioId={user.id}
        podeEditar={podeEditarAnotacao}
      />
    </div>
  ) : null;

  /* O score NÃO aparece na timeline: recálculo é telemetria e não emite
     atividade (silêncio para telemetria, pulso para mudança de estado).
     Sem esta linha, quem visse o número mudando no cabeçalho e nunca na
     timeline concluiria que a timeline está incompleta. */
  const carimboDoScore = score?.at ? (
    <p className="pt-2 text-[11px] text-text-muted">
      {t("Probabilidade recalculada automaticamente")} ·{" "}
      {new Date(score.at).toLocaleString(tagDoIdioma)}
    </p>
  ) : null;

  /* OS ATALHOS DO CARD (#3487) — logo abaixo do cabeçalho, ANTES de
     tudo que rola. A entrega inteira existe para o atendente não sair do
     card: um botão que exige rolar até o fim é o mesmo que copiar o
     telefone e colar no softphone. Sem atalho configurado, nada é
     desenhado — nem separador, nem faixa vazia. */
  const atalhosDoNegocio = (
    <AtalhosDoNegocio atalhos={atalhosDoCard} lead={lead} contactId={lead.contact_id} />
  );

  /* #4191, item 1 do mantenedor: a ROTA (`POST`/`DELETE …/classificacao-comercial`)
     existia e nenhuma tela a chamava. Aqui a ficha passa a chamá-la, e o texto
     sai do dicionário (`useT` dentro do componente). O `key` remonta o bloco
     quando a classificação muda — o estado local não sobrevive à linha nova.
     Nas duas molduras (gaveta e página inteira), como os atalhos. */
  const classificacaoComercial = (
    <ClassificacaoComercial
      key={`${lead.id}:${lead.nao_comercial_em ?? "comercial"}`}
      lead={lead}
      podeEditar={podeEditarTarefas}
    />
  );

  const conversa = (
    <ConversaNoDossie
      conversa={lead.conversa}
      contactId={lead.contact_id}
      phone={lead.contact_phone}
    />
  );

  /* ① Contato — os dados do CLIENTE: telefone e e-mail numa aba, links
     (Instagram, site, Google Meu Negócio…) na outra. Vêm do contato, não
     do lead. Primeira porque é o contexto de quem está falando. */
  const contato = (
    <SecaoDoDossie
      id="contato"
      titulo={t("Contato")}
      recolhida={fechadas.has("contato")}
      aoAlternar={alternar}
    >
      <ContatoDoNegocio
        contactId={lead.contact_id}
        pipelineId={pipelineId}
        leadId={lead.id}
        lead={lead}
        podeCriarContato={podeCriarContato}
      />
    </SecaoDoDossie>
  );

  /* Os OUTROS NÚMEROS DO CLIENTE (#3669, fatia 1): as conversas e as
     ligações das "Pessoas relacionadas", que até aqui só existiam como
     anotação. Só existe quando há relacionado — negócio de um número só
     fica idêntico ao de antes, sem seção vazia. */
  const numeros = temPessoaRelacionada ? (
    <SecaoDoDossie
      id="numeros-do-negocio"
      titulo={t("Conversas e ligações dos números")}
      recolhida={fechadas.has("numeros-do-negocio")}
      aoAlternar={alternar}
    >
      <ConversasDosNumeros leadId={emFoco ? lead.id : null} />
    </SecaoDoDossie>
  ) : null;

  /* ② Dados do negócio — o que se PREENCHE, agora ANTES da linha do
     tempo (#3181). */
  const dadosDoNegocio = (
    <SecaoDoDossie
      id="dados-do-negocio"
      titulo={t("Dados do lead")}
      recolhida={fechadas.has("dados-do-negocio")}
      aoAlternar={alternar}
    >
      {origem.googleAds && (
        <dl className="mb-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs uppercase text-muted-foreground">{t("Origem")}</dt>
            <dd className="mt-1">{t("Google Ads")}</dd>
          </div>
          <NiveisDaOrigem origem={origem} />
        </dl>
      )}
      <div ref={campos}>
        {/* ⚠️ A REVISÃO FICA AQUI, dentro do card, e é esta linha que o
            mantenedor cobrou no #3415: a fila existia como API e não tinha
            consumidor na tela — o mesmo que não existir. Acima do
            formulário porque é o histórico do que o documento disse, e o
            formulário é o destino do que for confirmado. */}
        <RevisaoDoDocumento
          leadId={lead.id}
          podeDecidir={podeConfirmarDoDocumento}
          aoDecidir={(confirmado) => formulario.current?.confirmarCampo(confirmado)}
        />
        <LeadFieldsForm
          lead={lead}
          pipelineId={pipelineId}
          fieldDefs={fieldDefs}
          controle={formulario}
          // Na página, a descrição ganha a área de texto alta: é o campo que
          // se lê e se reescreve, não uma linha de apoio ao lado de outros
          // cinco. No painel de 28rem, três linhas seguem sendo o certo.
          descricaoAlta={naPagina}
        />
      </div>
    </SecaoDoDossie>
  );

  /* As tarefas SEGUEM antes da linha do tempo: a timeline conta o que já
     aconteceu, a tarefa é o que ainda falta fazer — e quem abre o card
     para agir procura o próximo passo primeiro. Não entram no
     recolhimento deste PR: o autor citou as três seções acima, e tarefa
     é trabalho em curso, não consulta. */
  const tarefas = (
    <TarefasDoNegocio
      leadId={lead.id}
      contactId={lead.contact_id}
      podeEditar={podeEditarTarefas}
      aberto={emFoco}
    />
  );

  /* ③ Linha do tempo — a CONSULTA, por último. Recolhida, mostra as três
     entradas mais recentes e o "ver tudo" (pedido do autor): a seção
     fecha sem deixar a pergunta "e o que aconteceu por último?" sem
     resposta. */
  const linhaDoTempo = (
    <SecaoDoDossie
      id="linha-do-tempo"
      titulo={t("Linha do tempo")}
      recolhida={timelineRecolhida}
      aoAlternar={alternar}
      className={naPagina ? undefined : "flex-1"}
      conteudoRecolhido={
        <>
          <LeadTimeline {...propsDaLinhaDoTempo} />
          {/* Só quando há o que ver: "ver tudo" numa lista de três seria um
              botão que não leva a lugar nenhum. */}
          {temMaisNaTimeline && (
            <button
              type="button"
              onClick={() => alternar("linha-do-tempo")}
              className="mt-2 text-xs text-text-muted underline-offset-2 hover:text-text hover:underline"
            >
              {t("Ver tudo")}
            </button>
          )}
        </>
      }
    >
      <LeadTimeline {...propsDaLinhaDoTempo} />
    </SecaoDoDossie>
  );

  /* As VENDAS registradas: cada compra do cliente neste negócio,
     com valor, data e tags — várias por negócio (recompra). Conta no painel de
     vendas em qualquer etapa do card. Escrever é `agent`+, a mesma régua da
     rota; o leitor vê a lista sem o botão. */
  const vendas = (
    <SecaoDoDossie
      id="vendas"
      titulo={t("Vendas")}
      recolhida={fechadas.has("vendas")}
      aoAlternar={alternar}
    >
      <VendasDoNegocio
        leadId={lead.id}
        titulo={lead.title}
        moeda={(lead.currency ?? activeOrg?.currency ?? MOEDA_PADRAO).toUpperCase()}
        somenteLeitura={!podeEditarTarefas}
      />
      <CobrancasDoCliente leadId={lead.id} />
    </SecaoDoDossie>
  );

  /* O FINANCEIRO do negócio (migration 9850): o que está em aberto, o que foi
     pago e o total por moeda dos lançamentos com `crm_lead_id` deste negócio.
     Quem decide se aparece é o próprio bloco (a régua do Faturamento). */
  const financeiro = (
    <FinanceiroDoVinculo
      org={activeOrg}
      vinculo={{ crm_lead_id: lead.id }}
      moldura={(conteudo) => (
        <SecaoDoDossie
          id="financeiro"
          titulo={t("Financeiro")}
          recolhida={fechadas.has("financeiro")}
          aoAlternar={alternar}
        >
          {conteudo}
        </SecaoDoDossie>
      )}
    />
  );

  /* N1 — seção "Propostas", depois da linha do tempo. Some sozinha
     (null) quando a capacidade está desligada — ver PropostasDoNegocio. */
  const propostas = (
    <PropostasDoNegocio
      leadId={lead.id}
      pipelineId={pipelineId}
      podeCriar={podeCriarProposta}
    />
  );

  /**
   * ⭐ A PÁGINA INTEIRA (#4151).
   *
   * Duas colunas a partir de `lg`: à esquerda o que se LÊ e se PREENCHE (contato
   * e dados do negócio, com a descrição alta); à direita o que se ACOMPANHA
   * (tarefas, linha do tempo, propostas). Em tela estreita, `grid-cols-1` — a
   * mesma ordem de leitura do painel, sem rolagem lateral.
   *
   * Os observáveis (`data-realtime-status`, `data-refetch-divergencias`) vêm
   * junto: a pergunta "a assinatura morreu ou nada aconteceu?" não pode
   * depender de o negócio ter sido aberto na gaveta.
   */
  if (variante === "pagina") {
    /* O "Dossiê do lead" do protótipo (`dossie()` em areas-crm.js): cabeçalho
       com "‹ Funil", título, "contato · etapa" e as ações; um cartão com o
       negócio (avatar, valor, etapa, responsável, chance, atalhos) e outro com
       as seções, uma embaixo da outra, na ordem do protótipo. */
    const nomeDoContato = lead.contact_label?.trim() || null;
    return (
      <div
        className={cn("flex w-full max-w-[780px] flex-col", celular ? "gap-4 pb-24" : "gap-6")}
        data-variante="pagina"
        data-realtime-status={timeline.realtimeStatus.toLowerCase()}
        data-refetch-divergencias={timeline.seguranca.divergencias}
      >
        <header className="flex flex-col gap-3">
          <Link
            href={voltarHref ?? "#"}
            data-testid="negocio-voltar"
            className="max-lg:hidden inline-flex w-fit items-center gap-1.5 text-sm font-medium text-text hover:underline"
          >
            <IconeDoMenu nome="left" pequeno />
            {t("Funil")}
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1
                className="font-display text-[2.25rem] leading-[1.05] font-semibold tracking-tight max-lg:sr-only"
                data-testid="negocio-titulo"
              >
                {t("Dossiê do lead")}
              </h1>
              <p className="mt-1 text-base text-text-muted">
                {[nomeDoContato ?? lead.title, stageName].filter(Boolean).join(" · ")}
              </p>
            </div>
            {celular ? (
              <>
                <BarraDoDossieNoCelular voltarHref={voltarHref ?? "/app/kanban"} />
                {/* Marcar como perdido e Ganho presos embaixo (protótipo
                    `mobile-novo`, `#/funil/dossie/d1`), por cima da barra de abas. */}
                {podeMoverCard && (lead.status ?? "open") === "open" && (
                <div
                  className="fixed inset-x-0 z-30 grid grid-cols-2 gap-2 border-t border-border bg-surface px-4 py-3 [&_button]:w-full"
                  // Logo acima da barra de abas (a mesma régua do botão flutuante).
                  style={{ bottom: "max(var(--rodape-ocupado, 0px), env(safe-area-inset-bottom, 0px))" }}
                  data-testid="desfecho-do-dossie-no-celular"
                >
                  <KanbanCardActions forma="pagina" lead={lead} pipelineId={pipelineId} />
                </div>
                )}
              </>
            ) : (
            <div className="flex flex-wrap gap-2">
              <BotaoConfigurarDaArea area="funil" className="h-10" />
              <KanbanCardActions forma="pagina" lead={lead} pipelineId={pipelineId} />
            </div>
            )}
          </div>
        </header>

        <section
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-sm"
          data-testid="negocio-cabecalho"
        >
          <div className="flex items-start gap-3">
            <FotoDoContato
              contactId={lead.contact_id ?? null}
              temFoto={lead.contact_has_avatar === true}
              nome={nomeDoContato ?? lead.title}
              tamanho="grande"
              ia={lead.owner_kind === "ai"}
            />
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg leading-6 font-semibold break-words">{lead.title}</p>
              {nomeDoContato && <p className="text-[13px] text-text-muted">{nomeDoContato}</p>}
            </div>
            <div className="text-right">
              <p className="text-xs text-text-muted">{t("Valor")}</p>
              <p
                data-testid="dossie-valor"
                className="font-display text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums"
              >
                {formatValor(lead.value_cents, lead.currency)}
              </p>
            </div>
          </div>
          <div className={cn("grid gap-4", celular ? "grid-cols-2 gap-3" : "grid-cols-1 sm:grid-cols-2")}>
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="text-[13px] font-medium">{t("Etapa do funil")}</p>
              {etapas && onMudarEtapa ? (
                <EtapaNoDossie
                  grande
                  etapaAtual={lead.stage_id}
                  etapas={etapas}
                  podeMover={podeMoverCard}
                  onMudar={onMudarEtapa}
                />
              ) : (
                <span className="text-sm">{stageName}</span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <p className="text-[13px] font-medium">{t("Responsável")}</p>
              <KanbanCardActions
                forma="responsavel"
                lead={lead}
                pipelineId={pipelineId}
                rotuloDoResponsavel={owner.name}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {score && (
              <ScoreSlot
                forma="selo"
                probability={score.probability}
                band={score.band}
                reason={score.reason}
                factors={score.factors.slice(0, 3)}
              />
            )}
            <button
              type="button"
              onClick={() => {
                abrir("dados-do-negocio");
                setPedidoDeRolagem((n) => n + 1);
              }}
              className="inline-flex h-8 items-center rounded-md border border-border-control bg-surface px-3 text-[13px] font-medium hover:bg-surface-elevated"
            >
              {t("Editar campos")}
            </button>
          </div>
          {atalhosDoNegocio}
          {carimboDoScore}
        </section>

        <section
          className={
            celular
              ? // No celular cada seção é um cartão (protótipo `mobile-novo`).
                "flex flex-col gap-2.5 [&>*]:rounded-[16px] [&>*]:border [&>*]:border-border [&>*]:bg-surface [&>*]:px-4 [&>*]:py-3"
              : "flex flex-col rounded-lg border border-border bg-surface px-5 pb-5 shadow-sm"
          }
          data-testid="negocio-colunas"
        >
          {/* As anotações do cliente ficam no topo (#5713); depois a ordem do protótipo. */}
          {anotacoesDoCliente && <div className={celular ? undefined : "pt-5"}>{anotacoesDoCliente}</div>}
          {conversa}
          {numeros}
          {contato}
          {dadosDoNegocio}
          {vendas}
          {financeiro}
          {classificacaoComercial}
          {tarefas}
          {linhaDoTempo}
          {propostas}
        </section>
      </div>
    );
  }

  /**
   * A GAVETA (fidelidade ao protótipo, `openDealDrawer` + `dealBody`): cabeçalho
   * "Lead" com o lápis e o fechar; o corpo na ordem do protótipo. Contato, dados
   * do negócio, vendas, tarefas, propostas e anotações continuam inteiros no
   * "Dossiê completo" (a variante `pagina` acima) — registrado no PLANO.md.
   */
  const etapaDeRetomada = etapas?.find((e) => !e.is_won && !e.is_lost)?.id ?? null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={
          celular
            ? // No celular a gaveta ocupa a tela (a página do lead do protótipo
              // `mobile-novo`): o "voltar" do topo fecha, e o X da gaveta sai.
              "flex w-full max-w-none flex-col gap-0 p-0 sm:max-w-none [&>button.absolute]:hidden"
            : "flex w-full flex-col gap-0 p-0 sm:max-w-[480px]"
        }
        // Observável pelo mesmo motivo do board: "a assinatura morreu" e "nada
        // aconteceu" têm a mesma aparência, que é silêncio.
        data-realtime-status={timeline.realtimeStatus.toLowerCase()}
        // Observável como no board: "a entrega morreu" e "nada aconteceu"
        // têm a mesma aparência, e no dossiê a segunda é ainda mais crível —
        // negócio sem novidade é um estado normal.
        data-refetch-divergencias={timeline.seguranca.divergencias}
      >
        {/* `.drawer__head`: título, lápis e o fechar (o X da gaveta fica em
            `top-4 right-4`; o lápis para antes dele). */}
        <SheetHeader
          className={
            celular
              ? "flex-row items-center gap-1 space-y-0 px-2 py-2"
              : "flex-row items-center gap-3 space-y-0 border-b border-border py-4 pr-14 pl-5"
          }
        >
          {celular && (
            <button
              type="button"
              onClick={() => onOpenChange?.(false)}
              aria-label={t("Voltar")}
              className="inline-grid h-11 w-11 place-items-center rounded-full text-text active:bg-surface-elevated"
            >
              <IconeDoMenu nome="left" />
            </button>
          )}
          <SheetTitle
            className={celular ? "sr-only" : "min-w-0 flex-1 font-display text-lg leading-[1.2]"}
          >
            {t("Lead")}
          </SheetTitle>
          {celular && <span className="flex-1" />}
          <button
            type="button"
            onClick={() => setEditando(true)}
            aria-label={t("Editar lead")}
            className="inline-grid h-10 w-10 place-items-center rounded-md text-text hover:bg-surface-elevated"
          >
            <PencilSimple size={20} aria-hidden />
          </button>
          {celular && <span ref={setAlvoDoMenuDoLead} className="contents" />}
        </SheetHeader>

        <div
          className={cn(
            "flex flex-1 flex-col overflow-y-auto",
            celular ? "gap-3 px-4 pt-1 pb-6" : "gap-5 p-5",
          )}
          data-testid="gaveta-do-lead"
        >
          <CabecalhoDaGaveta lead={lead} centralizado={celular} />
          <div
            className={cn(
              "flex flex-col",
              celular ? "gap-3 rounded-[16px] border border-border bg-surface p-4" : "contents",
            )}
          >
          <div className="flex flex-col gap-1">
            <Sobretitulo>{t("Valor estimado")}</Sobretitulo>
            <p
              data-testid="dossie-valor"
              className="font-display text-4xl leading-none font-semibold tracking-tight text-text tabular-nums"
            >
              {formatValor(lead.value_cents, lead.currency)}
            </p>
          </div>
          {etapas && (
            <div className="flex flex-col gap-2">
              <Sobretitulo>
                {podeMoverCard && onMudarEtapa ? t("Etapa — toque para mover") : t("Etapa")}
              </Sobretitulo>
              <BarraDeEtapas
                forma="botoes"
                etapaAtual={lead.stage_id}
                etapas={etapas}
                podeMover={podeMoverCard}
                onMudar={onMudarEtapa}
                dias={diasNaEtapa(lead)}
              />
            </div>
          )}
          {celular && etapas && podeMoverCard && onMudarEtapa && (
            <MoverEtapaNoCelular
              lead={lead}
              etapas={etapas}
              pipelineId={pipelineId}
              onMudarEtapa={onMudarEtapa}
            />
          )}
          </div>
          <ProximoPassoDaGaveta
            leadId={lead.id}
            aberto={emFoco}
            podeEditar={podeEditarTarefas}
            nomes={ownerNames}
          />
          <AcoesRapidasDaGaveta lead={lead} />
          <KanbanCardActions
            forma="gaveta"
            lead={lead}
            pipelineId={pipelineId}
            dossieHref={expandirHref}
            etapaDeRetomada={etapaDeRetomada}
            alvoDoMenuNoTopo={celular ? alvoDoMenuDoLead : null}
            aoAbrirCampos={() => {
              abrir("dados-do-negocio");
              setPedidoDeRolagem((n) => n + 1);
            }}
          />
          <LinhaDoTelefoneEChance lead={lead} />
          {/* Só com lançamento ligado: a gaveta segue o protótipo, e o bloco
              vazio seria uma linha nova para todo negócio sem financeiro. */}
          <FinanceiroDoVinculo
            org={activeOrg}
            vinculo={{ crm_lead_id: lead.id }}
            ocultarVazio
            moldura={(conteudo) => (
              <div className="flex flex-col gap-2.5" data-testid="financeiro-da-gaveta">
                <Sobretitulo>{t("Financeiro")}</Sobretitulo>
                {conteudo}
              </div>
            )}
          />
          <SugestaoDaIaNaGaveta lead={lead} pipelineId={pipelineId} />
          <div className="flex flex-col gap-2.5">
            <Sobretitulo>{t("Histórico")}</Sobretitulo>
            <LeadTimeline
              itens={timeline.itens}
              chegouAoVivo={timeline.chegouAoVivo}
              isLoading={timeline.isLoading}
              isError={timeline.isError}
            />
          </div>
          <KanbanCardActions forma="desfecho" lead={lead} pipelineId={pipelineId} />
        </div>
        {editando && (
          <EditLeadDialog open onOpenChange={setEditando} lead={lead} pipelineId={pipelineId} />
        )}
      </SheetContent>
    </Sheet>
  );
}

/**
 * A barra da sub-tela do "Dossiê do lead" no celular (protótipo `mobile-novo`,
 * `#/funil/dossie/d1`): voltar ao funil, o título no meio e o "⋯" com os mesmos
 * itens do botão "Configurar" do computador. Só montada no celular.
 */
function BarraDoDossieNoCelular({ voltarHref }: { voltarHref: string }) {
  const t = useT();
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const itens = itensVisiveis(CONFIGURAR_DA_AREA.funil.itens, visiveis, doCatalogo);
  return (
    <BarraDaSubtela
      voltar={{ href: voltarHref, rotulo: t("Funil") }}
      titulo={t("Dossiê do lead")}
      tituloDoMenu={t("Configurar")}
      menu={
        itens.length > 0 ? (
          <>
            {itens.map((item) => (
              <ItemDoMenuDaSubtela key={item.slug} icone="config" href={item.href}>
                {t(item.label)}
              </ItemDoMenuDaSubtela>
            ))}
          </>
        ) : undefined
      }
    />
  );
}
