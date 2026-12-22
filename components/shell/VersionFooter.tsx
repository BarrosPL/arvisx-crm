"use client";
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { useSystemVersion } from "@/hooks/system/useSystemVersion";
import { cn } from "@/lib/utils";

/**
 * Controle essencial da instalação: não é removível pela interface do vínculo.
 * Versão instalada no rodapé da sidebar. Vira um aviso clicável só para quem
 * é dono do servidor E tem versão nova — quem não pode atualizar não é
 * alertado sobre algo que não pode resolver.
 */
export function VersionFooter({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  /** Fecha a gaveta do mobile — é o único Link do drawer que não a recebia. */
  onNavigate?: () => void;
}) {
  const t = useT();
  const { data } = useSystemVersion();
  if (!data) return null;

  const label = data.current_version.replace(/^v/i, "");
  // Sem número de versão (imagem `latest` do fork, sem release), o rodapé não
  // tem o que dizer: antes escrevia "Versão ainda não confirmada" e "Execução
  // não confirmada", dois avisos de engenharia na tela de quem só usa o CRM.
  if (!label) return null;
  const personalizada = data.identity?.customized === true;
  const titulo = `${t("Versão")} ${label}${personalizada ? ` · ${t("Personalizada")}` : ""}`;
  const alerta = data.is_owner && data.update_available;

  const instalada = (
    <p
      className={cn("px-3 py-1 text-xs text-sidebar-muted", collapsed && "px-0 text-center")}
      title={titulo}
    >
      {collapsed ? label.split(".").slice(0, 2).join(".") : titulo}
    </p>
  );
  if (!alerta) return instalada;

  const novo = data.latest_version?.replace(/^v/i, "") ?? "";
  // Protótipo: um link só, "v2.14.0 · Nova versão disponível", com o ponto ao lado.
  const texto = `${novo ? `v${novo} · ` : ""}${t("Nova versão disponível")}`;
  // A versão instalada continua visível ao lado do aviso: é promessa publicada
  // (`.changes/runtime-version-identity.md`, "o rodapé mantém a versão instalada
  // visível mesmo quando há uma atualização"). O protótipo só desenha o link; a
  // linha da versão fica em cima dele, no mesmo desenho de quando não há aviso.
  return (
    <div>
      {instalada}
      <Link
        href="/app/settings/atualizacao"
        onClick={onNavigate}
        title={titulo}
        className={cn(
          "flex items-center gap-1.5 px-2.5 py-1 text-[13px] font-semibold text-ouro-texto underline",
          collapsed && "justify-center px-0 no-underline",
        )}
      >
        <span
          aria-hidden
          className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-sidebar bg-error"
        />
        {collapsed ? (
          <span className="sr-only">{texto}</span>
        ) : (
          <span className="min-w-0">{texto}</span>
        )}
      </Link>
    </div>
  );
}
