import type { Metadata } from "next";
import { CartaoDeRecados } from "@/components/recados/CartaoDeRecados";
import { HubDasConfiguracoes } from "@/components/settings/HubDasConfiguracoes";
import { AvisoSemOrganizacao } from "@/components/shell/AvisoSemOrganizacao";
import { secoesDasConfiguracoes } from "@/components/settings/secoes-das-configuracoes";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { podeVerRecados } from "@/lib/recados/quem-ve";
import { createAdminClient } from "@/lib/supabase/admin";
import { atualizacaoPelaTelaLigada } from "@/lib/system/atualizacao-pela-tela";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Configurações" };

/**
 * Hub de Organização.
 *
 * A lista de cards que vivia aqui era uma segunda navegação escrita à mão, e
 * divergia do sidebar — Funis, Conexões e Audit Log apareciam como se fossem
 * configuração, quando são CRM, Canais e Análise. Agora o conteúdo vem do
 * registro, e o que sobra aqui é o que de fato é organização: sua conta, sua
 * empresa, e quem tem acesso ao quê.
 *
 * O card-ponte para "Canal oficial (Meta) e templates" que a `main` manteve
 * aqui NÃO foi perdido no merge — ele foi promovido. A ponte existia porque
 * conectar canal tinha duas respostas dependendo do WhatsApp, e quem já sabia
 * procurar em Configurações precisava continuar achando. Com o registro, o
 * grupo CANAIS fica visível no sidebar para todo admin e o ⌘K acha "canal
 * oficial" por nome — a pergunta passa a ter um lugar só, que é o que a ponte
 * tentava ensinar apontando para outro.
 *
 * Desenho "Órbita" (2ª passada): um cartão por grupo com a lista das telas,
 * como `#/configuracoes` do protótipo. A lista é a mesma do menu lateral das
 * subtelas (`secoesDasConfiguracoes`). "Organizações clientes", que só a
 * agência vê, entrou no fim do grupo Empresa, onde o protótipo a põe, em vez
 * do cartão solto acima do índice.
 */
export default async function SettingsHubPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const admin = createAdminClient();

  const ligados = await modulosLigados(admin, activeOrg?.orgId);
  const agencia = Boolean(
    ligados.includes("agencias") &&
      activeOrg &&
      !user.support &&
      (user.agency_org_ids ?? []).includes(activeOrg.orgId),
  );
  const secoes = secoesDasConfiguracoes(
    user.is_platform_admin && !user.support,
    activeOrg?.role ?? null,
    activeOrg?.interface_settings,
    // A porta do banco externo mora neste hub, e só existe com o módulo ligado.
    ligados,
    // Modelos de proposta moram neste hub, e só existem com a capacidade ligada.
    activeOrg ? await capacidadesDaOrganizacao(admin, activeOrg.orgId) : [],
    agencia,
    Boolean(user.is_platform_admin && !user.support && atualizacaoPelaTelaLigada()),
  );
  const hub = (
    <HubDasConfiguracoes
      secoes={secoes}
      nomeDaEmpresa={activeOrg?.name ?? null}
      // Sem organização nenhuma seção sobra: o aviso é a porta para
      // `/get-started` que o NavHub do upstream mostra (#6449).
      avisoSemOrganizacao={
        activeOrg ? null : (
          <AvisoSemOrganizacao
            idioma={user.idioma}
            podeEscolherOrg={user.is_platform_admin && !user.support}
            className="flex flex-col items-start gap-3 text-sm text-muted-foreground"
          />
        )
      }
    />
  );
  // Recados (upstream): fora do catálogo — quem vê é o dono da instalação, não um
  // papel na organização (`podeVerRecados`). Sem a chave pública do canal, ninguém vê.
  const recados = podeVerRecados(user);
  if (!recados) return hub;
  return (
    <div className="grid content-start gap-4 lg:gap-6">
      {hub}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="recados-no-hub">
        <CartaoDeRecados idioma={user.idioma} />
      </div>
    </div>
  );
}
