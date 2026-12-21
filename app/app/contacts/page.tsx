import type { Metadata } from "next";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { ContactsListClient } from "./_client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contatos" };

/**
 * O subtítulo do protótipo ("N pessoas · N novas esta semana"): duas contagens
 * `head` no banco, com a MESMA régua da lista (pessoa, não absorvida por junção).
 * Falhou a contagem? O subtítulo some — a lista não depende dele.
 */
async function contagens(): Promise<{ total: number; novas: number } | null> {
  try {
    const user = await requireAuth();
    const org = await resolveActiveOrg(user);
    if (!org) return null;
    const supabase = await createClient();
    const base = () =>
      supabase
        .from("contacts")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.orgId)
        .eq("kind", "person")
        .is("is_merged_into", null);
    const semana = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [todos, novas] = await Promise.all([base(), base().gte("created_at", semana)]);
    if (todos.error || novas.error || todos.count == null || novas.count == null) return null;
    return { total: todos.count, novas: novas.count };
  } catch {
    return null;
  }
}

export default async function ContactsPage() {
  return <ContactsListClient contagens={await contagens()} />;
}
