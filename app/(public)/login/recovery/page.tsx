import Link from "next/link";

import { RecoveryForm } from "@/components/auth/RecoveryForm";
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
export const generateMetadata = () => tituloDaTelaPublica((t) => t("Recuperar acesso"));

export default async function RecoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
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
        <CabecalhoDaEntrada titulo={t("Recuperar acesso")}>
          <SubtituloDaEntrada>
            {t("Use um código de recuperação para reconfigurar sua autenticação em duas etapas.")}
          </SubtituloDaEntrada>
        </CabecalhoDaEntrada>
        <CorpoDaEntrada>
          <RecoveryForm next={next} />
        </CorpoDaEntrada>
      </CartaoDeEntrada>
      <LinksDaEntrada>
        <p>
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
            className={classeDoLinkDaEntrada()}
          >
            {t("Voltar ao login")}
          </Link>
        </p>
      </LinksDaEntrada>
    </>
  );
}
