import { requirePlatformAdmin } from "@/lib/auth/requirePlatformAdmin";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";
import { VazioDoAdmin } from "@/components/admin/kit-do-admin";

/** O cartão da direita do protótipo, sem conversa escolhida: só o vazio. */
export default async function AdminInboxIndexPage() {
  const { user } = await requirePlatformAdmin();
  const idioma = normalizarIdioma((user.user_metadata?.locale as string | undefined) ?? null);

  return (
    <section className="min-w-0 rounded-md border border-border bg-surface">
      <VazioDoAdmin titulo={traduzir("Selecione uma conversa para visualizar", idioma)} />
    </section>
  );
}
