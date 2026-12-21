import Link from "next/link";

/**
 * Abas da área de atendimento no protótipo (`#/atendimento/fluxos`):
 * Setores · Distribuição de atendimento · Fluxos de atendimento.
 *
 * Cada aba é a tela que já existe, no endereço dela: Setores é a aba da Equipe
 * (`/app/team?aba=setores`, só com o módulo de setores ligado) e a Distribuição
 * é `/app/settings/atendimento`. Esta página é a aba Fluxos.
 */
const CLASSE_DA_ABA =
  "relative inline-flex min-h-11 items-center justify-center rounded-sm px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-fast hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-ouro lg:min-h-0 lg:py-2.5";

export function AbasDoAtendimento({ t, setores, distribuicao }: { t: (s: string) => string; setores: boolean; distribuicao: boolean }) {
  const abas: Array<[string, string, boolean]> = [
    ...(setores ? [["/app/team?aba=setores", t("Setores"), false] as [string, string, boolean]] : []),
    ...(distribuicao ? [["/app/settings/atendimento", t("Distribuição de atendimento"), false] as [string, string, boolean]] : []),
    ["/app/ai/atendimento", t("Fluxos de atendimento"), true],
  ];
  return (
    <nav
      aria-label={t("Atendimento")}
      data-testid="abas-do-atendimento"
      className="flex max-w-full items-center justify-start gap-1 overflow-x-auto border-b border-border text-muted-foreground"
    >
      {abas.map(([href, rotulo, ativa]) => (
        <Link
          key={href}
          href={href}
          aria-current={ativa ? "page" : undefined}
          data-state={ativa ? "active" : "inactive"}
          className={CLASSE_DA_ABA}
        >
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}
