"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { useAdminInbox, type AdminConversationRow } from "@/hooks/useAdminInbox";
import { useAdminInboxRealtime } from "@/hooks/useAdminInboxRealtime";
import { BuscaDoAdmin } from "@/components/admin/kit-do-admin";
import { IconeDoAdmin } from "@/components/admin/IconeDoAdmin";
import { Chip } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";
import { CircleNotch } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { format, formatDistanceToNowStrict } from "date-fns";
import { useT } from "@/hooks/i18n/useT";

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setDebounced(value), delay);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [value, delay]);
  return debounced;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function relativeTime(iso: string | null, locale: Locale): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return format(d, "HH:mm");
  const diff = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
  if (diff < 7) return formatDistanceToNowStrict(d, { addSuffix: false, locale: locale });
  return format(d, "dd/MM");
}

function contactName(row: AdminConversationRow, t: (texto: string) => string): string {
  return row.contacts?.name?.trim() || row.contacts?.phone_number || t("Sem nome");
}

// ---------------------------------------------------------------------------
// Status filter options
// ---------------------------------------------------------------------------

const STATUS_OPTIONS = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Pendente" },
  { value: "open", label: "Aberto" },
  { value: "resolved", label: "Resolvido" },
] as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function InboxList() {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const router = useRouter();
  const params = useParams();
  const selectedId = params?.conversationId as string | undefined;

  const [rawSearch, setRawSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "open" | "resolved">("all");
  const [tenantFilter] = useState<string | undefined>(undefined);

  const debouncedSearch = useDebounced(rawSearch, 300);

  // Realtime: invalidates ["admin", "inbox"] on message INSERT
  useAdminInboxRealtime();

  const filters = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      status: statusFilter === "all" ? undefined : statusFilter,
      tenant_id: tenantFilter,
    }),
    [debouncedSearch, statusFilter, tenantFilter],
  );

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError } =
    useAdminInbox(filters);

  const rows = useMemo(
    () => data?.pages.flatMap((p) => p.data) ?? [],
    [data],
  );

  const handleSelect = useCallback(
    (id: string) => {
      router.push(`/admin/inbox/${id}`);
    },
    [router],
  );

  // `K.search` + `K.chips` + `K.list` do protótipo: busca cinza, os quatro
  // status em chips (um só ligado) e cada conversa numa linha com o nome, a
  // etiqueta da empresa, a prévia, a hora e a seta.
  return (
    <div className="flex flex-col gap-4">
      <BuscaDoAdmin
        rotulo={t("Buscar mensagem...")}
        exemplo={t("Buscar mensagem...")}
        valor={rawSearch}
        aoMudar={setRawSearch}
        className="flex-none basis-auto sm:max-w-[360px]"
      />
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label={t("Status")}>
        {STATUS_OPTIONS.map((opt) => (
          <Chip key={opt.value} ligado={statusFilter === opt.value} onClick={() => setStatusFilter(opt.value)}>
            {t(opt.label)}
          </Chip>
        ))}
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-8 text-muted-foreground">
          <CircleNotch size={20} className="animate-spin" aria-label={t("Carregando")} />
        </div>
      )}

      {isError && (
        <p className="p-4 text-center text-sm text-destructive">{t("Falha ao carregar conversas.")}</p>
      )}

      {!isLoading && rows.length === 0 && (
        <p className="p-4 text-center text-sm text-muted-foreground">{t("Nenhuma conversa encontrada.")}</p>
      )}

      {rows.length > 0 && (
        <ul className="mt-1 list-none">
          {rows.map((row) => {
            const isSelected = selectedId === row.id;
            const name = contactName(row, t);
            const org = row.organizations;
            const preview = row.last_message_preview?.trim() || t("Sem mensagens");
            const time = relativeTime(row.last_message_at, localeDaData);
            return (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(row.id)}
                  aria-current={isSelected ? "true" : undefined}
                  // O protótipo não mostra a contagem de não lidas na linha: ela
                  // fica na dica (desvio registrado no PLANO, 22/12/2026).
                  title={
                    (row.unread_count_for_assignee ?? 0) > 0
                      ? `${row.unread_count_for_assignee} ${t("não lidas")}`
                      : undefined
                  }
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 border-b border-border px-4 py-3 text-left hover:bg-surface-elevated",
                    isSelected && "bg-ouro-fundo",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-semibold">{name}</span>
                      {org ? (
                        <span
                          className="inline-flex h-6 shrink-0 items-center rounded-[5px] bg-surface-elevated px-2 text-xs font-semibold text-text-muted"
                          title={org.display_name}
                        >
                          {org.slug}
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-[13px] text-text-subtle">{preview}</span>
                  </span>
                  {time ? <span className="shrink-0 text-[13px] text-text-subtle">{time}</span> : null}
                  <IconeDoAdmin nome="right" pequeno className="shrink-0 text-text-muted" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {hasNextPage && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? t("Carregando…") : t("Carregar mais")}
          </Button>
        </div>
      )}
    </div>
  );
}
