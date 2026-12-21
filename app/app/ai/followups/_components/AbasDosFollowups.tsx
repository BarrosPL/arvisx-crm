"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/hooks/i18n/useT";

/**
 * As abas Fluxos / Fila de Follow-ups com endereço próprio (`?aba=fila`), como
 * no protótipo (`#/ia/followups` e `#/ia/followups/fila`): a sub-tela abre
 * direto pelo link, e voltar ou recarregar mantém a aba.
 */
export function AbasDosFollowups({ fluxos, fila }: { fluxos: ReactNode; fila: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [aba, setAba] = useState(busca?.get("aba") === "fila" ? "fila" : "fluxos");

  function trocar(v: string) {
    const nova = v === "fila" ? "fila" : "fluxos";
    setAba(nova);
    const qs = new URLSearchParams(busca?.toString() ?? "");
    if (nova === "fila") qs.set("aba", "fila");
    else qs.delete("aba");
    const sufixo = qs.toString();
    router.replace(`${pathname}${sufixo ? `?${sufixo}` : ""}`, { scroll: false });
  }

  return (
    <Tabs value={aba} onValueChange={trocar} className="flex flex-1 flex-col gap-4">
      <TabsList>
        <TabsTrigger value="fluxos">{t("Fluxos")}</TabsTrigger>
        <TabsTrigger value="fila">{t("Fila")}</TabsTrigger>
      </TabsList>
      <TabsContent value="fluxos" className="m-0">
        {fluxos}
      </TabsContent>
      <TabsContent value="fila" className="m-0">
        {fila}
      </TabsContent>
    </Tabs>
  );
}
