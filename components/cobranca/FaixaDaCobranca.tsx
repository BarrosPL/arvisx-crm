"use client";

import Link from "next/link";

import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { FaixaDoTesteGratis } from "@/components/cobranca/FaixaDoTesteGratis";
import { AvisoFechavel } from "@/components/ui/AvisoFechavel";
import { useT } from "@/hooks/i18n/useT";
import type { FaixaDaCobranca as Faixa } from "@/lib/cobranca/faixa";
import { formatadorDeData } from "@/lib/cobranca/fuso";
import { linkDePagamentoSeguro } from "@/lib/cobranca/link";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";

const PAINEL = "/app/settings/billing";

/**
 * A faixa da cobrança em `/app` (spec §9). É porta, não trava: leva a pagar em
 * um clique (o link da fatura) ou ao painel do plano. Só o admin a vê.
 */
export function FaixaDaCobranca({ faixa, fuso = null }: { faixa: Exclude<Faixa, null>; fuso?: string | null }) {
  const t = useT();
  const idioma = useIdioma();
  const dia = (v: string | null) => (v ? formatadorDeData(idioma, fuso, { day: "2-digit", month: "2-digit" }).format(new Date(v)) : "");
  if (faixa.tipo === "teste") return <FaixaDoTesteGratis dias={faixa.dias} />;

  const urgente = faixa.tipo === "atraso" || faixa.tipo === "teste_acabou" || faixa.tipo === "avise_o_admin";
  const texto =
    faixa.tipo === "atraso"
      ? faixa.desde
        ? t("Não identificamos o pagamento de {data}.").replace("{data}", dia(faixa.desde))
        : t("Há um pagamento em aberto.")
      : faixa.tipo === "teste_acabou"
        ? t("Seu teste grátis acabou em {data}. Assine para continuar usando.").replace("{data}", dia(faixa.desde))
        : faixa.tipo === "avise_o_admin"
          ? t("Há um pagamento pendente desta empresa. Avise quem administra para evitar a suspensão.")
          : faixa.tipo === "cancelamento"
            ? t("Sua assinatura termina em {data}.").replace("{data}", dia(faixa.ate))
            : t("Sua assinatura foi cancelada.");
  const linkSeguro = faixa.tipo === "atraso" ? linkDePagamentoSeguro(faixa.link) : null;
  const rotulo = t(faixa.tipo === "atraso" ? "Pagar agora" : faixa.tipo === "teste_acabou" ? "Assinar" : "Assinar de novo");
  const acao =
    faixa.tipo === "avise_o_admin" ? undefined : linkSeguro ? (
      <Button asChild size="sm">
        <a href={linkSeguro} target="_blank" rel="noopener noreferrer">{t("Pagar agora")}</a>
      </Button>
    ) : (
      <Button asChild size="sm">
        <Link href={PAINEL}>{rotulo}</Link>
      </Button>
    );

  // Desenho do protótipo (`#/estados`): o `.notice` com a frase em título e o
  // botão principal embaixo. Atraso e conta parada são perigo; o resto, aviso.
  //
  // A cobrança urgente (role="alert") NÃO ganha X: esconder "não identificamos
  // o pagamento" / "o teste acabou" / "há pagamento pendente" tiraria da tela
  // justamente o caminho para regularizar. Decisão registrada no corpo do PR
  // #6157 e coberta por `components/ui/AvisoFechavel.test.tsx`.
  if (urgente) {
    return (
      <div className="bg-bg px-4 pt-3 last:pb-3">
        <Aviso tipo="danger" role="alert" titulo={texto} acoes={acao} />
      </div>
    );
  }

  const versao = `cobranca:${faixa.tipo}:${"desde" in faixa ? (faixa.desde ?? "") : ""}:${
    "ate" in faixa ? faixa.ate : ""
  }`;
  const perigo = faixa.tipo === "cancelada";

  // A faixa informativa fecha na sessão (#6157). A caixa do `.notice` fica na
  // faixa do `AvisoFechavel`, para o X morar dentro dela; o `Aviso` só desenha
  // o ícone, a frase e o botão.
  return (
    <AvisoFechavel
      chave="cobranca"
      versao={versao}
      role="status"
      className="bg-bg px-4 pt-3 last:pb-3"
      faixaClassName={`items-start rounded-md border px-3.5 py-3 ${perigo ? "border-error/30 bg-error-bg" : "border-warning/30 bg-warning-bg"}`}
      conteudoClassName="block"
    >
      <Aviso tipo={perigo ? "danger" : "warning"} titulo={texto} acoes={acao} className="rounded-none border-0 bg-transparent p-0" />
    </AvisoFechavel>
  );
}
