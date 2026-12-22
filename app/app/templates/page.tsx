import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { TemplatesClient } from "./_components/TemplatesClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Respostas rápidas" };

export default async function TemplatesPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app/inbox");
  const canShare = ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;

  return (
    <div className="flex h-full flex-col gap-6 p-6">
      {/* O cabeçalho (título, subtítulo e ações) mora no cliente desde a 2ª
          passada do visual: no protótipo `#/respostas` as ações ficam na MESMA
          linha do título. "Respostas rápidas", não "Templates": estes são
          scripts do atendente, consumidos pelo composer do inbox. O nome
          "Templates" pertence aos da Meta (HSM), em Canais. A URL não muda. */}
      <TemplatesClient canShare={canShare} currentUserId={user.id} />
    </div>
  );
}
