"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { marcarModeloInstalado } from "@/app/actions/onboarding/modelo";
import { InstalarModelo } from "@/components/modelos-prontos/InstalarModelo";
import { useT } from "@/hooks/i18n/useT";
import { PASSO_MODELO_ESCOLHER } from "@/lib/onboarding/negocio-do-cadastro";

export function InstalarNoPasso({ ramo }: { ramo: string }) {
  const t = useT();
  return (
    <div className="space-y-4">
      <Link href={PASSO_MODELO_ESCOLHER} className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {t("Escolher outro tipo de negócio")}
      </Link>
      <InstalarModelo ramo={ramo} depoisDeInstalar={() => marcarModeloInstalado(ramo)} />
    </div>
  );
}
