import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Follow-ups" };

/**
 * Protótipo `#/automacoes/followups`: a MESMA tela de Follow-ups de
 * `/app/ai/followups` (que continua valendo, como o atalho `agentes/followups`
 * do protótipo).
 */
export { default } from "@/app/app/ai/followups/page";
