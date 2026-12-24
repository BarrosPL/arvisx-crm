import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { MfaForm } from "@/components/auth/MfaForm";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  classeDoLinkDaEntrada,
  CorpoDaEntrada,
  LinksDaEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { hrefDaRecuperacao } from "@/lib/auth/caminho-da-recuperacao";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";
import { traduzir } from "@/lib/i18n/dicionario";
import { tituloDaTelaPublica } from "@/lib/i18n/titulo-da-tela-publica";

// A aba no idioma do visitante, como o corpo (`lib/i18n/titulo-da-tela-publica.ts`).
export const generateMetadata = () => tituloDaTelaPublica((t) => t("Verificação em duas etapas"));

export default async function MfaChallengePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: factorsData } = await supabase.auth.mfa.listFactors();
  const hasVerified = !!factorsData?.totp?.some((f) => f.status === "verified");
  if (!hasVerified) redirect("/app");

  const idioma = await idiomaDoVisitante(
    (user.user_metadata?.locale as string | undefined) ?? null,
  );
  const t = (texto: string) => traduzir(texto, idioma);

  return (
    <>
      <CartaoDeEntrada>
        <CabecalhoDaEntrada titulo={t("Verificação em duas etapas")}>
          <SubtituloDaEntrada>
            {t("Digite o código de 6 dígitos do seu autenticador.")}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
        <CorpoDaEntrada>
          <MfaForm next={next} comLinkDeRecuperacao={false} />
        </CorpoDaEntrada>
      </CartaoDeEntrada>
      <LinksDaEntrada>
        <p>
          <Link href={hrefDaRecuperacao(next)} className={classeDoLinkDaEntrada()}>
            {t("Perdi acesso ao autenticador")}
          </Link>
        </p>
      </LinksDaEntrada>
    </>
  );
}
