import { moduloLigado } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CabecalhoDaSubTela } from "@/components/settings/CabecalhoDaSubTela";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";
import { alineasDoArt15Visiveis, art15DoControlador } from "@/lib/legal/art15";
import { moedaServidaOu } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { Art15Form } from "./_art15";
import { CatalogoDaEmpresaForm } from "./_catalogo";
import { ZonaDePerigoDaOrganizacao } from "./_danger-zone";
import { InboxDaEmpresaForm } from "./_inbox";
import { TenantForm } from "./_form";
import { InterfaceDaEmpresaForm } from "./_interface";
import { PerfisDoTextoRetidoForm } from "./_permissoes";
import { perfisDoTextoRetido } from "@/lib/messaging/texto-retido";
import { camposDoNegocioDosFunis } from "@/lib/leads/compras-do-contato";
import { configDoVix } from "@/lib/assistente/custo";
import { empresaDeixouLigado } from "@/lib/assistente/disponibilidade";
import { pagadorDoVix } from "@/lib/assistente/provedor";
import { AssistenteDaEmpresa } from "./_assistente-vix";
import { capacidadesLigadas } from "@/lib/organizacao/capacidades";

export const dynamic = "force-dynamic";

interface OrgRow {
  display_name: string;
  legal_name: string;
  cnpj: string | null;
  country: string | null;
  timezone: string;
  locale: string;
  currency: string;
  media_retention_days: number;
  media_retention_enforced: boolean;
  dpo_email: string | null;
  privacy_policy_url: string | null;
  /** Portas escolhidas pela EMPRESA (issue #1341). Opaco aqui: quem lê é `lerInterface`. */
  interface_settings: unknown;
  /** `settings` inteiro é lido aqui; para o cliente vai SÓ o bloco `art15`. */
  settings: unknown;
}

export default async function TenantSettingsPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (!(user.is_platform_admin && !user.support) && ROLE_RANK[activeOrg.role] < ROLE_RANK.admin) {
    redirect("/403");
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .select(
      "display_name, legal_name, cnpj, country, timezone, locale, currency, media_retention_days, media_retention_enforced, dpo_email, privacy_policy_url, interface_settings, settings",
    )
    .eq("id", activeOrg.orgId)
    .maybeSingle();

  // Os campos do NEGÓCIO dos funis — a lista que a empresa escolhe para a linha
  // de "Últimas compras" (issue #3179). Leitura só de apresentação; a RLS decide
  // o que aparece. Vazia quando não há funil com campos.
  const { data: funis } = await supabase
    .from("crm_pipelines")
    .select("settings")
    .eq("organization_id", activeOrg.orgId);
  const camposDeCompra = camposDoNegocioDosFunis(funis ?? []);

  const row = (data ?? null) as OrgRow | null;

  // A chave do assistente por empresa só aparece quando ele está ligado na
  // instalação. Nunca lança: falha de leitura esconde o cartão, não a tela.
  let assistente: { ligadoNaEmpresa: boolean; temDireito: boolean } | null = null;
  try {
    if ((await pagadorDoVix()) !== "desligado") {
      const admin = createAdminClient();
      assistente = {
        ligadoNaEmpresa: await empresaDeixouLigado(admin, activeOrg.orgId),
        temDireito: (await configDoVix(admin, activeOrg.orgId)) !== null,
      };
    }
  } catch {
    assistente = null;
  }
  const ofereceAssistente = row && (await moduloLigado(createAdminClient(), "studio", activeOrg.orgId));
  const idioma = user.idioma;
  // O bloco lido pela MESMA função que o relatório lê (`art15DoControlador`):
  // o que a tela mostra é o que o PDF vai imprimir, inclusive o `null` de quem
  // deixou a alínea em branco.
  const alineas = row ? art15DoControlador(row.settings) : null;

  return (
    <div className="flex h-full flex-col gap-6 p-6">
      <CabecalhoDaSubTela titulo={traduzir("Organização", idioma)} idioma={idioma}>
        <p className="text-sm text-muted-foreground">
          {traduzir("Dados da empresa, retenção de mídia e encarregado de dados (DPO). Só administradores.", idioma)}
        </p>
      </CabecalhoDaSubTela>
      {/* Modelos prontos (D10): porta em Configurar › Empresa, sem item no menu. */}
      <Link
        href="/app/settings/tenant/modelos-prontos"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 hover:border-border-strong"
      >
        <span>
          <span className="block font-semibold">{traduzir("Modelos prontos", idioma)}</span>
          <span className="text-sm text-text-muted">{traduzir("Comece com tudo configurado para o seu tipo de negócio.", idioma)}</span>
        </span>
        <span className="text-sm font-medium text-accent">{traduzir("Ver os modelos", idioma)}</span>
      </Link>
      {row && (
        <TenantForm
          initial={{
            display_name: row.display_name,
            legal_name: row.legal_name,
            cnpj: row.cnpj,
            // `null` na coluna é Brasil (migration 0277): o seletor não tem
            // opção vazia, então o país padrão aparece EXPLÍCITO. Salvar sem
            // trocar nada grava `BR` onde estava `null` — mesmo país, mesma
            // lei, mesmo calendário; o que muda é a linha deixar de depender
            // do default implícito.
            country: row.country ?? "BR",
            timezone: row.timezone,
            // Uma etiqueta regional antiga ou desconhecida cai no padrão
            // servido em vez de quebrar a tela.
            locale: normalizarIdioma(row.locale),
            currency: moedaServidaOu(row.currency),
            media_retention_days: row.media_retention_days,
            media_retention_enforced: row.media_retention_enforced,
            dpo_email: row.dpo_email,
            privacy_policy_url: row.privacy_policy_url,
          }}
        />
      )}
      {row && alineas && alineasDoArt15Visiveis(row.country) && (
        <Art15Form
          pais={row.country}
          initial={{
            finalidades: alineas.finalidades ?? "",
            destinatarios: alineas.destinatarios ?? "",
            prazo_conservacao: alineas.prazo_conservacao ?? "",
          }}
        />
      )}
      {row && (
        <InterfaceDaEmpresaForm
          initial={row.interface_settings}
          role={activeOrg.role}
          camposDeCompra={camposDeCompra}
        />
      )}
      {/* ArvisX (12/12): o cartão do assistente do upstream (`./_assistente.tsx`) sai da tela; a chave
          dele virou "Ajudar nos editores de follow-up e automação" no cartão do Vix, abaixo. A regra e a
          rota seguem as mesmas. */}
      {row && <InboxDaEmpresaForm initial={row.interface_settings} />}
      {row && assistente && (
        <AssistenteDaEmpresa
          ligadoNaEmpresa={assistente.ligadoNaEmpresa}
          temDireito={assistente.temDireito}
          editores={
            ofereceAssistente
              ? {
                  organizacao: activeOrg.orgId,
                  habilitado: capacidadesLigadas(row.settings, ["studio"]).includes("assistente_do_crm"),
                }
              : undefined
          }
        />
      )}
      {/* Permissões (#4500): quem pode revelar o texto de uma mensagem que o
          contato apagou. Abre VAZIA — o admin marca e salva. */}
      {row && <PerfisDoTextoRetidoForm inicial={perfisDoTextoRetido(row.settings)} />}
      {row && (
        <CatalogoDaEmpresaForm
          inicial={{
            apresentacao: capacidadesLigadas(row.settings, []).includes("apresentacao_do_catalogo"),
            capacidade: capacidadesLigadas(row.settings, []).includes("capacidade_do_produto"),
          }}
        />
      )}
      {row && <ZonaDePerigoDaOrganizacao displayName={row.display_name} />}
    </div>
  );
}
