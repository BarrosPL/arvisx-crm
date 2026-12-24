import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  CorpoDaEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { createClient } from "@/lib/supabase/server";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";
import { traduzir } from "@/lib/i18n/dicionario";
import { tituloDaTelaPublica } from "@/lib/i18n/titulo-da-tela-publica";

// A aba no idioma do visitante, como o corpo (`lib/i18n/titulo-da-tela-publica.ts`).
export const generateMetadata = () => tituloDaTelaPublica((t) => t("Nova senha"));

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const idioma = await idiomaDoVisitante(
    (user?.user_metadata?.locale as string | undefined) ?? null,
  );
  const t = (texto: string) => traduzir(texto, idioma);

  return (
    <CartaoDeEntrada>
      <CabecalhoDaEntrada titulo={t("Definir nova senha")}>
        <SubtituloDaEntrada>{t("Escolha uma nova senha para sua conta")}</SubtituloDaEntrada>
      </CabecalhoDaEntrada>
      <CorpoDaEntrada>
        <ResetPasswordForm />
      </CorpoDaEntrada>
    </CartaoDeEntrada>
  );
}
