"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { IconeDoAdmin } from "@/components/admin/IconeDoAdmin";
import { useT } from "@/hooks/i18n/useT";
import type { AdminTenantRow } from "@/hooks/useAdminTenants";
import { SuspendDialog } from "./SuspendDialog";
import { ReactivateDialog } from "./ReactivateDialog";
import { EditTenantDialog } from "./EditTenantDialog";
import { useTenantDetail } from "@/hooks/useTenantDetail";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TenantRowActionsProps {
  row: AdminTenantRow;
}

// ---------------------------------------------------------------------------
// Componente
// ---------------------------------------------------------------------------

/**
 * Os três atalhos da linha da listagem (#2778) — um clique, sem abrir o tenant.
 *
 * A assimetria é de PROPÓSITO, não de implementação:
 *
 *  - **Acompanhar** e **Editar** são leituras/formulários que não cabem numa
 *    linha, então NAVEGAM (`Link`, com `href` conferível) — a saúde fica em
 *    `/health` e a edição na própria ficha do tenant.
 *  - **Suspender/Reativar** é a suspensão ADMINISTRATIVA, reversível, então
 *    acontece AQUI, com diálogo de confirmação mostrando o `display_name` e sem
 *    navegar: a posição na lista é preservada.
 *
 * O terceiro botão LÊ o `status` que a linha já traz — é o defeito que a issue
 * aponta como "o único risco real". `suspended` vira **Reativar** — exceto a
 * suspensão por falta de pagamento (`suspended_kind === "cobranca"`), que a
 * rota `/reactivate` recusa com 409: ali o atalho leva à ficha, onde o card
 * Cobrança dá prazo ou torna isenta (a mesma regra de `TenantActions`).
 * `redacted` não mostra nenhum dos três — um tenant anonimizado não tem dados
 * para editar nem organização para acompanhar —; a porta para a ficha é o
 * nome na linha (o `.row-link` do protótipo).
 *
 * Guard de permissão NÃO é daqui: toda a tela já roda sob `requirePlatformAdmin`.
 */
export function TenantRowActions({ row }: TenantRowActionsProps) {
  const t = useT();
  const [dialogo, setDialogo] = useState<null | "suspender" | "reativar" | "editar">(null);

  // Depois dos hooks, sempre: a regra do React não muda porque a linha não
  // tenha ações a oferecer.
  // Redigido: o protótipo não mostra ação nenhuma; o nome da linha abre a ficha.
  if (row.status === "redacted") return null;

  const nome = row.display_name;
  const suspenso = row.status === "suspended";
  const porCobranca = suspenso && row.suspended_kind === "cobranca";
  // Chaves com `{nome}` (o padrão do repo: `t()` traduz, `.replace()` cola o
  // dado) — o rótulo precisa dizer QUEM, numa lista de 30 linhas iguais.
  const saude = t("Acompanhar a saúde de {nome}").replace("{nome}", nome);
  const edicao = t("Editar os dados de {nome}").replace("{nome}", nome);
  // Mesmo espaço na linha, rótulo que muda com o estado: suspender um tenant já
  // suspenso (ou reativar um ativo) é o defeito que esta linha existe para
  // impedir. "Reativar" é chave solta, do dicionário, e devolve "Reativar X".
  const ciclo = suspenso
    ? `${t("Reativar")} ${nome}`
    : t("Suspender {nome}").replace("{nome}", nome);

  return (
    <>
      {/* `.adm-acts` do protótipo: "Ver", saúde, editar e suspender/reativar. */}
      <div className="flex flex-nowrap items-center justify-end gap-0.5" role="group" aria-label={t("Ações")}>
        <Button variant="ghost" size="sm" className="lg:h-8" asChild>
          <Link href={`/admin/tenants/${row.id}`}>{t("Ver")}</Link>
        </Button>

        <Button variant="ghost" size="icon" className="size-8 lg:size-8" asChild>
          <Link
            href={`/admin/tenants/${row.id}/health`}
            title={saude}
            aria-label={saude}
          >
            <IconeDoAdmin nome="pulse" pequeno />
          </Link>
        </Button>

        {/* O lápis abre "Editar dados" sobre a lista, como o protótipo
            (`tenant-editar`): o MESMO diálogo da ficha do tenant. */}
        <Button
          variant="ghost"
          size="icon"
          className="size-8 lg:size-8"
          title={edicao}
          aria-label={edicao}
          onClick={() => setDialogo("editar")}
        >
          <IconeDoAdmin nome="edit" pequeno />
        </Button>

        {porCobranca ? (
          <Button variant="ghost" size="icon" className="size-8 lg:size-8" asChild>
            <Link
              href={`/admin/tenants/${row.id}`}
              title={`${t("Suspensa por falta de pagamento")} — ${nome}`}
              aria-label={`${t("Suspensa por falta de pagamento")} — ${nome}`}
            >
              <IconeDoAdmin nome="card" pequeno />
            </Link>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="size-8 lg:size-8"
            title={ciclo}
            aria-label={ciclo}
            onClick={() => setDialogo(suspenso ? "reativar" : "suspender")}
          >
            <IconeDoAdmin nome={suspenso ? "play" : "pause"} pequeno />
          </Button>
        )}
      </div>

      {/* O MESMO diálogo da ficha do tenant, sem formulário novo: a lista já é
          invalidada pelos hooks de suspensão/reativação. Montado só quando
          aberto — trinta linhas × dois diálogos montados seria sessenta
          mutações de react-query vivendo em toda carga da listagem, e os dois
          hooks exigem o QueryClient do provedor. */}
      {dialogo === "editar" && <EditarTenantDaLista id={row.id} aoFechar={() => setDialogo(null)} />}
      {dialogo === "suspender" && (
        <SuspendDialog
          open
          onClose={() => setDialogo(null)}
          organizationId={row.id}
          displayName={nome}
        />
      )}
      {dialogo === "reativar" && (
        <ReactivateDialog
          open
          onClose={() => setDialogo(null)}
          organizationId={row.id}
          displayName={nome}
        />
      )}
    </>
  );
}

/**
 * A linha da lista não traz a organização inteira; o diálogo pede a ficha do
 * tenant (a mesma consulta da página de detalhe) e só abre quando ela chega.
 */
function EditarTenantDaLista({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const { data } = useTenantDetail(id);
  const organizacao = data?.data.organization;
  if (!organizacao) return null;
  return <EditTenantDialog open onClose={aoFechar} organization={organizacao} />;
}
