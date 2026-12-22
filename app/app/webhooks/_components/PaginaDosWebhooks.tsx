import { redirect } from "next/navigation";

import { CabecalhoDaTela } from "@/components/operacao/kit";
import { AbasDasAutomacoes } from "@/components/operacao/AbasDasAutomacoes";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { WebhooksClient, type AbaDosWebhooks } from "./WebhooksClient";

const ABAS: ReadonlyArray<AbaDosWebhooks> = ["receber", "leads", "automacoes", "atividade"];

/**
 * A tela dos Webhooks (Receber dados · Leads recebidos · Automações ·
 * Atividade). Mora na área Automações do protótipo: `/app/automacoes` abre
 * na aba Automações e `/app/automacoes/webhooks` em Receber dados (ou na aba
 * pedida por `?aba=`). O endereço antigo `/app/webhooks` redireciona para cá.
 */
export async function PaginaDosWebhooks({ aba }: { aba?: string }) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const canManage = !!activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;
  if (!canManage) redirect("/app/inbox");
  const idioma = user.idioma;
  const abaAtual = ABAS.find((a) => a === aba);

  return (
    <div className="flex h-full flex-col gap-6">
      <CabecalhoDaTela
        titulo="Webhooks"
        subtitulo={traduzir(
          "Receba contatos de fora (landing pages, formulários) e crie automações que agem sozinhas.",
          idioma,
        )}
        acoes={<BotaoConfigurarDaArea area="automacoes" />}
      />
      <AbasDasAutomacoes />
      <WebhooksClient aba={abaAtual} />
    </div>
  );
}
