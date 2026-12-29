"use client";
/**
 * O CLIENTE E O NEGÓCIO do "Novo lançamento".
 *
 * A rota (`POST /api/v1/financeiro/lancamentos`) já aceitava `contact_id` e
 * `crm_lead_id` desde a 9850, e a ficha do contato e a do negócio já mostravam
 * o bloco "Financeiro" — mas o diálogo não tinha onde escolher, e todo
 * lançamento feito pela tela nascia solto. Este campo é só a escolha: a regra
 * (vínculo da mesma organização, o contato herdado do negócio) continua na rota
 * e no banco.
 *
 * Nada aqui é rota nova: a busca é a da lista de contatos
 * (`GET /api/v1/contacts?search=`), e os negócios do cliente vêm do mesmo resumo
 * que o painel do Inbox lê (`GET /api/v1/contacts/{id}/crm-summary`).
 */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { VinculoFinanceiro } from "@/lib/financeiro/resumo-do-vinculo";
import type { Contact } from "@/lib/types/contacts";

/** Quantos resultados cabem sem a lista virar rolagem dentro do diálogo. */
const RESULTADOS_NA_TELA = 6;

/** O que o resumo do contato devolve de cada negócio — só o que a escolha mostra. */
type NegocioDoResumo = {
  id: string;
  title: string | null;
  status: string | null;
  crm_pipelines?: { name?: string | null } | null;
  crm_stages?: { name?: string | null } | null;
};

/** O contato escolhido: o suficiente para mostrar quem é. */
export type ContatoEscolhido = Pick<Contact, "id" | "name" | "display_name" | "phone_number">;

export function VinculoDoLancamento({
  contato,
  negocioId,
  onContato,
  onNegocio,
  classeDoCampo,
  classeDoRotulo,
  prefixo = "lancamento",
}: {
  contato: ContatoEscolhido | null;
  negocioId: string;
  onContato: (contato: ContatoEscolhido | null) => void;
  onNegocio: (negocioId: string) => void;
  classeDoCampo: string;
  classeDoRotulo: string;
  /**
   * O começo dos `id`/`data-testid` dos campos. O diálogo usa "lancamento"; o
   * filtro de A receber/A pagar, "filtro" — os dois podem estar na tela juntos.
   */
  prefixo?: string;
}) {
  const t = useT();
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");

  // Sem a espera, cada tecla vira uma consulta à API.
  useEffect(() => {
    const id = setTimeout(() => setBusca(termo.trim()), 250);
    return () => clearTimeout(id);
  }, [termo]);

  const lista = useContactList({ search: busca, limit: RESULTADOS_NA_TELA });
  const achados =
    busca === "" || contato
      ? []
      : (lista.data?.pages.flatMap((p) => p.data) ?? [])
          .filter((c) => !c.is_anonymized)
          .slice(0, RESULTADOS_NA_TELA);

  const negocios = useQuery({
    queryKey: ["contacts", contato?.id, "crm-summary"],
    enabled: Boolean(contato),
    queryFn: async () =>
      (
        await apiClient.get<{ data: { leads?: NegocioDoResumo[] } }>(
          `/api/v1/contacts/${contato!.id}/crm-summary`,
        )
      ).data.leads ?? [],
  });

  const rotuloDoNegocio = (n: NegocioDoResumo) =>
    [n.title?.trim() || t("Negócio sem título"), n.crm_pipelines?.name, n.crm_stages?.name]
      .filter(Boolean)
      .join(" · ");

  return (
    <>
      <div className={`${classeDoRotulo} sm:col-span-2`}>
        <label htmlFor={`${prefixo}-cliente-busca`}>{t("Cliente")}</label>
        {contato ? (
          <div
            className="flex min-h-10 items-center justify-between gap-2 rounded-sm border border-border-control bg-surface px-3 py-1.5 font-normal"
            data-testid={`${prefixo}-cliente-escolhido`}
          >
            <span className="min-w-0">
              <span className="block truncate text-sm text-text">{rotuloDoContato(contato, t)}</span>
              {contato.phone_number ? (
                <span className="block truncate text-xs text-text-muted">{phoneForDisplay(contato.phone_number)}</span>
              ) : null}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                onContato(null);
                onNegocio("");
              }}
              data-testid={`${prefixo}-trocar-cliente`}
            >
              {t("Trocar")}
            </Button>
          </div>
        ) : (
          <>
            <input
              id={`${prefixo}-cliente-busca`}
              value={termo}
              placeholder={t("Procure pelo nome ou telefone")}
              data-testid={`${prefixo}-cliente-busca`}
              onChange={(e) => setTermo(e.target.value)}
              className={`${classeDoCampo} font-normal`}
              autoComplete="off"
            />
            {achados.length > 0 ? (
              <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-sm border border-border font-normal">
                {achados.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full flex-col items-start justify-center px-3 py-1.5 text-left hover:bg-surface-elevated"
                      onClick={() => {
                        onContato(c);
                        onNegocio("");
                        setTermo("");
                      }}
                      data-testid={`${prefixo}-cliente-${c.id}`}
                    >
                      <span className="text-sm text-text">{rotuloDoContato(c, t)}</span>
                      {c.phone_number ? (
                        <span className="text-xs text-text-muted">{phoneForDisplay(c.phone_number)}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {busca !== "" && achados.length === 0 && !lista.isLoading ? (
              <span className="text-xs font-normal text-text-muted">{t("Nenhum contato com esse nome ou telefone.")}</span>
            ) : null}
          </>
        )}
      </div>

      <label className={`${classeDoRotulo} sm:col-span-2`}>
        {t("Negócio")}
        <select
          value={negocioId}
          disabled={!contato}
          data-testid={`${prefixo}-negocio`}
          onChange={(e) => onNegocio(e.target.value)}
          className={`${classeDoCampo} font-normal disabled:opacity-60`}
        >
          <option value="">{contato ? t("Sem negócio") : t("Escolha o cliente primeiro")}</option>
          {(negocios.data ?? []).map((n) => (
            <option key={n.id} value={n.id}>
              {rotuloDoNegocio(n)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/**
 * O vínculo da URL (`?contact_id=` ou `?crm_lead_id=`) vira a escolha inicial:
 * quem abre o Faturamento filtrado por um cliente e lança espera que o
 * lançamento seja DELE — antes ele nascia solto e não aparecia na lista que a
 * tela estava mostrando.
 */
export function useVinculoInicial(vinculo: VinculoFinanceiro | null, ativo: boolean) {
  const negocioId = vinculo && "crm_lead_id" in vinculo ? vinculo.crm_lead_id : null;
  const negocio = useQuery({
    queryKey: ["leads", negocioId, "para-o-lancamento"],
    enabled: ativo && negocioId !== null,
    queryFn: async () =>
      (await apiClient.get<{ data: { id: string; contact_id: string | null } }>(`/api/v1/leads/${negocioId}`)).data,
  });
  const contatoId =
    vinculo && "contact_id" in vinculo ? vinculo.contact_id : (negocio.data?.contact_id ?? null);
  const contato = useQuery({
    queryKey: ["contacts", contatoId, "para-o-lancamento"],
    enabled: ativo && contatoId !== null,
    queryFn: async () => (await apiClient.get<{ data: ContatoEscolhido }>(`/api/v1/contacts/${contatoId}`)).data,
  });
  return { contato: contato.data ?? null, negocioId: negocioId ?? "" };
}
