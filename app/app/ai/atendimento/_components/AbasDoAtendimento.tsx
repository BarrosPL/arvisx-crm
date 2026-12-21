"use client";
import { AbasDaArea } from "@/components/shell/AbasDaArea";
import { useAuthOpcional } from "@/hooks/auth/AuthProvider";

/**
 * Abas da área de atendimento no protótipo (`#/atendimento/fluxos`):
 * Setores · Distribuição de atendimento · Fluxos de atendimento. É a
 * `AbasDaArea area="atendimento"` da casca; fora do provider (teste de
 * página), não aparece.
 */
export function AbasDoAtendimento() {
  if (!useAuthOpcional()) return null;
  return <AbasDaArea area="atendimento" className="mb-0" />;
}
