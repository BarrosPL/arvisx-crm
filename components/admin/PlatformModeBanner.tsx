"use client";
import Link from "next/link";
import { Buildings } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useT } from "@/hooks/i18n/useT";

/**
 * Sticky top banner that signals the user is operating in cross-tenant
 * Platform mode. Persistent visual cue to prevent accidental destructive
 * actions when the operator forgets which surface they're in.
 *
 * ── Por que a troca de tema mora AQUI ────────────────────────────────────────
 *
 * O `AdminShell` tem uma barra de topo nas duas larguras desde que ganhou a
 * busca (⌘K): no celular ela leva o menu, a marca e a busca; no desktop, só a
 * busca. A troca de tema continua nesta tarja, que é o elemento do topo que
 * diz em que superfície a pessoa está — e a catraca
 * `admin-tem-troca-de-tema.test.tsx` vigia que ela siga aqui.
 *
 * ── Por que as cores são token e não `amber-*` ───────────────────────────────
 *
 * A versão anterior usava `bg-amber-100 border-amber-300 text-amber-900`, cru
 * do Tailwind e portanto FIXO: a tarja não acompanhava claro e escuro, e num
 * tema escuro ela virava uma faixa clara gritando no topo. Depois ela usou os
 * tokens de `warning`, os mesmos do `Badge variant="warning"`.
 *
 * Na rodada de fidelidade (12/2026) a tarja segue o protótipo aprovado
 * (`.admin-band`): listras diagonais em dois tons de âmbar escuro, texto creme
 * em mono 11px maiúsculo, e os dois botões pequenos com borda creme. As cores
 * são fixas nos dois temas, como no protótipo.
 *
 * Antes, no design "Folha" (11/2026), a tarja era a TINTA escura do produto
 * (`accent-600`, a mesma nos dois temas) com texto branco: âmbar passou a
 * querer dizer só aviso, e o modo plataforma não é um aviso, é um lugar.
 *
 * Continuam DOIS elementos, como no tempo do `--color-warning-bg` translúcido:
 * o de fora dá o fundo opaco da página, o de dentro dá a cor da tarja. Hoje a
 * tinta é opaca e um só bastaria; o de fora fica para a tarja seguir tampando o
 * que rola por baixo se a cor voltar a ser translúcida. Sem `backdrop-blur`,
 * que é anti-pattern nº 5.
 */
const BOTAO_DA_TARJA =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-sm border border-[rgba(247,231,191,0.35)] bg-transparent px-3 font-sans text-[13px] font-semibold normal-case tracking-normal text-[#F7E7BF] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F7E7BF]";

export function PlatformModeBanner() {
  const t = useT();
  return (
    <div role="region" aria-label={t("Modo Plataforma")} className="sticky top-0 z-40 w-full bg-bg">
      <div className="flex w-full flex-wrap items-center gap-2.5 bg-[repeating-linear-gradient(135deg,#3A2A06_0_10px,#46330A_10px_20px)] px-4 py-1.5 font-mono text-[11px] font-semibold uppercase leading-[1.4] tracking-[0.06em] text-[#F7E7BF]">
        <Buildings size={14} aria-hidden />
        <span>
          <b>{t("MODO PLATAFORMA")}</b>{" "}
          <span className="hidden sm:inline">{t("— operação cross-tenant")}</span>
        </span>
        <span className="ml-auto flex gap-1.5">
          <ThemeToggle className={cn(BOTAO_DA_TARJA, "w-8 px-0 lg:h-8 lg:w-8 hover:text-[#F7E7BF]")} />
          <Link href="/app" className={BOTAO_DA_TARJA}>
            {t("Sair pra app pessoal")}
          </Link>
        </span>
      </div>
    </div>
  );
}
