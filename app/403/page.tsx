import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { CascaDaEntrada } from "@/components/auth/CascaDaEntrada";
import { LogoDaEntrada } from "@/components/auth/LogoDaEntrada";
import { marcaDaSaida } from "@/lib/branding/saida";
import { createClient } from "@/lib/supabase/server";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";

export default async function ForbiddenPage() {
  // Rota fora da árvore de `app/app/layout.tsx` — sem o `IdiomaProvider` de lá, então
  // resolve o idioma direto, como `admin/forbidden/page.tsx`. Pode chegar aqui
  // sem sessão (link direto, robô), por isso `user` é opcional.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const idioma = normalizarIdioma((user?.user_metadata?.locale as string | undefined) ?? null);
  const t = (texto: string) => traduzir(texto, idioma);
  // A marca da instalação (o resolvedor nunca lança), como na casca do login.
  const marca = await marcaDaSaida(null);

  return (
    <IdiomaProvider locale={idioma}>
      {/* Direção D · Simples (protótipo de entrada, "erro-403"): a casca do login. */}
      <CascaDaEntrada logo={<LogoDaEntrada marca={marca} />} t={t}>
        <CartaoDeEntrada>
          <CabecalhoDaEntrada titulo={t("403 — Sem permissão")}>
            <SubtituloDaEntrada>{t("Você não tem acesso a essa área.")}</SubtituloDaEntrada>
          </CabecalhoDaEntrada>
          <div className="flex flex-wrap gap-2 [&>*]:flex-[1_1_auto]">
            <Button asChild variant="outline">
              <Link href="/">{t("Voltar")}</Link>
            </Button>
            <Button asChild>
              <Link href="/app/inbox">{t("Voltar pra Inbox")}</Link>
            </Button>
          </div>
        </CartaoDeEntrada>
      </CascaDaEntrada>
    </IdiomaProvider>
  );
}
