import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { signOut } from "@/app/actions/auth/signOut";
import { Button } from "@/components/ui/button";
import { MolduraPublica } from "@/components/cobranca/MolduraPublica";
import { exigirProvaDeMfa, orgAtivaSemPortao, requireAuth } from "@/lib/auth/server";
import { marcaEhADoProduto } from "@/lib/branding";
import { emailDeSuporte } from "@/lib/branding/saida";
import { marcaDaSaida } from "@/lib/branding/saida";
import {
  CAMINHO_DA_CONTRATACAO, lerIntencaoDeContratacao, podeContinuarContratacao, primeiroPagamentoPendente,
} from "@/lib/cobranca/contratacao";
import { provedorDaInstalacao } from "@/lib/cobranca/configuracao";
import { sugestaoDoCadastro } from "@/lib/cobranca/documento";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import { traduzir } from "@/lib/i18n/dicionario";
import type { Idioma } from "@/lib/i18n/idiomas";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { logger } from "@/lib/logger";
import { formatCents } from "@/lib/money";
import { ehOperante } from "@/lib/organizacao/operante";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ProvedorDeCobranca } from "@/lib/cobranca/vocabulario";
import { ContinuarPagamento } from "@/components/cobranca/ContinuarPagamento";

export const dynamic = "force-dynamic";
export const metadata = { title: "Continuar contratação" };

/** GET só lê. O POST nativo conserva os guards e a reserva de checkout. */
export default async function ContratarPage({ searchParams }: {
  searchParams: Promise<{ retomar?: string; voltou?: string }>;
}) {
  const user = await requireAuth();
  const ativa = await orgAtivaSemPortao(user);
  if (!ativa) redirect("/get-started");
  if (!podeContinuarContratacao(user, ativa.role)) redirect("/account-suspended");
  await exigirProvaDeMfa();
  const db = createAdminClient();
  if (!(await moduloLigado(db, "cobranca"))) redirect("/app");
  const t = (v: string) => traduzir(v, user.idioma);
  // Leitura que falha não derruba a tela: sem estado não há continuação
  // automática, e a pessoa fica com "tentar de novo", o suporte e o Sair.
  const indisponivel = async (motivo: string, codigo?: string) => {
    logger.warn("cobranca.contratar.leitura_indisponivel", { organizationId: ativa.orgId, motivo, code: codigo });
    return (
      <Moldura t={t} idioma={user.idioma} nome={ativa.name} marca={await marcaDaSaida(ativa.orgId)} suporte={await emailDeSuporte()}>
        <p role="alert">{t("Não foi possível carregar sua contratação agora. Tente de novo em instantes; seu plano está preservado.")}</p>
        <Button asChild><a href={CAMINHO_DA_CONTRATACAO}>{t("Tentar de novo")}</a></Button>
      </Moldura>
    );
  };
  const [org, assinatura] = await Promise.all([
    db.from("organizations").select("status, suspended_kind, cnpj").eq("id", ativa.orgId).maybeSingle(),
    db.from("cobranca_assinaturas").select("plano_id, estado, pagamento_inicial_pendente, periodo_pago_desde, provedor, provedor_cliente_id, checkout_url, link_de_pagamento")
      .eq("organization_id", ativa.orgId).maybeSingle(),
  ]);
  if (org.error || assinatura.error || !org.data) {
    return indisponivel("estado", org.error?.code ?? assinatura.error?.code ?? "organizacao_ausente");
  }
  if (ehOperante(org.data.status)) redirect("/onboarding");
  if (org.data.suspended_kind !== "cobranca" || !primeiroPagamentoPendente(assinatura.data)) redirect("/account-suspended");
  const a = assinatura.data!;
  const { data: plano, error } = await db.from("cobranca_planos").select("id, nome, preco_cents, moeda, intervalo")
    .eq("id", a.plano_id).maybeSingle();
  if (error || !plano) return indisponivel("plano", error?.code ?? "plano_ausente");
  let intencao: Awaited<ReturnType<typeof lerIntencaoDeContratacao>> = null;
  let intencaoIlegivel = false;
  try {
    intencao = await lerIntencaoDeContratacao(db, user.id, ativa.orgId);
  } catch (e) {
    intencaoIlegivel = true;
    logger.warn("cobranca.contratar.leitura_indisponivel", { organizationId: ativa.orgId, motivo: "intencao", erro: e instanceof Error ? e.message : "desconhecido" });
  }
  const params = await searchParams;
  const provedor = (a.provedor as ProvedorDeCobranca | null) ?? await provedorDaInstalacao();
  const preco = formatCents(Number(plano.preco_cents), String(plano.moeda));
  // Quem já tem fatura ou cliente no provedor não é mandado de novo ao checkout
  // a cada visita: continua pelo botão ou pelo "Já paguei".
  const semCheckoutAnterior = a.checkout_url === null && a.provedor_cliente_id === null;
  return (
    <Moldura t={t} idioma={user.idioma} nome={ativa.name} marca={await marcaDaSaida(ativa.orgId)} suporte={intencaoIlegivel ? await emailDeSuporte() : ""}>
      <section aria-label={t("Plano escolhido")} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
        <h2 className="font-semibold">{plano.nome}</h2>
        <p>{preco} / {t(plano.intervalo === "ano" ? "ano · pagamento anual de uma vez" : "mês")}</p>
      </section>
      <p className="text-[13px] text-muted-foreground">{t("O acesso será liberado após a confirmação do pagamento. Depois, você poderá configurar seu ambiente.")}</p>
      <ContinuarPagamento
        temIntencao={intencao !== null}
        automatico={intencao !== null && semCheckoutAnterior && params.retomar !== "1" && params.voltou !== "1"}
        provedor={provedor} clienteExiste={a.provedor_cliente_id !== null}
        documentoInicial={sugestaoDoCadastro(org.data.cnpj)} voltou={params.voltou === "1"}
        cancelada={a.estado === "cancelada"}
      />
    </Moldura>
  );
}

/**
 * A moldura da contratação (`#/cobranca/contratar` do protótipo): a moldura
 * pública com o título, o passo e a empresa no subtítulo, o conteúdo, o contato
 * do suporte (quando há) e as saídas ("Precisa de ajuda?" e "Sair").
 */
function Moldura({ t, idioma, nome, marca, suporte, children }: {
  t: (v: string) => string; idioma: Idioma; nome: string; marca: { nome: string; logoUrl: string | null }; suporte: string; children: ReactNode;
}) {
  return (
    <IdiomaProvider locale={idioma}>
      <MolduraPublica
        titulo={t("Continue sua contratação")}
        sub={
          <>
            <span className="text-[13px]">{t("Conta confirmada · Pagamento · Primeiros passos")}</span>
            <br />
            {/* Em elemento próprio: o nome da empresa se acha sozinho na tela (e2e #7208). */}
            <span>{nome}</span>
          </>
        }
        marca={marca.nome}
        ehDoProduto={marcaEhADoProduto({ name: marca.nome, logoUrl: marca.logoUrl })}
        rotuloDoTema={t("Alternar tema")}
      >
          {children}
          {suporte && (
            <p className="text-[13px] text-muted-foreground">
              {t("Precisa de ajuda?")} {t("Fale com o suporte:")}{" "}
              <a href={`mailto:${suporte}`} className="underline underline-offset-4">{suporte}</a>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link href="/account-suspended?ajuda=1" className="text-[13px] underline underline-offset-4">{t("Precisa de ajuda?")}</Link>
            <form action={signOut}><Button variant="ghost" type="submit">{t("Sair")}</Button></form>
          </div>
      </MolduraPublica>
    </IdiomaProvider>
  );
}
