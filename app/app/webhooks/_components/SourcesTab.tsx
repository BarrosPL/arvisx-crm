"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import * as React from "react";
import { formatDistanceToNowStrict } from "date-fns";

import { Badge } from "@/components/ui/badge";
import { BolinhaDaEtiqueta } from "@/components/ui/kit-do-prototipo";
import { Button } from "@/components/ui/button";
import { CartaoDoKit, GradeDeItens, ItemDaGrade } from "@/components/operacao/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { LinkIcon, Plus } from "@/lib/ui/icons";
import { SeloDeAutoria } from "@/components/operacao/SeloDeAutoria";
import { useWebhookSources, type WebhookSourceRow } from "@/hooks/webhooks/useWebhookSources";
import { CreateSourceDialog } from "./CreateSourceDialog";
import { SourceDetail } from "./SourceDetail";
import { useT } from "@/hooks/i18n/useT";

function lastReceivedLabel(iso: string | null, t: (texto: string) => string, locale: Locale): string {
  if (!iso) return t("nunca recebeu");
  return `${t("último recebimento")} ${formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: locale })}`;
}

export function SourcesTab() {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const { data, isLoading } = useWebhookSources();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<WebhookSourceRow | null>(null);

  const sources = data?.data ?? [];

  if (isLoading) {
    return (
      <div className="space-y-4 pt-4" aria-busy="true">
        <Skeleton className="ml-auto h-10 w-32" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      </div>
    );
  }

  if (sources.length === 0) {
    // O vazio do protótipo `#/webhooks`: um cartão com o passo a passo e a
    // ação principal, alinhado à esquerda como os outros cartões.
    return (
      <div className="pt-4">
        <CartaoDoKit titulo={t("Conecte sua landing page em 2 minutos")}>
          <div className="grid gap-4">
            <ol className="grid gap-1 text-[13px]">
              <li>{t("1. Crie uma fonte e diga em qual funil o contato entra.")}</li>
              <li>{t("2. Copie o endereço ou o formulário pronto.")}</li>
              <li>{t("3. Cole no seu site — cada envio vira um lead aqui dentro.")}</li>
            </ol>
            <div>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus /> {t("Criar primeira fonte")}
              </Button>
            </div>
          </div>
        </CartaoDoKit>
        <CreateSourceDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onCreated={setSelected}
        />
        {selected ? (
          <SourceDetail source={selected} open={!!selected} onOpenChange={() => setSelected(null)} />
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex sm:justify-end">
        <Button onClick={() => setCreateOpen(true)} className="w-full sm:w-auto">
          <Plus /> {t("Nova fonte")}
        </Button>
      </div>
      {/* `.kgrid` do protótipo: cada fonte é um `.kitem` — ícone, nome (que
          abre o detalhe), último recebimento, a etiqueta de estado e, no
          rodapé, quem mexeu por último. `minmax(min(300px,100%),1fr)` mantém o
          `truncate` agindo e o celular sem rolagem lateral. */}
      <GradeDeItens min={300}>
        {sources.map((s) => (
          <ItemDaGrade
            key={s.id}
            className="cursor-pointer transition-colors hover:border-border-strong"
            onClick={() => setSelected(s)}
            icone={<LinkIcon />}
            titulo={
              <button
                type="button"
                className="text-left hover:underline"
                onClick={(evento) => {
                  evento.stopPropagation();
                  setSelected(s);
                }}
              >
                {s.name}
              </button>
            }
            subtitulo={lastReceivedLabel(s.last_received_at, t, localeDaData)}
            etiquetas={
              <Badge variant={s.is_active ? "success" : "neutral"}>
                <BolinhaDaEtiqueta />
                {s.is_active ? t("Ativa") : t("Pausada")}
              </Badge>
            }
            // Desligada, ela para de receber contatos e ninguém do outro lado
            // é avisado — então quem a desligou entra na leitura do card.
            meta={
              s.last_change_actor_kind ? (
                <SeloDeAutoria kind={s.last_change_actor_kind} em={s.last_change_at} />
              ) : undefined
            }
          />
        ))}
      </GradeDeItens>

      <CreateSourceDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={setSelected} />
      {selected ? (
        <SourceDetail source={selected} open={!!selected} onOpenChange={() => setSelected(null)} />
      ) : null}
    </div>
  );
}
