"use client";
/**
 * A BOLINHA DO RESPONSÁVEL — o desenho "F1 · Duas pontas" que o dono escolheu
 * para a linha da conversa (protótipo `canal-e-responsavel-2.html?o=pF1`,
 * classes `.ri` e `.r`).
 *
 * Um disco de 20px com as iniciais em tom SUAVE da cor de destaque do tema:
 * fundo = destaque a 14% sobre a superfície (28% no escuro), texto no
 * destaque (`--color-ouro-texto`: no claro o verde do acento, no escuro o tom
 * claro dele), anel interno de 1px no destaque a 35%. Sem responsável, o disco fica
 * na superfície rebaixada com anel `border-strong` e o ícone de pessoa com "+".
 *
 * Reutilizável de propósito: a linha da conversa (`ConversationListItem`) e o
 * cabeçalho da conversa dizem a mesma coisa, e duas geometrias para o mesmo
 * fato divergiriam no primeiro ajuste.
 */
import { ownerInitials } from "@/components/kanban/OwnerBadge";
import { useT } from "@/hooks/i18n/useT";
import { Plus, User } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

const DISCO =
  "inline-grid size-5 shrink-0 place-items-center rounded-full font-display text-[8.5px] leading-none font-bold";

const DISCO_COM_NOME =
  "bg-[color-mix(in_srgb,var(--color-ouro-texto)_14%,var(--color-surface))] text-ouro-texto " +
  "shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ouro-texto)_35%,transparent)] " +
  // No escuro o protótipo sobe o fundo para 28% (`[data-theme=dark] .pF1 .ri`).
  "dark:bg-[color-mix(in_srgb,var(--color-ouro-texto)_28%,var(--color-surface))]";

const DISCO_VAZIO =
  "bg-surface-elevated text-text-subtle shadow-[inset_0_0_0_1px_var(--color-border-strong)]";

/** Só o disco: as iniciais, ou o ícone de pessoa com "+" quando não há nome. */
export function DiscoDoResponsavel({ nome, className }: { nome: string | null; className?: string }) {
  const temNome = Boolean(nome && nome.trim());
  return (
    <span aria-hidden className={cn(DISCO, temNome ? DISCO_COM_NOME : DISCO_VAZIO, className)}>
      {temNome ? (
        ownerInitials(nome!)
      ) : (
        // Pessoa com "+": o mapa de ícones do produto não tem `UserPlus`, então
        // o "+" é composto sobre a pessoa, no mesmo traço.
        <span className="relative inline-flex">
          <User size={11} weight="bold" />
          <Plus size={7} weight="bold" className="absolute -top-0.5 -right-1" />
        </span>
      )}
    </span>
  );
}

/**
 * O disco e o nome ao lado (12px, peso 500, texto principal, com reticências).
 * Sem nome: "Sem responsável", na cor apagada. O nome acessível e o `title`
 * dizem "Responsável: Nome" ou "Sem responsável".
 */
export function BolinhaDoResponsavel({
  nome,
  className,
  testid,
}: {
  nome: string | null;
  className?: string;
  testid?: string;
}) {
  const t = useT();
  const temNome = Boolean(nome && nome.trim());
  const rotulo = temNome ? `${t("Responsável")}: ${nome}` : t("Sem responsável");
  return (
    <span
      role="img"
      aria-label={rotulo}
      title={rotulo}
      data-testid={testid}
      className={cn("inline-flex min-w-0 items-center gap-[5px]", className)}
    >
      <DiscoDoResponsavel nome={nome} />
      <span
        aria-hidden
        className={cn(
          "min-w-0 truncate text-xs",
          temNome ? "font-medium text-text" : "text-text-subtle",
        )}
      >
        {temNome ? nome : t("Sem responsável")}
      </span>
    </span>
  );
}
