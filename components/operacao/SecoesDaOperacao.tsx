"use client";
/**
 * As seções da Operação do dia — o MESMO desenho na tela ao vivo (`/app/operacao`)
 * e no relatório congelado (`/app/operacao/relatorios/[dia]`).
 *
 * Só apresenta: recebe o `OperacaoDoDia` e o instante contra o qual a espera é
 * medida (agora, na tela ao vivo; a hora da geração, no relatório). Campo vazio
 * diz "não registrado" — nunca some, nunca vira zero.
 */
import Link from "next/link";

import { LinkPorPapel } from "@/components/auth/LinkPorPapel";
import { useT } from "@/hooks/i18n/useT";
import { kindLabel } from "@/lib/ai/agent-inbox-copy";
import { rotuloDoEstadoDoCanal } from "@/lib/channels/estado";
import { ROTULO_DO_COMANDO } from "@/lib/inbox/comando-da-conversa";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";
import { diaMesAno, tagDeIdioma } from "@/lib/i18n/datas";
import { corteDoDia, duracaoCurta, horaCurtaNoFuso, minutosDeEspera } from "@/lib/operacao/regras";
import { nomeDaRede, valorFormatado } from "@/lib/operacao/texto-do-relatorio";
import type {
  ContagemPorCanal,
  ContatoDaLinha,
  LinhaDeConversa,
  LinhaDeNegocio,
  OperacaoDoDia,
} from "@/lib/operacao/tipos";

import { BarraDeProporcao, CartaoDoPainel, COR_ANTERIOR, FaixaDeNumeros, Legenda } from "@/components/painel";
/**
 * No celular (abaixo de `lg`) cada linha vira um CARTÃO com todos os campos,
 * um por linha, no formato do protótipo (`.rt` de `dash.css`): o rótulo da
 * coluna à esquerda (`data-l`) e o valor à direita. A primeira célula é o
 * título do cartão. Nada rola para o lado e nenhum campo some.
 */
export const TABELA_EM_CARTOES_NO_CELULAR = [
  "max-lg:block max-lg:min-w-0",
  "max-lg:[&_thead]:hidden",
  "max-lg:[&_tbody]:block",
  "max-lg:[&_tr]:block max-lg:[&_tr]:px-3.5 max-lg:[&_tr]:py-2.5",
  "max-lg:[&_td]:flex max-lg:[&_td]:min-w-0 max-lg:[&_td]:max-w-none max-lg:[&_td]:items-start max-lg:[&_td]:justify-between max-lg:[&_td]:gap-3 max-lg:[&_td]:px-0 max-lg:[&_td]:py-1 max-lg:[&_td]:text-right max-lg:[&_td]:whitespace-normal max-lg:[&_td]:[overflow-wrap:anywhere]",
  "max-lg:[&_td]:before:shrink-0 max-lg:[&_td]:before:max-w-[45%] max-lg:[&_td]:before:text-left max-lg:[&_td]:before:text-xs max-lg:[&_td]:before:font-semibold max-lg:[&_td]:before:text-text-muted max-lg:[&_td]:before:content-[attr(data-l)]",
  "max-lg:[&_td>*]:min-w-0",
  "max-lg:[&_td:first-child]:block max-lg:[&_td:first-child]:pb-1.5 max-lg:[&_td:first-child]:text-left max-lg:[&_td:first-child]:before:hidden",
  "max-lg:[&_td[data-l='']]:before:hidden",
].join(" ");

const linkDaConversa = (id: string) => `/app/inbox?id=${encodeURIComponent(id)}`;

/**
 * Campo pessoal na tela: `undefined` é "a leitura ao vivo falhou" (`hidratar`),
 * `null` é "o banco respondeu e não há". Os dois NUNCA se confundem: uma falha
 * do banco não pode aparecer como contato apagado.
 */
function usePessoal() {
  const t = useT();
  return (v: string | null | undefined, vazio?: string) =>
    v === undefined ? t("não foi possível ler agora") : (v ?? vazio ?? t("não registrado"));
}

function Contato({ c }: { c: ContatoDaLinha }) {
  const t = useT();
  const pessoal = usePessoal();
  return (
    <div className="min-w-0">
      <div className="font-semibold">{pessoal(c.nome, t("Sem nome"))}</div>
      <div className="text-[13px] text-text-muted lg:truncate">
        {c.nome === undefined
          ? t("não foi possível ler agora")
          : [c.telefone, c.identidade].filter(Boolean).join(" · ") || t("não registrado")}
      </div>
    </div>
  );
}

function Contador({ titulo, explicacao, c }: { titulo: string; explicacao: string; c: ContagemPorCanal }) {
  const t = useT();
  const outros = t("outros");
  const partes = [
    { rotulo: "WhatsApp", valor: c.whatsapp, cor: "var(--color-canal-whatsapp)" },
    { rotulo: "Instagram", valor: c.instagram, cor: "var(--color-canal-instagram)" },
    { rotulo: outros, valor: c.outros, cor: COR_ANTERIOR },
  ];
  return (
    // Painel `operacao.html`: título, a explicação logo embaixo, o número, a barra
    // por canal (cores de canal do app) e a legenda com a contagem de cada canal.
    <div
      className="grid min-w-0 content-start gap-2 rounded-md border border-border bg-surface p-3 lg:px-4 lg:pt-3.5 lg:pb-3"
      data-testid="operacao-contador"
    >
      <div className="text-xs font-semibold text-text-muted lg:text-[13px]">{titulo}</div>
      <p className="-mt-1 text-xs leading-[1.35] text-text-subtle">{explicacao}</p>
      <div data-valor className="font-display text-2xl leading-[1.05] font-[650] tracking-[-0.02em] tabular-nums lg:text-[1.875rem]">
        {c.total}
      </div>
      <BarraDeProporcao partes={partes} semLegenda />
      <Legenda itens={partes.map((p) => ({ rotulo: p.rotulo, cor: p.cor, valor: p.valor }))} />
    </div>
  );
}

/** Seções cuja contagem é espera ou falha: o número fica vermelho quando passa de zero. */
const SECOES_DE_ALERTA = new Set(["aguardando", "reclamacoes", "falhas"]);
const ancoraDaSecao = (id: string) => `operacao-${id}`;

function Secao({ titulo, quantidade, children, id }: { titulo: string; quantidade: number; children: React.ReactNode; id: string }) {
  const alerta = SECOES_DE_ALERTA.has(id) && quantidade > 0;
  return (
    <section
      id={ancoraDaSecao(id)}
      className="min-w-0 scroll-mt-4 rounded-md border border-border bg-surface"
      data-testid={`operacao-secao-${id}`}
    >
      <header className="px-3.5 pt-3.5 pb-2 lg:px-[18px] lg:pt-4">
        <h2 className="font-display text-base leading-tight font-[650]">
          {titulo}{" "}
          <span
            className={`ml-1 inline-flex h-[22px] items-center rounded-full px-2 align-middle font-sans text-xs font-bold tabular-nums ${
              alerta ? "bg-error-bg text-error" : "bg-surface-elevated text-text-muted"
            }`}
            data-alerta={alerta ? "" : undefined}
          >
            {quantidade}
          </span>
        </h2>
      </header>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

/**
 * "O dia em números": as MESMAS contagens que cada seção já mostra no título,
 * juntas no topo. Tocar num número leva à seção dele.
 */
function ODiaEmNumeros({ itens }: { itens: { id: string; titulo: string; quantidade: number }[] }) {
  const t = useT();
  return (
    <CartaoDoPainel
      titulo={t("O dia em números")}
      subtitulo={t("A contagem de cada seção abaixo — toque para ir até ela.")}
      data-testid="operacao-resumo"
    >
      <FaixaDeNumeros colunas={4}>
        {itens.map((i) => {
          const alerta = SECOES_DE_ALERTA.has(i.id) && i.quantidade > 0;
          return (
            <a
              key={i.id}
              href={`#${ancoraDaSecao(i.id)}`}
              className="grid min-h-11 min-w-0 content-start gap-1 rounded-md border border-border bg-surface px-3 py-2.5 text-text no-underline transition-colors hover:border-border-control"
              data-testid={`operacao-resumo-${i.id}`}
            >
              <span className="text-xs leading-[1.3] font-semibold text-text-muted">{i.titulo}</span>
              <span
                data-valor
                data-alerta={alerta ? "" : undefined}
                className={`font-display text-2xl leading-[1.05] font-[650] tracking-[-0.02em] tabular-nums ${alerta ? "text-error" : ""}`}
              >
                {i.quantidade}
              </span>
            </a>
          );
        })}
      </FaixaDeNumeros>
    </CartaoDoPainel>
  );
}

function TabelaDeConversas({
  linhas,
  referencia,
  fuso,
  comProdutos = false,
}: {
  linhas: LinhaDeConversa[];
  referencia: Date;
  fuso: string;
  comProdutos?: boolean;
}) {
  const t = useT();
  const pessoal = usePessoal();
  const tag = tagDeIdioma(useIdioma());
  const nr = t("não registrado");
  if (linhas.length === 0) return <p className="px-4 py-6 text-center text-sm text-text-muted">{t("Nada nesta seção.")}</p>;
  return (
    <table className={`w-full text-sm lg:min-w-[56rem] ${TABELA_EM_CARTOES_NO_CELULAR}`}>
      <thead className="text-left text-xs text-text-muted">
        <tr className="border-b border-border">
          <th className="px-4 py-3 font-semibold">{t("Contato")}</th>
          <th className="px-4 py-3 font-semibold">{t("Canal")}</th>
          <th className="px-4 py-3 font-semibold">{comProdutos ? t("Produtos") : t("Resumo")}</th>
          <th className="px-4 py-3 font-semibold">{t("Situação")}</th>
          <th className="px-4 py-3 font-semibold">{t("Próxima ação")}</th>
          <th className="px-4 py-3 font-semibold">{t("Responsável")}</th>
          <th className="px-4 py-3 font-semibold">{t("Última atividade")}</th>
          <th className="px-4 py-3 font-semibold">{t("Esperando")}</th>
          <th className="px-4 py-3 font-semibold" />
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {linhas.map((l) => {
          const espera = minutosDeEspera(l.esperando_desde, referencia);
          return (
            <tr key={l.conversation_id} className="align-top" data-testid="operacao-linha">
              <td className="px-4 py-3 lg:max-w-[14rem]" data-l={t("Contato")}>
                <Contato c={l.contato} />
              </td>
              <td className="px-4 py-3" data-l={t("Canal")}>
                <div>
                  <div>{nomeDaRede(l.canal)}</div>
                  <div className="text-xs text-text-muted">{l.numero ?? nr}</div>
                </div>
              </td>
              <td className="px-4 py-3 lg:max-w-[22rem]" data-l={comProdutos ? t("Produtos") : t("Resumo")}>
                <div>
                {comProdutos && (
                  <div className="mb-1">
                    <div>
                      <span className="text-xs text-text-muted">{t("Produtos")}: </span>
                      {l.produtos && l.produtos.encontrados.length > 0 ? l.produtos.encontrados.join(", ") : nr}
                    </div>
                    {l.produtos?.termos !== undefined && (
                      <div className="text-xs text-text-muted">
                        {t("buscou")}:{" "}
                        {l.produtos.termos.length > 0 ? l.produtos.termos.map((x) => `"${x}"`).join(", ") : nr}
                      </div>
                    )}
                  </div>
                )}
                <p className="line-clamp-3">
                  {l.resumo_origem === "passagem" && <span className="font-semibold">{t("Passagem")}: </span>}
                  {pessoal(l.resumo)}
                </p>
                </div>
              </td>
              <td className="px-4 py-3" data-l={t("Situação")}>
                <div>
                {l.comando && l.comando in ROTULO_DO_COMANDO
                  ? t(ROTULO_DO_COMANDO[l.comando as keyof typeof ROTULO_DO_COMANDO])
                  : (l.status ?? nr)}
                {l.motivo_codigo && <div className="text-text-muted">{l.motivo_codigo}</div>}
                </div>
              </td>
              <td className="px-4 py-3" data-l={t("Próxima ação")}>
                {l.proxima_acao ? (
                  <div>
                    <div>{pessoal(l.proxima_acao.titulo)}</div>
                    {l.proxima_acao.vence_em && (
                      <div className="text-text-muted">
                        {t("vence")} {diaMesAno(l.proxima_acao.vence_em, tag) ?? l.proxima_acao.vence_em.slice(0, 10)}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-text-muted">{nr}</span>
                )}
              </td>
              <td className="px-4 py-3" data-l={t("Responsável")}>
                {l.responsavel_tipo === "ia" ? t("IA") : pessoal(l.responsavel)}
              </td>
              <td className="px-4 py-3 tabular-nums" data-l={t("Última atividade")}>
                {l.ultima_atividade_em ? horaCurtaNoFuso(l.ultima_atividade_em, fuso) : nr}
              </td>
              <td data-l={t("Esperando")} className={`px-4 py-3 tabular-nums ${espera !== null && espera >= 30 ? "font-semibold text-error" : ""}`}>
                {espera !== null ? duracaoCurta(espera) : "—"}
              </td>
              <td className="px-4 py-3" data-l="">
                <Link href={linkDaConversa(l.conversation_id)} className="whitespace-nowrap text-text underline underline-offset-2">
                  {t("Abrir conversa")}
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TabelaDeNegocios({ linhas, perdidos = false }: { linhas: LinhaDeNegocio[]; perdidos?: boolean }) {
  const t = useT();
  const idioma = useIdioma();
  const pessoal = usePessoal();
  const nr = t("não registrado");
  if (linhas.length === 0) return <p className="px-4 py-6 text-center text-sm text-text-muted">{t("Nada nesta seção.")}</p>;
  return (
    <table className={`w-full text-sm lg:min-w-[48rem] ${TABELA_EM_CARTOES_NO_CELULAR}`}>
      <thead className="text-left text-xs text-text-muted">
        <tr className="border-b border-border">
          <th className="px-4 py-3 font-semibold">{t("Negócio")}</th>
          <th className="px-4 py-3 font-semibold">{t("Contato")}</th>
          <th className="px-4 py-3 font-semibold">{t("Etapa")}</th>
          <th className="px-4 py-3 font-semibold">{t("Valor")}</th>
          {perdidos && <th className="px-4 py-3 font-semibold">{t("Motivo da perda")}</th>}
          <th className="px-4 py-3 font-semibold">{t("Responsável")}</th>
          <th className="px-4 py-3 font-semibold" />
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {linhas.map((n) => (
          <tr key={n.lead_id} className="align-top">
            <td className="px-4 py-3 lg:max-w-[16rem]" data-l={t("Negócio")}>
              <Link href={`/app/leads/${n.lead_id}`} className="font-semibold text-ouro-texto hover:underline">
                {pessoal(n.titulo)}
              </Link>
            </td>
            <td className="px-4 py-3 lg:max-w-[14rem]" data-l={t("Contato")}>
              <Contato c={n.contato} />
            </td>
            <td className="px-4 py-3" data-l={t("Etapa")}>{n.etapa ?? nr}</td>
            <td className="px-4 py-3 tabular-nums" data-l={t("Valor")}>{valorFormatado(n.valor_cents, n.moeda, idioma) ?? nr}</td>
            {perdidos && <td className="px-4 py-3" data-l={t("Motivo da perda")}>{pessoal(n.motivo_da_perda)}</td>}
            <td className="px-4 py-3" data-l={t("Responsável")}>{pessoal(n.responsavel)}</td>
            <td className="px-4 py-3" data-l="">
              {n.conversation_id ? (
                <Link href={linkDaConversa(n.conversation_id)} className="whitespace-nowrap text-text underline underline-offset-2">
                  {t("Abrir conversa")}
                </Link>
              ) : (
                <span className="text-text-muted">{t("Sem conversa")}</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * `modo` diz de onde vem a leitura: a tela ao vivo ("agora") ou um relatório
 * guardado ("no momento da geração"). O CORTE do dia é declarado na tela
 * (`corteDoDia`): "de 00:00 até HH:MM" numa leitura dentro do dia, "dia
 * inteiro" numa leitura feita depois dele — e, aí, as seções de ESTADO DO
 * MOMENTO não aparecem, porque o estado de agora não é o daquele dia.
 */
export function SecoesDaOperacao({
  operacao,
  referencia,
  modo = "ao_vivo",
}: {
  operacao: OperacaoDoDia;
  referencia: string;
  modo?: "ao_vivo" | "relatorio";
}) {
  const t = useT();
  const agora = new Date(referencia);
  const fuso = operacao.fuso;
  const f = operacao.falhas;
  const nr = t("não registrado");
  const tag = (s: string) => `#${s}`;
  const corte = corteDoDia(operacao);
  const idioma = useIdioma();
  const diaNoIdioma = diaMesAno(operacao.dia, tagDeIdioma(idioma)) ?? operacao.dia;
  const doMomento = modo === "ao_vivo" ? t("agora") : t("no momento da geração");
  const titulos = {
    aguardando: `${t("Aguardando uma pessoa")} (${doMomento})`,
    projetos: `${t("Projetos grandes")} (${tag(operacao.tags.projeto)})`,
    reclamacoes: `${t("Reclamações e urgentes")} (${tag(operacao.tags.reclamacao)} · ${tag(operacao.tags.urgente)})`,
    produtos: `${t("Pedidos de produto")} (${tag(operacao.tags.produto)})`,
    ganhos: t("Negócios ganhos"),
    perdidos: t("Negócios perdidos"),
    emProposta: `${t("Negócios em proposta")} (${doMomento})`,
    falhas: t("Falhas de operação"),
  };
  const totalDeFalhas = f.mensagens.length + f.execucoes_da_ia.length + f.canais.length + f.avisos.length;
  const notaDoMomento = (
    <p className="px-4 py-6 text-center text-sm text-text-muted" data-testid="operacao-so-hoje">
      {t("Estado do momento — só no dia de hoje.")}
    </p>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-muted" data-testid="operacao-corte">
        {corte.diaInteiro
          ? `${diaNoIdioma} · ${t("dia inteiro")}`
          : `${diaNoIdioma} · ${t("de 00:00 até")} ${horaCurtaNoFuso(corte.ate, fuso)}`}{" "}
        ({fuso})
      </p>
      {operacao.leitura_falhou && operacao.leitura_falhou.length > 0 && (
        <p className="text-sm text-error" role="alert" data-testid="operacao-leitura-falhou">
          {t("Não foi possível ler agora os nomes e resumos deste relatório. Os números e os links continuam valendo.")}
        </p>
      )}
      <FaixaDeNumeros colunas={2}>
        <Contador
          titulo={t("Conversas novas no dia")}
          explicacao={t("A primeira mensagem do cliente nesta conversa chegou neste dia.")}
          c={operacao.contadores.novas}
        />
        <Contador
          titulo={t("Conversas com mensagem do cliente no dia")}
          explicacao={t("Novas ou antigas: o cliente escreveu pelo menos uma vez neste dia.")}
          c={operacao.contadores.com_entrada}
        />
      </FaixaDeNumeros>

      <ODiaEmNumeros
        itens={[
          { id: "aguardando", titulo: titulos.aguardando, quantidade: operacao.aguardando.length },
          { id: "projetos", titulo: titulos.projetos, quantidade: operacao.projetos.length },
          { id: "reclamacoes", titulo: titulos.reclamacoes, quantidade: operacao.reclamacoes.length },
          { id: "produtos", titulo: titulos.produtos, quantidade: operacao.produtos.length },
          { id: "ganhos", titulo: titulos.ganhos, quantidade: operacao.funil.ganhos.length },
          { id: "perdidos", titulo: titulos.perdidos, quantidade: operacao.funil.perdidos.length },
          { id: "em-proposta", titulo: titulos.emProposta, quantidade: operacao.funil.em_proposta.length },
          { id: "falhas", titulo: titulos.falhas, quantidade: totalDeFalhas },
        ]}
      />

      {operacao.truncado.length > 0 && (
        <p className="text-xs text-text-muted">
          {t("Algumas listas chegaram ao limite de linhas e não estão inteiras")}: {operacao.truncado.join(", ")}
        </p>
      )}

      <Secao id="aguardando" titulo={titulos.aguardando} quantidade={operacao.aguardando.length}>
        {corte.estadoDoMomento ? (
          <TabelaDeConversas linhas={operacao.aguardando} referencia={agora} fuso={fuso} />
        ) : (
          notaDoMomento
        )}
      </Secao>
      <Secao id="projetos" titulo={titulos.projetos} quantidade={operacao.projetos.length}>
        <TabelaDeConversas linhas={operacao.projetos} referencia={agora} fuso={fuso} />
      </Secao>
      <Secao id="reclamacoes" titulo={titulos.reclamacoes} quantidade={operacao.reclamacoes.length}>
        <TabelaDeConversas linhas={operacao.reclamacoes} referencia={agora} fuso={fuso} />
      </Secao>
      <Secao id="produtos" titulo={titulos.produtos} quantidade={operacao.produtos.length}>
        <TabelaDeConversas linhas={operacao.produtos} referencia={agora} fuso={fuso} comProdutos />
      </Secao>

      <Secao id="ganhos" titulo={titulos.ganhos} quantidade={operacao.funil.ganhos.length}>
        <TabelaDeNegocios linhas={operacao.funil.ganhos} />
      </Secao>
      <Secao id="perdidos" titulo={titulos.perdidos} quantidade={operacao.funil.perdidos.length}>
        <TabelaDeNegocios linhas={operacao.funil.perdidos} perdidos />
      </Secao>
      <Secao id="em-proposta" titulo={titulos.emProposta} quantidade={operacao.funil.em_proposta.length}>
        {corte.estadoDoMomento ? <TabelaDeNegocios linhas={operacao.funil.em_proposta} /> : notaDoMomento}
        {/* Painel: a nota das etapas fica dentro da seção de propostas. */}
        <p className="px-3.5 pt-1 pb-3.5 text-xs text-text-muted lg:px-[18px]" data-testid="operacao-mudaram-de-etapa">
          {t("Negócios que mudaram de etapa no dia")}:{" "}
          {operacao.funil.mudaram_de_etapa === null ? nr : operacao.funil.mudaram_de_etapa}
        </p>
      </Secao>

      <Secao id="falhas" titulo={titulos.falhas} quantidade={totalDeFalhas}>
        <div className="grid grid-cols-1 gap-3 px-3.5 pt-1 pb-3.5 text-sm sm:grid-cols-2 lg:px-[18px] lg:pb-4 [&>div]:grid [&>div]:min-w-0 [&>div]:content-start [&>div]:gap-2 [&>div]:rounded-sm [&>div]:bg-surface-elevated [&>div]:px-3 [&>div]:py-2.5">
          <div>
            <h3 className="text-xs font-semibold text-text-muted">
              {corte.estadoDoMomento ? t("Mensagens com falha ou presas") : t("Mensagens com falha")} ({f.mensagens.length})
            </h3>
            <ul className="space-y-1">
              {f.mensagens.length === 0 && <li className="text-xs text-text-muted">{t("Nenhuma.")}</li>}
              {f.mensagens.map((m) => (
                <li key={m.message_id} className="text-xs">
                  <Link href={linkDaConversa(m.conversation_id)} className="font-semibold text-ouro-texto hover:underline">
                    {m.contato.nome === undefined ? t("não foi possível ler agora") : (m.contato.nome ?? m.contato.telefone ?? m.contato.identidade ?? t("Sem nome"))}
                  </Link>{" "}
                  · {m.status === "sending" ? t("presa em envio") : t("falhou")} · {m.codigo ?? m.erro ?? nr} ·{" "}
                  {horaCurtaNoFuso(m.quando, fuso)}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-muted">
              {t("Erros da IA")} ({f.execucoes_da_ia.length})
            </h3>
            <ul className="space-y-1">
              {f.execucoes_da_ia.length === 0 && <li className="text-xs text-text-muted">{t("Nenhuma.")}</li>}
              {f.execucoes_da_ia.map((r) => (
                <li key={r.run_id} className="text-xs">
                  {r.conversation_id ? (
                    <Link href={linkDaConversa(r.conversation_id)} className="font-semibold text-ouro-texto hover:underline">
                      {r.contato.nome === undefined ? t("não foi possível ler agora") : (r.contato.nome ?? r.contato.telefone ?? t("Sem nome"))}
                    </Link>
                  ) : (
                    (r.contato.nome === undefined ? t("não foi possível ler agora") : (r.contato.nome ?? t("Sem nome")))
                  )}{" "}
                  · {r.codigo ?? r.erro ?? nr} · {horaCurtaNoFuso(r.quando, fuso)}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-muted">
              {t("Canais fora do ar")} ({doMomento}) ({f.canais.length})
            </h3>
            {!corte.estadoDoMomento && notaDoMomento}
            <ul className="space-y-1">
              {corte.estadoDoMomento && f.canais.length === 0 && <li className="text-xs text-text-muted">{t("Nenhum.")}</li>}
              {f.canais.map((c) => (
                <li key={c.channel_session_id} className="text-xs">
                  <LinkPorPapel href="/app/connections" className="font-semibold text-ouro-texto hover:underline" semAcesso={c.numero ?? nr}>
                    {c.numero ?? nr}
                  </LinkPorPapel>{" "}
                  · {c.provedor} · {rotuloDoEstadoDoCanal(c.status, t)}
                  {c.motivo ? ` · ${c.motivo}` : ""}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-text-muted">
              {t("Avisos abertos na Central")} ({doMomento}) ({f.avisos.length})
            </h3>
            {!corte.estadoDoMomento && notaDoMomento}
            <ul className="space-y-1">
              {corte.estadoDoMomento && f.avisos.length === 0 && <li className="text-xs text-text-muted">{t("Nenhum.")}</li>}
              {f.avisos.map((a) => (
                <li key={a.id} className="text-xs">
                  {kindLabel(a.kind, t)} · {horaCurtaNoFuso(a.quando, fuso)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Secao>
    </div>
  );
}
