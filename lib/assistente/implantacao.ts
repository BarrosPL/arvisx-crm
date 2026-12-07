/**
 * A IMPLANTAÇÃO DA CONTA: o que a empresa já montou no CRM e o que falta.
 *
 * É a base do acompanhamento do Vix nos primeiros dias: em vez de o cliente
 * escolher um "modo", o servidor lê o estado real da conta e entrega ao Vix,
 * como DADO, o que já está pronto. O Vix conduz a pessoa pelo próximo passo.
 *
 * Só leitura e só CONTAGEM (nenhum conteúdo de contato, conversa ou agente sai
 * daqui), sempre filtrada pela organização. Nenhum passo grava nada. Falha de leitura de um passo não
 * derruba os outros: o passo vira "desconhecido" e o Vix não afirma nada sobre
 * ele.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { listarConexoesCaidas } from "@/lib/channels/health";

import {
  PASSOS_DA_IMPLANTACAO,
  passoEhOpcional,
  ROTULO_DO_PASSO,
  type PassoDaImplantacao,
  type SituacaoDoPasso,
} from "./passos";

export { PASSOS_DA_IMPLANTACAO, ROTULO_DO_PASSO, type PassoDaImplantacao, type SituacaoDoPasso };

export interface Implantacao {
  passos: { passo: PassoDaImplantacao; situacao: SituacaoDoPasso }[];
  /** Todos os passos obrigatórios conhecidos estão feitos. */
  completa: boolean;
  /** Passos OBRIGATÓRIOS feitos: é o "2 de 3" do anel e da lista. */
  feitos: number;
  /** Quantos passos obrigatórios existem. Os opcionais aparecem na lista, fora da conta. */
  total: number;
  /**
   * A Equipe pronta instalada e em que modo. Em "ensaio" os agentes já têm versão
   * publicada, mas só os telefones de teste falam com eles: o passo "publicar" só
   * termina quando a equipe é ativada para todos. `null` = não instalada (ou ilegível).
   */
  equipePronta: "ensaio" | "ativo" | null;
}

async function contar(consulta: PromiseLike<{ count: number | null; error: unknown }>): Promise<number | null> {
  try {
    const { count, error } = await consulta;
    return error ? null : (count ?? 0);
  } catch {
    return null;
  }
}

const situacao = (n: number | null): SituacaoDoPasso => (n === null ? "desconhecido" : n > 0 ? "feito" : "pendente");

export async function lerImplantacao(db: SupabaseClient, orgId: string): Promise<Implantacao> {
  const [canaisTotal, caidas, agentes, publicados, conhecimento, contatos, equipe, perfil] = await Promise.all([
    contar(
      db
        .from("channel_sessions")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .is("archived_at", null),
    ),
    listarConexoesCaidas(db, orgId)
      .then((l) => l.length)
      .catch(() => null),
    contar(
      db
        .from("ai_agents")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .is("archived_at", null),
    ),
    contar(
      db
        .from("ai_agents")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .is("archived_at", null)
        .not("published_version_id", "is", null),
    ),
    contar(
      db
        .from("ai_knowledge_sources")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("is_active", true),
    ),
    contar(db.from("contacts").select("id", { count: "exact", head: true }).eq("organization_id", orgId)),
    contar(
      db
        .from("user_organizations")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .is("revoked_at", null),
    ),
    Promise.resolve(
      db.from("equipe_pronta_perfis").select("modo, instalado_em").eq("organization_id", orgId).maybeSingle(),
    )
      .then((r) => (r.error ? null : ((r.data as { modo?: string; instalado_em?: string | null } | null) ?? null)))
      .catch(() => null),
  ]);
  const equipePronta: Implantacao["equipePronta"] =
    perfil?.instalado_em && (perfil.modo === "ensaio" || perfil.modo === "ativo") ? perfil.modo : null;

  const conectados = canaisTotal === null || caidas === null ? null : Math.max(0, canaisTotal - caidas);
  const situacoes: Record<PassoDaImplantacao, SituacaoDoPasso> = {
    canal: situacao(conectados),
    agente: situacao(agentes),
    // Equipe em ensaio: publicada, mas sem atender cliente nenhum. Ainda falta ativar.
    agente_publicado: equipePronta === "ensaio" && publicados !== null ? "pendente" : situacao(publicados),
    conhecimento: situacao(conhecimento),
    contatos: situacao(contatos),
    // A pessoa que criou a conta já é um membro: "equipe" só conta com mais de um.
    equipe: equipe === null ? "desconhecido" : equipe > 1 ? "feito" : "pendente",
  };
  const passos = PASSOS_DA_IMPLANTACAO.map((passo) => ({ passo, situacao: situacoes[passo] }));
  // A conta é só dos obrigatórios: "3 de 6" com dois opcionais pendentes parecia
  // que a conta nunca ficava pronta, e o anel não fechava nunca para quem trabalha sozinho.
  const obrigatorios = passos.filter((p) => !passoEhOpcional(p.passo));
  const feitos = obrigatorios.filter((p) => p.situacao === "feito").length;
  return {
    passos,
    feitos,
    total: obrigatorios.length,
    equipePronta,
    // Opcional pendente não segura o "pronto" (ver PASSOS_OPCIONAIS).
    completa: passos.every((p) => p.situacao !== "pendente" || passoEhOpcional(p.passo)),
  };
}

/** O bloco do prompt: o que está pronto e o que falta, em palavras da pessoa. */
export function descreverImplantacao(i: Implantacao): string {
  const linha = (p: Implantacao["passos"][number]) =>
    `- ${ROTULO_DO_PASSO[p.passo]}: ${p.situacao === "feito" ? "pronto" : p.situacao === "pendente" ? (passoEhOpcional(p.passo) ? "falta (opcional: ofereça, sem insistir)" : "FALTA") : "não consegui conferir"}`;
  return i.passos.map(linha).join("\n");
}
