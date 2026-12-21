import { redirect } from "next/navigation";

import { CabecalhoDaSubTela } from "@/components/settings/CabecalhoDaSubTela";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ProposalsSettingsClient } from "./_client";

export default async function ProposalsSettingsPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  return (
    <>
      <div className="mx-auto w-full max-w-6xl px-4 pt-4 md:px-6 lg:px-10 lg:hidden">
        <CabecalhoDaSubTela idioma={user.idioma} />
      </div>
      <ProposalsSettingsClient />
    </>
  );
}
