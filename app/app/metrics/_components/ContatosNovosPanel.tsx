"use client";

/**
 * Cartão "CONTATOS NOVOS" (#5627) com a conversão por anúncio e campanha
 * (#6316): quantos contatos chegaram, quantos viraram proposta, quantos
 * fecharam, quanto foi vendido e a taxa de conversão — no mesmo período e pelo
 * primeiro toque gravado no contato.
 *
 * A tela só APRESENTA: a conta mora em `lib/metrics/conversao-por-anuncio.ts`,
 * testada lá. O payload antigo (sem `conversao`) ainda é aceito e mostra a
 * tabela simples da #5627 — é o mesmo cartão, com as colunas novas só quando o
 * servidor manda o bloco calculado.
 *
 * Quem chegou sem anúncio (ou sem campanha) tem linha EXPLÍCITA e entra no
 * rodapé "Total": a soma das linhas tem de fechar com o total, e anúncio sem
 * venda aparece com zeros em vez de sumir.
 */
import {
  BarrasDeRanking,
  CABECALHO_EM_CARTOES,
  CAIXA_DA_TABELA,
  CartaoDoPainel,
  CelulaDoPainel,
  CELULA_DE_NUMERO,
  CELULA_DO_NOME,
  COR_ANTERIOR,
  CORPO_EM_CARTOES,
  EsqueletoDoPainel,
  GradeDoPainel,
  LINHA_EM_CARTAO,
  TABELA_EM_CARTOES,
  VerEmTabela,
} from "@/components/painel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { useContatosNovos } from "@/hooks/metrics/useContatosNovos";
import type { LinhaDeAnuncio } from "@/lib/metrics/contatos-novos";
import type { TotaisDaConversao } from "@/lib/metrics/conversao-por-anuncio";
import type { JanelaDeMetricas } from "@/lib/metrics/periodo-do-desempenho";
import { formatValorDoNegocio } from "@/lib/money";
import { ErroDoPainel } from "./ErroDoPainel";

function rotuloDoAnuncio(
  linha: Pick<LinhaDeAnuncio, "ad_id" | "titulo">,
  t: (texto: string) => string,
): string {
  if (linha.titulo) return linha.titulo;
  if (linha.ad_id) return `${t("Anúncio")} ${linha.ad_id.slice(0, 8)}`;
  return t("Anúncio");
}

function CelulasDeConversao({
  linha,
  t,
  moeda,
  porcentagem,
}: {
  linha: TotaisDaConversao;
  t: (texto: string) => string;
  moeda: string;
  porcentagem: Intl.NumberFormat;
}) {
  return (
    <>
      <TableCell data-rotulo={t("Contatos")} className={CELULA_DE_NUMERO}>
        {linha.contatos}
      </TableCell>
      <TableCell data-rotulo={t("Propostas")} className={CELULA_DE_NUMERO}>
        {linha.propostas}
      </TableCell>
      <TableCell data-rotulo={t("Vendas")} className={CELULA_DE_NUMERO}>
        {linha.vendas}
      </TableCell>
      <TableCell data-rotulo={t("Valor vendido")} className={CELULA_DE_NUMERO}>
        {formatValorDoNegocio(linha.valor_fechado_centavos, moeda)}
      </TableCell>
      <TableCell data-rotulo={t("Taxa de conversão")} className={CELULA_DE_NUMERO}>
        {linha.taxa_conversao === null ? "—" : porcentagem.format(linha.taxa_conversao)}
      </TableCell>
    </>
  );
}

interface Props {
  janela: JanelaDeMetricas;
}

export function ContatosNovosPanel({ janela }: Props) {
  const t = useT();
  const tagDeIdioma = useTagDeIdioma();
  const { data, isLoading, isError, isFetching, refetch } = useContatosNovos(janela);

  if (janela === undefined || isLoading) {
    return (
      <CartaoDoPainel titulo={t("Contatos novos")} aria-busy="true">
        <EsqueletoDoPainel forma="ranking" quantidade={4} />
      </CartaoDoPainel>
    );
  }

  if (isError || !data) {
    return (
      <CartaoDoPainel className="h-full" titulo={t("Contatos novos")}>
        <ErroDoPainel
          mensagem={t("Erro ao carregar os contatos novos.")}
          tentando={isFetching}
          onRetry={() => void refetch()}
        />
      </CartaoDoPainel>
    );
  }

  const relatorio = data.data;
  const anuncios = relatorio.anuncios ?? [];
  const conversao = relatorio.conversao;
  const moeda = conversao?.moeda ?? "BRL";
  const porcentagem = new Intl.NumberFormat(tagDeIdioma, {
    style: "percent",
    maximumFractionDigits: 1,
  });

  // Desenho do protótipo dos painéis: barras por anúncio, com "Sem anúncio"
  // na cor recessiva, e a tabela Anúncio · Contatos (com o Total) no "Ver em
  // tabela" logo abaixo.
  const linhas = [
    ...anuncios.map((linha, indice) => ({
      chave: linha.ad_id ?? `${linha.titulo ?? "sem-id"}-${indice}`,
      rotulo: rotuloDoAnuncio(linha, t),
      valor: linha.total,
    })),
    { chave: "__sem_anuncio__", rotulo: t("Sem anúncio"), valor: relatorio.sem_anuncio, cor: COR_ANTERIOR },
  ];

  return (
    <CartaoDoPainel
      className="h-full"
      titulo={
        <>
          {t("Contatos novos")} · {relatorio.total}
        </>
      }
      subtitulo={conversao ? t("Conversão por anúncio e campanha") : undefined}
    >
      {relatorio.total === 0 ? (
        <p className="text-sm text-muted-foreground">{t("Nenhum contato novo no período.")}</p>
      ) : (
        <>
          {/* Protótipo `ads-desempenho`: as barras com o "Ver em tabela" à
              esquerda e, com o bloco de conversão (#6316), as tabelas por anúncio
              e por campanha à direita — 6 colunas cada, por isso o cartão ocupa
              a linha inteira. Sem o bloco (payload antigo), só as barras. */}
          <GradeDoPainel>
            <CelulaDoPainel colunas={conversao ? 4 : 12} className="flex flex-col gap-1">
              {/* A linha "Sem anúncio" impede o total de engolir quem chegou sem campanha. */}
              <BarrasDeRanking rotulo={t("Contatos novos")} linhas={linhas} />
              <VerEmTabela
                testId="tabela-contatos-novos"
                rotulo={t("Ver em tabela (Anúncio · Contatos)")}
                legenda={t("Contatos novos")}
                colunas={[t("Anúncio"), t("Contatos")]}
                linhas={[
                  ...linhas.map((linha) => [linha.rotulo, linha.valor]),
                  [t("Total"), relatorio.total],
                ]}
              />
            </CelulaDoPainel>
            {conversao ? (
              <CelulaDoPainel colunas={8}>
            <div className="flex flex-col gap-4">
              <p className="text-xs text-muted-foreground">
                {t(
                  "Propostas: contatos com negócio criado no período. Vendas: contatos com negócio ganho fechado no período. Conversão = vendas ÷ contatos.",
                )}{" "}
                {t(
                  "O anúncio é o primeiro toque do contato; a tela do Google Ads conta pela origem de cada negócio, então os números podem diferir.",
                )}
              </p>

              <section aria-label={t("Por anúncio")}>
                <h3 className="mb-2 text-sm font-semibold">{t("Por anúncio")}</h3>
                <div className={CAIXA_DA_TABELA}>
                <Table className={TABELA_EM_CARTOES}>
                  <TableHeader className={CABECALHO_EM_CARTOES}>
                    <TableRow>
                      <TableHead>{t("Anúncio")}</TableHead>
                      <TableHead className="text-right">{t("Contatos")}</TableHead>
                      <TableHead className="text-right">{t("Propostas")}</TableHead>
                      <TableHead className="text-right">{t("Vendas")}</TableHead>
                      <TableHead className="text-right">{t("Valor vendido")}</TableHead>
                      <TableHead className="text-right">{t("Taxa de conversão")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className={CORPO_EM_CARTOES}>
                    {conversao.por_anuncio.map((linha, indice) => (
                      <TableRow
                        key={linha.ad_id ?? `${linha.titulo ?? "sem-id"}-${indice}`}
                        className={LINHA_EM_CARTAO}
                      >
                        <TableCell className={CELULA_DO_NOME}>
                          {rotuloDoAnuncio(linha, t)}
                        </TableCell>
                        <CelulasDeConversao linha={linha} t={t} moeda={moeda} porcentagem={porcentagem} />
                      </TableRow>
                    ))}
                    {/* A linha que impede o total de engolir quem chegou sem campanha. */}
                    <TableRow className={LINHA_EM_CARTAO}>
                      <TableCell className={CELULA_DO_NOME}>{t("Sem anúncio")}</TableCell>
                      <CelulasDeConversao linha={conversao.sem_anuncio} t={t} moeda={moeda} porcentagem={porcentagem} />
                    </TableRow>
                    <TableRow className={LINHA_EM_CARTAO}>
                      <TableCell className={CELULA_DO_NOME}>{t("Total")}</TableCell>
                      <CelulasDeConversao linha={conversao.total} t={t} moeda={moeda} porcentagem={porcentagem} />
                    </TableRow>
                  </TableBody>
                </Table>
                </div>
              </section>

              <section aria-label={t("Por campanha")}>
                <h3 className="mb-2 text-sm font-semibold">{t("Por campanha")}</h3>
                <div className={CAIXA_DA_TABELA}>
                <Table className={TABELA_EM_CARTOES}>
                  <TableHeader className={CABECALHO_EM_CARTOES}>
                    <TableRow>
                      <TableHead>{t("Campanha")}</TableHead>
                      <TableHead className="text-right">{t("Contatos")}</TableHead>
                      <TableHead className="text-right">{t("Propostas")}</TableHead>
                      <TableHead className="text-right">{t("Vendas")}</TableHead>
                      <TableHead className="text-right">{t("Valor vendido")}</TableHead>
                      <TableHead className="text-right">{t("Taxa de conversão")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className={CORPO_EM_CARTOES}>
                    {conversao.por_campanha.map((linha, indice) => (
                      <TableRow key={linha.campanha ?? `sem-campanha-${indice}`} className={LINHA_EM_CARTAO}>
                        <TableCell className={CELULA_DO_NOME}>{linha.campanha}</TableCell>
                        <CelulasDeConversao linha={linha} t={t} moeda={moeda} porcentagem={porcentagem} />
                      </TableRow>
                    ))}
                    <TableRow className={LINHA_EM_CARTAO}>
                      <TableCell className={CELULA_DO_NOME}>{t("Sem campanha")}</TableCell>
                      <CelulasDeConversao linha={conversao.sem_campanha} t={t} moeda={moeda} porcentagem={porcentagem} />
                    </TableRow>
                    <TableRow className={LINHA_EM_CARTAO}>
                      <TableCell className={CELULA_DO_NOME}>{t("Total")}</TableCell>
                      <CelulasDeConversao linha={conversao.total} t={t} moeda={moeda} porcentagem={porcentagem} />
                    </TableRow>
                  </TableBody>
                </Table>
                </div>
              </section>
            </div>
              </CelulaDoPainel>
            ) : null}
          </GradeDoPainel>
        </>
      )}
    </CartaoDoPainel>
  );
}
