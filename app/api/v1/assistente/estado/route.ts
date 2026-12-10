/**
 * GET /api/v1/assistente/estado — o que o painel do Vix precisa para abrir:
 * se está ligado, o uso do mês contra o limite e se as ações estão ligadas.
 *
 * Nunca diz QUEM paga nem por que a instalação está desligada: para o usuário,
 * desligado é desligado.
 */
import { randomUUID } from "node:crypto";

import { ok } from "@/lib/api/wrappers";
import { lerAvisos } from "@/lib/assistente/avisos";
import { mensagensUsadasNoMes } from "@/lib/assistente/custo";
import { escritasDoVixLigadas, estadoDoVix } from "@/lib/assistente/disponibilidade";
import { lerCadastroDaEmpresa } from "@/lib/assistente/cadastro-da-empresa";
import { lerImplantacao } from "@/lib/assistente/implantacao";
import { lerProntoDaImplantacao } from "@/lib/assistente/pronto";
import { registrarAndamento } from "@/lib/onboarding/andamento";
import { configuracaoDaVoz } from "@/lib/assistente/voz/sintese";
import { requireRole } from "@/lib/auth/require-role";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;

  const admin = createAdminClient();
  const estado = await estadoDoVix(admin, authz.org.orgId);
  if (!estado.ligado) {
    return ok({ ligado: false, motivo: estado.motivo === "sem_acesso" ? "sem_acesso" : "desligado" }, { requestId });
  }
  // A implantação é assunto do administrador: é ele que monta a conta.
  const ehAdmin = authz.org.role === "admin";
  // Avisos de saúde (canal fora do ar, regra que falhou): de gerente para cima, como a tela de Execuções.
  const veAvisos = ehAdmin || authz.org.role === "manager";
  const [usadas, acoes, implantacao, conversas, avisos, cadastro] = await Promise.all([
    mensagensUsadasNoMes(admin, authz.org.orgId),
    escritasDoVixLigadas(admin),
    ehAdmin ? lerImplantacao(admin, authz.org.orgId).catch(() => null) : Promise.resolve(null),
    ehAdmin
      ? admin
          .from("assistente_conversas")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", authz.org.orgId)
          .eq("user_id", authz.user.id)
          .then((r) => (r.error ? null : (r.count ?? 0)))
      : Promise.resolve(null),
    veAvisos ? lerAvisos(admin, authz.org.orgId).catch(() => null) : Promise.resolve(null),
    ehAdmin ? lerCadastroDaEmpresa(admin, authz.org.orgId) : Promise.resolve(null),
  ]);
  // O Vix conduz a implantação e o guia de montagem não aparece com ele ligado:
  // fechar os passos obrigatórios É concluir o onboarding. Só o administrador
  // (quem monta a conta) carimba; o carimbo é idempotente e só a virada audita.
  // Os nomes reais do que ficou pronto: o painel mostra UMA vez, quando a implantação fecha.
  const pronto =
    ehAdmin && implantacao?.completa ? await lerProntoDaImplantacao(admin, authz.org.orgId).catch(() => null) : null;
  // Cada passo recém-feito deixa rastro (`onboarding.passo_feito`) e, com os
  // obrigatórios fechados, carimba `onboarded_at`. O layout do CRM faz o mesmo
  // com origem "tela", para quem monta tudo sem abrir este painel.
  if (ehAdmin && implantacao) {
    await registrarAndamento(admin, { orgId: authz.org.orgId, userId: authz.user.id, origem: "vix", implantacao });
  }
  return ok(
    {
      ligado: true,
      mensagens_no_mes: usadas,
      acoes_ligadas: acoes,
      // A voz natural (servidor) está configurada: o painel tenta ela antes da voz do navegador.
      voz_natural: configuracaoDaVoz().pronta,
      // Só o administrador: o painel abre sozinho, uma vez, quando a conta está nova.
      implantacao: implantacao
        ? {
            completa: implantacao.completa,
            feitos: implantacao.feitos,
            total: implantacao.total,
            passos: implantacao.passos,
            equipe_pronta: implantacao.equipePronta,
            pronto,
          }
        : null,
      primeira_vez: conversas === 0,
      // O que o administrador contou no cadastro: o painel não pergunta de novo o que ele já escreveu.
      empresa: cadastro ? { nome: cadastro.nome, o_que_faz: cadastro.oQueFaz } : null,
      avisos,
    },
    { requestId },
  );
}
