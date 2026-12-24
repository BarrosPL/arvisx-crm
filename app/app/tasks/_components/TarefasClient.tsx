"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { definirFiltroDasTarefas } from "@/app/actions/settings/definirFiltroDasTarefas";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { ArrowsClockwise, Plus, Stack } from "@/lib/ui/icons";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";
import { Folha } from "@/components/crm-celular/Folha";
import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO, PontoDoBotao } from "@/components/shell/AcoesDoTopo";
import { BotaoFlutuante } from "@/components/shell/BotaoFlutuante";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { useTasks } from "@/hooks/tasks/useTasks";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useSectors, type Sector } from "@/hooks/team/useSectors";
import type { EscopoDaTelaDeTarefas } from "@/lib/tarefas/escopo-do-atendente";
import { responsavelDoFiltro, type FiltroDeResponsavel } from "@/lib/tarefas/filtro-de-responsavel";
import type { NovaTarefa, SituacaoDaTarefa, Tarefa } from "@/lib/tarefas/tipos";

import { CalendarioDeTarefas } from "./CalendarioDeTarefas";
import { FormularioDeTarefa } from "./FormularioDeTarefa";
import { ChecklistsPorCard } from "./ChecklistsPorCard";
import { ListaDeTarefas } from "./ListaDeTarefas";
import { QuadroDeTarefas } from "./QuadroDeTarefas";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

/** "aberto" não é uma situação do banco: é o filtro que a tela abre por padrão. */
type FiltroDeSituacao = "aberto" | SituacaoDaTarefa;

/** Um funil do seletor. A lista vem da página (servidor): `GET /api/v1/pipelines` exige manager. */
export interface FunilDoFiltro {
  id: string;
  name: string;
}

export function TarefasClient({
  podeEditar,
  filtroInicial = "todos",
  escopoProprio = null,
  funis = [],
  setoresLigados = false,
}: {
  podeEditar: boolean;
  /**
   * O filtro com que a tela ABRE (#4737), decidido no servidor: o
   * `?assigned_to=me` do endereço, ou o último que a pessoa escolheu, ou
   * "Minhas" quando o papel é de atendente. Nunca recalculado aqui — o
   * componente só parte dele.
   */
  filtroInicial?: FiltroDeResponsavel;
  /**
   * O recorte que a RLS aplica a esta pessoa (`escopoDaTelaDeTarefas`), ou
   * `null` quando ela vê a equipe. Com recorte, a tela diz o que a lista traz
   * e não oferece os colegas: o banco entregaria só as tarefas deles que esta
   * pessoa criou, e o filtro pareceria a lista inteira do colega. "Todos" fica,
   * porque é exatamente o que a policy entrega — inclusive a tarefa que ela
   * criou e entregou a alguém.
   */
  escopoProprio?: EscopoDaTelaDeTarefas;
  funis?: FunilDoFiltro[];
  /** Módulo opcional de setores (doc 213), lido no servidor pela página. Ausente = desligado. */
  setoresLigados?: boolean;
}) {
  const t = useT();
  const usuario = useUser();
  /**
   * Os quatro modos da aba. "cards" é a visão POR CARD (#4717, item 3): as
   * etapas de cada cadência agrupadas pelo negócio, com o ✔ por item — a mesma
   * lista do painel do Inbox, sem abrir card.
   */
  const [modo, setModo] = useState<"lista" | "calendario" | "quadro" | "cards">("lista");
  const [situacao, setSituacao] = useState<FiltroDeSituacao>("aberto");
  // O desenho do celular só monta em tela estreita (servidor e jsdom: computador).
  const celular = useTelaDeCelular();
  const [folhaDeFiltros, setFolhaDeFiltros] = useState(false);
  const [responsavel, setResponsavel] = useState<FiltroDeResponsavel>(filtroInicial);
  // A gravação da preferência vai numa transição: trocar o filtro não pode
  // bloquear a lista, e a action é o que faz a escolha sobreviver à recarga.
  const [, iniciarGravacao] = useTransition();
  // Setor de atendimento (Fiscal, Contábil, DP, TI, etc.). "todos" = sem filtro.
  const [setor, setSetor] = useState<string>("todos");
  // Setores é módulo opcional (doc 213): desligado, as rotas respondem 404 e o
  // pedido nem sai — sem setores, o seletor não aparece. O roster de setores por
  // atendente não é mais pedido aqui (#4883): o mapa "responsável → setor" saiu
  // junto com o selo que ele alimentava.
  const { data: setoresResp } = useSectors(setoresLigados);
  const setores = useMemo(() => setoresResp?.data ?? [], [setoresResp]);
  // O SETOR DO SELO NÃO SAI DAQUI (#4883): quem decide é o servidor — setor da
  // conversa, senão o do negócio, senão (fallback, declarado) o do responsável,
  // em `lib/tarefas/setor-da-tarefa.ts`. A tela só dá NOME ao id que veio em
  // `tarefa.setor`; o filtro usa a mesma decisão, na rota. Montado uma vez para
  // a lista e o quadro — eles não pedem setores por conta própria.
  const setoresPorId = useMemo(
    () => new Map<string, Sector>(setores.map((s) => [s.id, s])),
    [setores],
  );

  // `/team/assignable` exige agent: o viewer tomaria 403 (e um authz.denied no
  // audit) a cada visita. Ele fica com Todos, Minhas e Sem responsável.
  const { data: membros } = useAssignableMembers(podeEditar);

  /*
   * O filtro de setor NÃO estreita mais a lista de responsáveis (#4883). Ele
   * dizia "tarefas de quem é do setor", e aí limitar o seletor aos membros
   * fazia sentido. Agora o setor vem da conversa (ou do negócio): a tarefa que
   * EXIBE "Internacionais" pode estar com alguém de "Nacionais" — que é
   * justamente o caso que este conserto existe para mostrar. Estreitar por
   * vínculo esconderia essa combinação, repetindo o defeito no seletor.
   */

  // "todos" = sem filtro (a tela abre assim). Qualquer outro valor é o id de um funil.
  const [funil, setFunil] = useState<string>("todos");
  const [emEdicao, setEmEdicao] = useState<Tarefa | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [prazoSugerido, setPrazoSugerido] = useState<string | undefined>();
  // A CHAVE DE REMONTAGEM do formulário. Ele lê o estado inicial das props
  // (nada de `useEffect` sincronizando), então abrir duas vezes seguidas o
  // "Nova tarefa" precisa de uma chave NOVA — senão a segunda abertura traz o
  // que ficou digitado na primeira.
  const [aberturas, setAberturas] = useState(0);

  const {
    tarefas,
    carregando,
    falhou,
    recarregar,
    criarTarefa,
    editarTarefa,
    apagarTarefa,
    alternarConcluida,
  } = useTasks(
    {
      ...(situacao === "aberto" ? { aberto: true } : { status: situacao }),
      assigned_to: responsavelDoFiltro(responsavel),
      pipeline_id: funil === "todos" ? undefined : funil,
      sector_id: setor === "todos" ? undefined : setor,
      // O selo vem do servidor: conversa → negócio → responsável. Só a tela de
      // Tarefas pede o campo derivado (as outras listas não têm setor a mostrar).
      com_setor: setoresLigados,
    },
    /*
     * No QUADRO esta busca fica parada. A visão em quadro faz a SUA própria
     * consulta, com teto menor (`LIMITE_DO_QUADRO`), e as colunas são as
     * situações — trazer também a lista de 500 linhas seria somar duas cargas
     * para desenhar uma tela só. Voltar para Lista ou Calendário reativa e
     * busca de novo; o cache continua lá, então a volta é instantânea.
     */
    { enabled: modo !== "quadro" },
  );

  function abrirNova(dia?: string) {
    setEmEdicao(null);
    setPrazoSugerido(dia);
    setAberturas((n) => n + 1);
    setFormAberto(true);
  }

  function abrirEdicao(tarefa: Tarefa) {
    setEmEdicao(tarefa);
    setPrazoSugerido(undefined);
    setAberturas((n) => n + 1);
    setFormAberto(true);
  }

  async function salvar(entrada: NovaTarefa) {
    if (emEdicao) await editarTarefa(emEdicao.id, entrada);
    else await criarTarefa(entrada);
  }

  /**
   * Trocar o filtro de responsável (#4737): a lista muda na hora e a escolha é
   * gravada em segundo plano, na preferência da pessoa — o MESMO mecanismo da
   * camada de datas da Agenda.
   *
   * Falha ao gravar NÃO desfaz o filtro: a lista já está recortada, e voltar
   * para o filtro anterior seria mentir sobre o que está na tela. O aviso
   * existe para ninguém achar que a escolha sobreviveu à recarga quando não.
   */
  function mudarResponsavel(novo: FiltroDeResponsavel) {
    setResponsavel(novo);
    iniciarGravacao(async () => {
      const aviso = () =>
        toast.error(t("A lista mudou, mas não consegui lembrar esta escolha para a próxima visita."));
      try {
        const resposta = await definirFiltroDasTarefas(novo);
        if (!resposta.ok) aviso();
      } catch {
        aviso();
      }
    });
  }

  const filtros = (
    <>
      {/* Filtros na ordem do protótipo: os chips Todos / Minhas / Sem
          responsável, o seletor de responsável, Situação, Setor, Funil. Os
          chips e o seletor mexem no MESMO filtro. */}
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          celular && "flex-col items-stretch gap-3 px-2 pb-2 [&_[role=combobox]]:w-full [&_[role=group]]:gap-2",
        )}
      >
        <div role="group" aria-label={t("Responsável")} className="flex flex-wrap items-center gap-2">
          <Chip ligado={responsavel === "todos"} onClick={() => mudarResponsavel("todos")}>
            {t("Todos")}
          </Chip>
          <Chip ligado={responsavel === "eu"} onClick={() => mudarResponsavel("eu")}>
            {t("Minhas")}
          </Chip>
          <Chip ligado={responsavel === "ninguem"} onClick={() => mudarResponsavel("ninguem")}>
            {t("Sem responsável")}
          </Chip>
        </div>
        <Select value={responsavel} onValueChange={(v) => mudarResponsavel(v as FiltroDeResponsavel)}>
          <SelectTrigger aria-label={t("Responsável")} className="h-11 w-[180px] text-sm lg:h-9" data-testid="tarefas-filtro-responsavel">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {/* Com o recorte do banco, os colegas não aparecem: a lista de
                um colega viria só com o que esta pessoa criou para ele. */}
            <SelectItem value="todos">{t("Responsável: todos")}</SelectItem>
            <SelectItem value="eu">{t("Minhas")}</SelectItem>
            {!escopoProprio &&
              (membros ?? [])
                .filter((m) => m.user_id !== usuario.id)
                .map((m) => (
                  <SelectItem key={m.user_id} value={m.user_id}>
                    {rotuloDoMembro(m, t)}
                  </SelectItem>
                ))}
            <SelectItem value="ninguem">{t("Sem responsável")}</SelectItem>
          </SelectContent>
        </Select>

        {modo !== "quadro" && (
          <Select
            value={situacao}
            onValueChange={(v) => setSituacao(v as FiltroDeSituacao)}
          >
            <SelectTrigger
              aria-label={t("Situação")}
              className="h-11 w-[168px] text-xs lg:h-9 lg:text-sm"
              data-testid="tarefas-filtro-situacao"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="aberto">{t("Em aberto")}</SelectItem>
              <SelectItem value="pending">{t("Pendente")}</SelectItem>
              <SelectItem value="in_progress">{t("Em andamento")}</SelectItem>
              <SelectItem value="done">{t("Concluída")}</SelectItem>
              <SelectItem value="cancelled">{t("Cancelada")}</SelectItem>
            </SelectContent>
          </Select>
        )}

        {setores.length > 0 && (
          <Select
            value={setor}
            onValueChange={setSetor}
          >
            <SelectTrigger
              aria-label={t("Setor")}
              className="h-11 w-[168px] text-xs lg:h-9 lg:text-sm"
              data-testid="tarefas-filtro-setor"
            >
              <SelectValue placeholder={t("Todos os setores")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">{t("Todos os setores")}</SelectItem>
              {setores.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {/* Com um funil só não há o que escolher: o seletor aparece quando há dois ou mais. */}
        {funis.length > 1 && (
          <Select value={funil} onValueChange={setFunil}>
            <SelectTrigger aria-label={t("Funil")} className="h-11 w-[168px] text-xs lg:h-9 lg:text-sm" data-testid="tarefas-filtro-funil">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">{t("Todos os funis")}</SelectItem>
              {funis.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </>
  );

  const abas = (
    [
      ["lista", t("Lista"), undefined],
      ["calendario", t("Calendário"), undefined],
      ["quadro", t("Quadro"), "tarefas-modo-quadro"],
      ["cards", t("Por card"), "tarefas-modo-cards"],
    ] as const
  ).map(([valor, rotulo, testid]) => (
    <Chip
      key={valor}
      ligado={modo === valor}
      data-testid={testid}
      onClick={() => setModo(valor)}
      className="min-h-9 justify-center"
    >
      {rotulo}
    </Chip>
  ));

  return (
    <div className="flex w-full flex-col gap-4 lg:gap-6">
      {celular && (
        <>
          {/* CELULAR (protótipo `mobile-novo`, `#/tarefas`): Planos de tarefa
              (camadas), Filtrar e Atualizar no cabeçalho da casca; Nova tarefa
              no botão flutuante; as quatro visões numa grade de 2×2. */}
          <AcoesDoTopo>
            <Link
              href="/app/tasks/planos"
              className={CLASSE_DO_BOTAO_DO_TOPO}
              aria-label={t("Planos de tarefa")}
              data-testid="tarefas-planos-no-celular"
            >
              <IconeDoMenu nome="layers" className="size-[22px]" />
            </Link>
            <button
              type="button"
              className={CLASSE_DO_BOTAO_DO_TOPO}
              aria-label={t("Filtrar tarefas")}
              data-testid="tarefas-filtrar-no-celular"
              onClick={() => setFolhaDeFiltros(true)}
            >
              <IconeDoMenu nome="filter" className="size-[22px]" />
              {(responsavel !== "todos" || situacao !== "aberto" || setor !== "todos" || funil !== "todos") && (
                <PontoDoBotao />
              )}
            </button>
            <button
              type="button"
              className={CLASSE_DO_BOTAO_DO_TOPO}
              aria-label={t("Atualizar")}
              onClick={() => recarregar()}
              disabled={carregando}
            >
              <IconeDoMenu nome="refresh" className={cn("size-[22px]", carregando && "animate-spin")} />
            </button>
          </AcoesDoTopo>
          <Folha
            aberta={folhaDeFiltros}
            aoMudar={setFolhaDeFiltros}
            titulo={t("Filtrar tarefas")}
            testid="folha-filtrar-tarefas"
          >
            {filtros}
          </Folha>
          {podeEditar && (
            <BotaoFlutuante rotulo={t("Nova tarefa")} data-testid="nova-tarefa-no-celular" onClick={() => abrirNova()} />
          )}
        </>
      )}
      {/* Cabeçalho do protótipo: título e frase à esquerda; Planos de tarefa,
          Atualizar (só o ícone) e Nova tarefa à direita. */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{t("Tarefas")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-base">
            {t(
              "O que ficou combinado, com prazo. Tarefa presa a um lead aparece na linha do tempo dele.",
            )}
          </p>
        </div>

        {!celular && (
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <Button variant="outline" asChild>
            <Link href="/app/tasks/planos">
              <Stack size={16} aria-hidden />
              {t("Planos de tarefa")}
            </Link>
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t("Atualizar")}
            title={t("Atualizar")}
            onClick={() => recarregar()}
            disabled={carregando}
          >
            <ArrowsClockwise size={16} className={cn(carregando && "animate-spin")} aria-hidden />
          </Button>

          {podeEditar && (
            <Button onClick={() => abrirNova()}>
              <Plus size={16} aria-hidden />
              {t("Nova tarefa")}
            </Button>
          )}
        </div>
        )}
      </div>

      {celular && (
        <div role="group" aria-label={t("Visualização")} className="grid grid-cols-2 gap-2">
          {abas}
        </div>
      )}

      {/* O calendário tem 7 colunas e o quadro tem colunas de 320px: a
          390px nenhum dos dois cabe, e no celular fica a lista. Os três
          modos entram e saem juntos porque a régua é a MESMA `md` — um
          botão visível sem a visão correspondente prenderia a tela. */}
      {!celular && (
      <div className="hidden items-end gap-1 border-b border-border lg:flex">
        <button
          type="button"
          onClick={() => setModo("lista")}
          aria-pressed={modo === "lista"}
          className={cn(
            "-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors",
            modo === "lista"
              ? "border-text text-text"
              : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {t("Lista")}
        </button>
        <button
          type="button"
          onClick={() => setModo("calendario")}
          aria-pressed={modo === "calendario"}
          className={cn(
            "-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors",
            modo === "calendario"
              ? "border-text text-text"
              : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {t("Calendário")}
        </button>
        <button
          type="button"
          onClick={() => setModo("quadro")}
          aria-pressed={modo === "quadro"}
          data-testid="tarefas-modo-quadro"
          className={cn(
            "-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors",
            modo === "quadro"
              ? "border-text text-text"
              : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {t("Quadro")}
        </button>
        <button
          type="button"
          onClick={() => setModo("cards")}
          aria-pressed={modo === "cards"}
          data-testid="tarefas-modo-cards"
          className={cn(
            "-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors",
            modo === "cards"
              ? "border-text text-text"
              : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {t("Por card")}
        </button>
      </div>
      )}

      {!celular && filtros}

      {escopoProprio && (
        <p className="-mt-2 text-xs text-muted-foreground" data-testid="tarefas-escopo-proprio">
          {escopoProprio === "own"
            ? t("Sua empresa mostra aqui as suas tarefas e as que você criou.")
            : t("Sua empresa mostra aqui as suas tarefas, as que você criou e as que ainda não têm responsável.")}
        </p>
      )}

      {falhou ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <p className="text-sm font-medium text-destructive">
            {t("Não foi possível carregar as tarefas.")}
          </p>
          <Button variant="outline" size="sm" className="mt-3 text-xs" onClick={() => recarregar()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : carregando ? (
        <div className="space-y-3" aria-busy>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg border bg-card" />
          ))}
        </div>
      ) : (
        <>
          {/* A MESMA régua `md` que esconde o seletor esconde o calendário:
              escolhido no tablet deitado e girado para o celular, ele não pode
              ficar preso na tela sem o botão de voltar para a lista. */}
          {/* O QUADRO: no celular continua a lista — as colunas têm 320px e a
              régua é a mesma `md` do seletor. */}
          {modo === "quadro" && (
            <div data-testid="tarefas-quadro-wrap" className={cn(!celular && "hidden lg:block")}>
              <QuadroDeTarefas
                podeEditar={podeEditar}
                // A situação NÃO vai: no quadro as colunas são as situações.
                filtros={{
                  assigned_to: responsavelDoFiltro(responsavel),
                  pipeline_id: funil === "todos" ? undefined : funil,
                  sector_id: setor === "todos" ? undefined : setor,
                  com_setor: setoresLigados,
                }}
                aoEditar={abrirEdicao}
                setores={setoresPorId}
              />
            </div>
          )}
          {modo === "calendario" && (
            <div data-testid="tarefas-calendario" className={cn(!celular && "hidden lg:block")}>
              <CalendarioDeTarefas
                tarefas={tarefas}
                podeEditar={podeEditar}
                aoAbrirTarefa={abrirEdicao}
                aoClicarNoDia={abrirNova}
              />
            </div>
          )}
          {/* A VISÃO POR CARD (#4717, item 3): cada negócio que recebeu uma
              cadência vira um grupo com progresso e ✔ por item. Ela faz a
              própria leitura (`/api/v1/tasks/checklists`), porque a lista de
              tarefas não sabe a ordem do plano. */}
          {modo === "cards" && (
            <div data-testid="tarefas-checklists" className={cn(!celular && "hidden lg:block")}>
              <ChecklistsPorCard podeEditar={podeEditar} aoMudarItem={() => void recarregar()} />
            </div>
          )}
          <div data-testid="tarefas-lista" className={cn(modo !== "lista" && (celular ? "hidden" : "lg:hidden"))}>
            <ListaDeTarefas
              tarefas={tarefas}
              podeEditar={podeEditar}
              aoAlternarConcluida={alternarConcluida}
              aoEditar={abrirEdicao}
              aoApagar={(tarefa) => apagarTarefa(tarefa.id)}
              setores={setoresPorId}
              emCartoes
            />
          </div>
        </>
      )}

      <FormularioDeTarefa
        key={aberturas}
        aberto={formAberto}
        aoMudarAbertura={setFormAberto}
        tarefa={emEdicao}
        prazoSugerido={prazoSugerido}
        // Filtrando por alguém, a tarefa nova nasce DESSA pessoa: a lista que
        // está na tela filtra por ela, e uma tarefa sem responsável sumiria logo
        // depois de salva. Com "Todos" ou "Sem responsável", nasce sem dono.
        responsavelPadrao={
          responsavel === "eu"
            ? usuario.id
            : responsavel === "todos" || responsavel === "ninguem"
              ? undefined
              : responsavel
        }
        aoSalvar={salvar}
      />
    </div>
  );
}