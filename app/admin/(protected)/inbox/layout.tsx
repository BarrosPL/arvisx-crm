import type { ReactNode } from "react";
import { InboxList } from "./_components/InboxList";
import { CabecalhoDoAdmin } from "@/components/admin/CabecalhoDoAdmin";
import { requirePlatformAdmin } from "@/lib/auth/requirePlatformAdmin";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";

/**
 * RODADA DE FIDELIDADE (22/12/2026): o `X.V.inbox` do protótipo aprovado.
 * Título "Inbox cross-tenant" com "Somente leitura" embaixo e, no corpo, dois
 * cartões lado a lado (`.split-2`): a lista e, à direita, a conversa escolhida
 * (ou o vazio "Selecione uma conversa para visualizar"). Com uma conversa
 * aberta, a página filha traz a conversa e o painel do contato, e a grade
 * passa às três colunas do `.adm-inbox3`.
 */
export default async function AdminInboxLayout({ children }: { children: ReactNode }) {
  const { user } = await requirePlatformAdmin();
  const idioma = normalizarIdioma((user.user_metadata?.locale as string | undefined) ?? null);
  return (
    <div className="space-y-6">
      <CabecalhoDoAdmin titulo={traduzir("Inbox cross-tenant", idioma)} sub={traduzir("Somente leitura", idioma)} />
      <div className="grid items-start gap-4 lg:grid-cols-2 min-[1101px]:has-[[data-conversa-aberta]]:grid-cols-[minmax(260px,1fr)_minmax(0,1.4fr)_minmax(220px,280px)]">
        <section className="min-w-0 rounded-md border border-border bg-surface p-5">
          <InboxList />
        </section>
        {children}
      </div>
    </div>
  );
}
