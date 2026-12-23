import Link from "next/link";

import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  classeDoLinkDaEntrada,
  CorpoDaEntrada,
  LinksDaEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { createClient } from "@/lib/supabase/server";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";
import { traduzir } from "@/lib/i18n/dicionario";
import { tituloDaTelaPublica } from "@/lib/i18n/titulo-da-tela-publica";

// A aba no idioma do visitante, como o corpo (`lib/i18n/titulo-da-tela-publica.ts`).
export const generateMetadata = () => tituloDaTelaPublica((t) => t("Recuperar senha"));

export default async function ForgotPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const idioma = await idiomaDoVisitante(
    (user?.user_metadata?.locale as string | undefined) ?? null,
  );
  const t = (texto: string) => traduzir(texto, idioma);

  return (
    <>
      <CartaoDeEntrada>
        <CabecalhoDaEntrada titulo={t("Recuperar senha")}>
          <SubtituloDaEntrada>
            {t("Informe seu e-mail e enviaremos um link de redefinição")}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
        <CorpoDaEntrada>
          <ForgotPasswordForm />
        </CorpoDaEntrada>
      </CartaoDeEntrada>
      <LinksDaEntrada>
        <p>
          {t("Lembrou a senha?")}{" "}
          <Link href="/login" className={classeDoLinkDaEntrada(true)}>
            {t("Entrar")}
          </Link>
        </p>
      </LinksDaEntrada>
    </>
  );
}
