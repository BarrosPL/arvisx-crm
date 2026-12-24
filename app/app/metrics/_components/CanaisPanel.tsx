"use client";

/**
 * Quadro "POR CANAL" (issue #2390) — linha = canal/conexão, colunas = volume de
 * conversas, 1ª resposta (média) e vazamento ("Sem resposta").
 *
 * É o corte que faltava em `/app/metrics`: as telas existentes cortam por
 * atendente e por atividade, e a operação se organiza por NÚMERO (rodízio
 * #1330, paixa por conexão #2318). A conta mora na RPC `fn_channel_metrics`
 * (migration 0590) com a régua da irmã; esta tela só apresenta — somar de novo
 * aqui faria a tela e o teste dizerem coisas diferentes.
 *
 * Mesma forma da tabela "Performance por atendente" ao lado: mesmo `Card`,
 * mesma `Table`, o mesmo filtro de atendente da página e a mesma frase de
 * período vazio. Canal arquivado APARECE, marcado — a conversa existiu.
 */
import { CartaoDoPainel, corDaSerie, useFormatosDoPainel } from "@/components/painel";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { JanelaDeMetricas } from "@/lib/metrics/periodo-do-desempenho";
import { ErroDoPainel } from "./ErroDoPainel";
import { useT } from "@/hooks/i18n/useT";
import { useChannelMetrics } from "@/hooks/metrics/useChannelMetrics";
import { formatarDuracao, rotuloCanal, totalDeConversas } from "@/lib/metrics/canais";
import { marcaDoCanal } from "@/lib/channels/marca-do-canal";

/** A mesma célula do ranking de `MetricsClient`: "Rótulo valor" no cartão do celular. */
const CELULA_DE_NUMERO = "text-right tabular-nums max-md:p-0 max-md:text-left max-md:before:mr-1 max-md:before:text-muted-foreground max-md:before:content-[attr(data-rotulo)]";

/**
 * O número de conversas com a barrinha proporcional ao maior canal (o
 * `cellbar` do protótipo dos painéis). A barra é decorativa: o número está em
 * texto ao lado.
 */
function ConversasComBarra({ valor, maximo }: { valor: number; maximo: number }) {
  const f = useFormatosDoPainel();
  const largura = maximo > 0 ? Math.min(100, (100 * Math.max(0, valor)) / maximo) : 0;
  return (
    <span className="inline-flex w-full items-center justify-end gap-2 align-middle max-md:w-auto">
      <span aria-hidden className="relative h-1.5 w-12 shrink-0">
        <span
          className="absolute inset-y-0 left-0 rounded-r-[3px]"
          style={{ width: `${largura.toFixed(1)}%`, background: corDaSerie(0) }}
        />
      </span>
      <span className="min-w-8 text-right">{f.inteiro(valor)}</span>
    </span>
  );
}

/**
 * O ícone OFICIAL da rede antes do nome do canal (o `chan` do protótipo dos
 * painéis), com a marca de `lib/channels/marca-do-canal.ts`, a mesma da lista
 * de conversas. A RPC devolve o tipo da conversa (`whatsapp` | `instagram` |
 * `facebook`); `facebook` é a rede Messenger. Canal sem marca conhecida fica
 * só com o nome — nunca um ícone genérico no lugar do oficial.
 */
function IconeDoCanal({ canal }: { canal: string | null }) {
  const t = useT();
  const marca = marcaDoCanal(canal === "facebook" ? "messenger" : canal);
  if (!marca.Icone) return null;
  const Icone = marca.Icone;
  return (
    <span
      role="img"
      aria-label={t(marca.rotulo)}
      title={t(marca.rotulo)}
      data-marca={marca.id}
      className="inline-flex shrink-0"
      style={{ color: marca.cor }}
    >
      <Icone size={16} weight="fill" aria-hidden />
    </span>
  );
}

interface Props {
  /** O filtro de atendente da página (`null` = todos); a RLS escopa quem olha. */
  owner: string | null;
  janela: JanelaDeMetricas;
}

export function CanaisPanel({ owner, janela }: Props) {
  const t = useT();
  const { data, isLoading, isError, isFetching, refetch } = useChannelMetrics(owner, janela);

  if (janela === undefined || isLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label={t("Por canal")}>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <CartaoDoPainel className="h-full" titulo={t("Por canal")}>
        <ErroDoPainel mensagem={t("Erro ao carregar os canais.")} tentando={isFetching} onRetry={() => void refetch()} />
      </CartaoDoPainel>
    );
  }

  const canais = data.data.channels;
  const total = totalDeConversas(canais);
  const maiorCanal = Math.max(0, ...canais.map((c) => c.conversations_handled));

  return (
    <CartaoDoPainel
      className="h-full"
      titulo={
        <>
          {t("Por canal")} · {total} {total === 1 ? t("conversa") : t("conversas")}
          {owner ? ` ${t("do atendente")}` : ""}
        </>
      }
    >
        {canais.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Sem atividade no período.")}</p>
        ) : (
          // Quatro colunas num cartão de 5/12: cabeçalho quebra em linhas e o
          // recuo encolhe, para "Ainda sem resposta" caber sem rolar.
          <Table className="max-md:block md:[&_td]:px-2.5 md:[&_th]:px-2.5 md:[&_th]:whitespace-normal">
            <TableHeader className="max-md:hidden">
              <TableRow>
                <TableHead>{t("Canal")}</TableHead>
                <TableHead className="text-right">{t("Conversas")}</TableHead>
                <TableHead className="text-right">{t("1ª resposta (média)")}</TableHead>
                <TableHead className="text-right">{t("Ainda sem resposta")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="max-md:block">
              {canais.map((c) => (
                <TableRow
                  key={c.channel_session_id}
                  className="max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:py-2"
                >
                  <TableCell className="font-medium max-md:col-span-2 max-md:p-0">
                    <span className="inline-flex items-center gap-1.5">
                      <IconeDoCanal canal={c.channel} />
                      <span>
                        {rotuloCanal(c, t)}
                        {c.is_archived ? (
                          <span className="text-muted-foreground"> ({t("arquivado")})</span>
                        ) : null}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell data-rotulo={t("Conversas")} className={CELULA_DE_NUMERO}>
                    <ConversasComBarra valor={c.conversations_handled} maximo={maiorCanal} />
                  </TableCell>
                  <TableCell data-rotulo={t("1ª resposta (média)")} className={CELULA_DE_NUMERO}>
                    {formatarDuracao(c.avg_first_response_seconds)}
                  </TableCell>
                  <TableCell data-rotulo={t("Ainda sem resposta")} className={CELULA_DE_NUMERO}>
                    {c.sem_resposta}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
    </CartaoDoPainel>
  );
}
