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
import {
  CABECALHO_EM_CARTOES,
  CAIXA_DA_TABELA,
  CartaoDoPainel,
  CELULA_DE_NUMERO,
  CELULA_DO_NOME,
  CORPO_EM_CARTOES,
  EsqueletoDoPainel,
  LINHA_EM_CARTAO,
  TABELA_EM_CARTOES,
  useFormatosDoPainel,
} from "@/components/painel";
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
  const formatos = useFormatosDoPainel();
  const { data, isLoading, isError, isFetching, refetch } = useChannelMetrics(owner, janela);

  if (janela === undefined || isLoading) {
    return (
      <CartaoDoPainel className="h-full" titulo={t("Por canal")} aria-busy="true">
        <EsqueletoDoPainel forma="ranking" quantidade={3} />
      </CartaoDoPainel>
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
  const f = formatos;
  const total = totalDeConversas(canais);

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
          <div className={CAIXA_DA_TABELA}>
          <Table className={TABELA_EM_CARTOES}>
            <TableHeader className={CABECALHO_EM_CARTOES}>
              <TableRow>
                <TableHead>{t("Canal")}</TableHead>
                <TableHead className="text-right">{t("Conversas")}</TableHead>
                <TableHead className="text-right">{t("1ª resposta (média)")}</TableHead>
                <TableHead className="text-right">{t("Ainda sem resposta")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className={CORPO_EM_CARTOES}>
              {canais.map((c) => (
                <TableRow
                  key={c.channel_session_id}
                  className={LINHA_EM_CARTAO}
                >
                  <TableCell className={CELULA_DO_NOME}>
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
                    {f.inteiro(c.conversations_handled)}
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
          </div>
        )}
    </CartaoDoPainel>
  );
}
