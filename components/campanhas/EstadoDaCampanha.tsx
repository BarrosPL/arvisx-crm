"use client";
/**
 * O estado da campanha, em palavra — nunca só em cor (PRD §34).
 *
 * Nove estados são muitos para quem só quer saber "está indo?". Cada um traz
 * a bolinha da etiqueta + TEXTO (protótipo `#/campanhas`, `T(..., 1)`), e o texto é o que o operador diria, não o que o banco guarda:
 * `preparing` é "montando a lista", `ready` é "pronta para iniciar". Quem lê
 * "ready" numa tela em português precisa traduzir de cabeça, e quem tem daltonismo
 * não tem a cor para ajudar.
 */
import { Badge } from "@/components/ui/badge";
import { useT } from "@/hooks/i18n/useT";
import { BolinhaDaEtiqueta } from "@/components/ui/kit-do-prototipo";
import type { StatusDaCampanha } from "@/lib/campanhas/tipos";

type Variante = "default" | "neutral" | "success" | "warning" | "error" | "info";

const APARENCIA: Record<
  StatusDaCampanha,
  { rotulo: string; variante: Variante }
> = {
  draft: { rotulo: "Rascunho", variante: "neutral" },
  preparing: { rotulo: "Montando a lista", variante: "info" },
  ready: { rotulo: "Pronta para iniciar", variante: "info" },
  scheduled: { rotulo: "Agendada", variante: "info" },
  running: { rotulo: "Enviando", variante: "info" },
  paused: { rotulo: "Pausada", variante: "warning" },
  completed: { rotulo: "Concluída", variante: "success" },
  cancelled: { rotulo: "Cancelada", variante: "neutral" },
  failed: { rotulo: "Falhou", variante: "error" },
};

export function EstadoDaCampanha({ status }: { status: StatusDaCampanha }) {
  const t = useT();
  const a = APARENCIA[status];
  if (!a) return <Badge variant="neutral">{status}</Badge>;
  return (
    <Badge variant={a.variante}>
      <BolinhaDaEtiqueta />
      {t(a.rotulo)}
    </Badge>
  );
}

/** A mesma palavra, sem badge — para título de página e texto corrido. */
export function rotuloDoEstado(status: StatusDaCampanha): string {
  return APARENCIA[status]?.rotulo ?? status;
}
