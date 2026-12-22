"use client";

/**
 * O cartão "Últimas compras" da ficha do contato (protótipo `#/contatos/c1`,
 * rodada de fidelidade de 22/12/2026): `K.list` com o troféu, o título do
 * negócio ganho, "Ganho em dd/mm/aaaa · valor" e a seta para o negócio.
 *
 * O dado é o MESMO da seção do painel do Inbox (`useUltimasCompras`, issue
 * #3179): negócios ganhos em todos os funis, com os campos que a organização
 * escolheu. Só o desenho é da ficha. Sem compra, o cartão diz isso em vez de
 * sumir (o protótipo mostra o cartão sempre).
 */
import { format } from "date-fns";
import Link from "next/link";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { useUltimasCompras } from "@/hooks/contacts/useUltimasCompras";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { formatCents, MOEDA_PADRAO } from "@/lib/money";
import { rotuloDaRecorrencia } from "@/lib/leads/valor-recorrente";

export function UltimasComprasDaFicha({ contactId }: { contactId: string }) {
  const t = useT();
  const localeDaData = useLocaleDeData();
  const q = useUltimasCompras(contactId);
  const compras = q.data ?? [];

  return (
    <CartaoDoKit titulo={t("Últimas compras")} data-testid="ultimas-compras-da-ficha">
      {q.isLoading ? null : q.isError ? (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-error-fg">{t("Não consegui ler as compras.")}</p>
          <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
            {t("Tentar de novo")}
          </Button>
        </div>
      ) : compras.length === 0 ? (
        <p className="text-sm text-text-subtle">{t("Nenhuma compra ainda.")}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {compras.map((compra) => {
            const moeda = compra.currency ?? MOEDA_PADRAO;
            const recorrente = rotuloDaRecorrencia(
              compra.recurring_value_cents,
              compra.recurring_period,
              moeda,
              { sufixo: t("/mês") },
            );
            const partes = [
              compra.closed_at
                ? t("Ganho em {data}").replace(
                    "{data}",
                    format(new Date(compra.closed_at), "dd/MM/yyyy", { locale: localeDaData }),
                  )
                : null,
              compra.value_cents != null ? formatCents(compra.value_cents, moeda) : null,
              recorrente ? `+ ${recorrente}` : null,
              ...compra.campos.map((campo) => `${campo.rotulo}: ${campo.valor}`),
            ].filter(Boolean);
            return (
              <li key={compra.id} data-testid={`compra-${compra.id}`}>
                <Link
                  href={`/app/leads/${compra.id}`}
                  data-testid={`compra-abrir-${compra.id}`}
                  className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 leading-[1.5] hover:bg-surface-elevated"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted">
                    <IconeDoMenu nome="trophy" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold [overflow-wrap:anywhere]">
                      {compra.title}
                    </span>
                    <span className="line-clamp-2 text-[13px] text-text-subtle">
                      {partes.join(" · ")}
                    </span>
                  </span>
                  <IconeDoMenu nome="right" pequeno className="text-text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </CartaoDoKit>
  );
}
