"use client";
/**
 * "Baixar lista" do menu ⋯ da campanha (janela `xc2-prosp-baixar` do protótipo): as duas listas da mesma rota
 * (`GET /api/v1/prospecting/:id/exportar?quem=`).
 *
 * A contagem do menu vem do SERVIDOR (`?resumo=1`), da mesma leitura e da mesma
 * régua do arquivo (`resumoDaLista`, `lib/prospecting/exportar.ts`). A tela não
 * tem como contar sozinha: quem pediu para parar é achado também pelo telefone
 * da empresa, e esse vínculo não vem na lista de candidatos. Um número contado
 * aqui prometeria um arquivo que não sai.
 *
 * A contagem só é pedida quando o menu ABRE: o cartão aberto não paga uma
 * consulta por campanha, e cada abertura conta de novo (a campanha em andamento
 * muda a cada envio).
 *
 * Só vale a contagem DESTA abertura. Ao reabrir, o react-query devolve a
 * contagem da abertura anterior enquanto conta de novo, e guarda a última que
 * deu certo quando a nova falha. Esse número velho não serve: as 3 não
 * abordadas de antes podem já ter sido abordadas, e o item baixaria a recusa.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiClient } from "@/lib/api/client";
import { useT } from "@/hooks/i18n/useT";
import type { QualLista, ResumoDaLista } from "@/lib/prospecting/exportar";

import { GrupoDeOpcoes, OpcaoDeRadio } from "./_pecas";

type Resumo = ResumoDaLista & { truncada?: boolean };

/** Os valores de `?quem=` (`LISTAS` em `lib/prospecting/exportar.ts`). */
const SO_AS_NAO_ABORDADAS: QualLista = "nao_abordadas";
const TODAS: QualLista = "todas";

function ehResumo(x: unknown): x is Resumo {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.nao_abordadas === "number" &&
    typeof r.todas === "number" &&
    !!r.fora_da_lista &&
    typeof r.fora_da_lista === "object"
  );
}

/** A janela; quem abre é o item "Baixar lista" do menu ⋯ (`aberto`). */
export function BaixarLista({
  campaignId,
  aberto,
  aoMudar,
}: {
  campaignId: string;
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
}) {
  const t = useT();
  const [quem, setQuem] = useState<QualLista>(SO_AS_NAO_ABORDADAS);
  const resumo = useQuery({
    queryKey: ["prospecting-lista", campaignId],
    queryFn: async () => {
      const resposta = await apiClient.get<{ data: unknown }>(
        `/api/v1/prospecting/${campaignId}/exportar?resumo=1`,
      );
      if (!ehResumo(resposta.data)) throw new Error("resumo inválido");
      return resposta.data;
    },
    enabled: aberto,
    staleTime: 0,
    retry: false,
  });
  // A contagem que vale agora: a desta abertura, já recebida e sem erro.
  const contagem = !resumo.isFetching && !resumo.isError ? resumo.data : undefined;
  const fora = contagem
    ? Object.values(contagem.fora_da_lista).reduce((soma, n) => soma + n, 0)
    : 0;
  const rotulo = (texto: string, quantas: number | undefined) =>
    quantas === undefined ? texto : `${texto} (${quantas})`;
  const quantasDaEscolhida = quem === TODAS ? contagem?.todas : contagem?.nao_abordadas;
  // Só vira link com a contagem na mão e maior que zero. Lista vazia seria só
  // o cabeçalho (a rota recusa com 422); e enquanto a contagem carrega, ou se
  // ela falhou (na primeira abertura ou ao reabrir), ninguém sabe se há o que
  // baixar: um `<a download>` ali salvaria o corpo da recusa como se fosse a
  // planilha.
  const podeBaixar = quantasDaEscolhida !== undefined && quantasDaEscolhida > 0;

  return (
    <Dialog
      open={aberto}
      onOpenChange={(abrir) => {
        if (abrir) setQuem(SO_AS_NAO_ABORDADAS);
        aoMudar(abrir);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Baixar lista")}</DialogTitle>
          <DialogDescription>
            {t(
              "Baixar lista tem duas opções: só as empresas que ainda não foram abordadas, ou todas, com a situação de cada uma. Quem pediu para parar, contatos pessoais e quem teve os dados apagados ficam fora das duas listas.",
            )}
          </DialogDescription>
        </DialogHeader>
        <GrupoDeOpcoes legenda={t("Baixar lista")}>
          <span data-testid={`baixar-lista-${SO_AS_NAO_ABORDADAS}`}>
            <OpcaoDeRadio
              name="prospecting-baixar-lista"
              checked={quem === SO_AS_NAO_ABORDADAS}
              onChange={() => setQuem(SO_AS_NAO_ABORDADAS)}
              titulo={rotulo(t("Só as não abordadas"), contagem?.nao_abordadas)}
            />
          </span>
          {/*
            A opção diz o que FAZ (#4632): não é "todas", é a lista com as
            empresas já abordadas dentro, cada uma com a data e a campanha em que
            foi tentada. O rótulo antigo ("Todas") não dizia que as abordadas
            entravam — e a pergunta de quem roda campanha é justamente essa.
          */}
          <span data-testid={`baixar-lista-${TODAS}`}>
            <OpcaoDeRadio
              name="prospecting-baixar-lista"
              checked={quem === TODAS}
              onChange={() => setQuem(TODAS)}
              titulo={rotulo(t("Incluir as empresas já abordadas"), contagem?.todas)}
            />
          </span>
        </GrupoDeOpcoes>
        {resumo.isFetching && (
          <p className="text-[13px] text-muted-foreground">{t("Contando as empresas…")}</p>
        )}
        {resumo.isError && !resumo.isFetching && (
          <p role="alert" className="text-[13px] text-muted-foreground">
            {t("Não foi possível contar as empresas. Feche e abra o menu para tentar de novo.")}
          </p>
        )}
        {fora > 0 && (
          <p data-testid="baixar-lista-fora" className="text-[13px] text-muted-foreground">
            {fora === 1
              ? t(
                  "1 empresa fica fora das duas listas porque pediu para parar, é contato pessoal ou teve os dados apagados.",
                )
              : `${fora} ${t(
                  "empresas ficam fora das duas listas porque pediram para parar, são contatos pessoais ou tiveram os dados apagados.",
                )}`}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => aoMudar(false)}>
            {t("Cancelar")}
          </Button>
          {podeBaixar ? (
            <Button asChild>
              <a
                data-testid="baixar-lista-arquivo"
                download
                href={`/api/v1/prospecting/${campaignId}/exportar?quem=${quem}`}
                onClick={() => aoMudar(false)}
              >
                {t("Baixar lista")}
              </a>
            </Button>
          ) : (
            <Button type="button" disabled data-testid="baixar-lista-arquivo">
              {t("Baixar lista")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
