/**
 * O VIX MONTA O FUNIL PELA CONVERSA: `funil_montar`.
 *
 * Toda empresa nasce com o funil de e-commerce que o gatilho semeia ("Carrinho
 * abandonado", "Em separação"...). O wizard tinha um passo para trocá-lo pelo
 * funil do negócio, e a implantação do Vix o tinha perdido (Etapa 2 do
 * onboarding, 08/12/2026). Aqui o Vix propõe as etapas pelo que a pessoa contou;
 * o cartão mostra o funil inteiro e só o clique grava, pela MESMA gravação do
 * wizard (`lib/onboarding/aplicar-quadro.ts` → `fn_aplicar_quadro_do_onboarding`),
 * com as mesmas recusas: funil com negócios dentro ou etapa usada por integração
 * não é trocado.
 *
 * "O funil que já tenho está bom" também passa por aqui: a pessoa confirma as
 * etapas atuais no cartão, e o passo `funil` da implantação fica feito.
 *
 * Papel `admin`, como o passo do wizard (só quem administra monta a empresa).
 */
import { z } from "zod";

import { LEAD_STAGES } from "@/lib/agent-engine/agent/lead-state";
import { idDaEtapa } from "@/lib/assistente/cartao-do-funil";
import { audit } from "@/lib/audit";
import { traduzir } from "@/lib/i18n/dicionario";
import {
  carregarQuadroAtual,
  gravarQuadroAprovado,
  type QuadroAtual,
  type ResultadoDaGravacao,
} from "@/lib/onboarding/aplicar-quadro";
import {
  MAX_ETAPAS,
  MIN_ETAPAS,
  normalizarProposta,
  validarProposta,
  type PropostaDeFunil,
} from "@/lib/onboarding/proposta-de-funil";
import { createAdminClient } from "@/lib/supabase/admin";

import { capacidade, type Capacidade, type RascunhoDoCartao } from "../tipos";

export const TESTE_DO_FUNIL = "tests/unit/assistente-funil-montar.test.ts";

const entradaDoFunil = z.object({
  /** O nome do quadro, na palavra da empresa ("Pacientes", "Imóveis", "Vendas"). */
  nome: z.string().trim().min(1).max(60),
  etapas: z
    .array(
      z.object({
        nome: z.string().trim().min(1).max(40),
        /**
         * Quando o agente de IA move o cliente para cá. `won` = fechou, `lost` = não
         * fechou; sem passo = coluna que só pessoas movem.
         */
        passo: z.enum(LEAD_STAGES).nullable().optional(),
      }),
    )
    .min(MIN_ETAPAS)
    .max(MAX_ETAPAS),
});

type EntradaDoFunil = z.infer<typeof entradaDoFunil>;

/** A proposta como a gravação do wizard a recebe, já normalizada. */
export function propostaDaConversa(e: EntradaDoFunil): PropostaDeFunil {
  return normalizarProposta({ nome: e.nome, etapas: e.etapas.map((x) => ({ nome: x.nome, passo: x.passo ?? null })) });
}

export function resumoDoFunil(p: PropostaDeFunil, atual: QuadroAtual | null, t: (s: string) => string): string {
  const linhas = [
    `${t("Montar o funil")} “${p.nome}” ${t("com estas etapas, nesta ordem")}:`,
    ...p.etapas.map((e, i) => {
      const marca = e.passo === "won" ? ` (${t("fechou")})` : e.passo === "lost" ? ` (${t("não fechou")})` : "";
      return `${i + 1}. ${e.nome}${marca}`;
    }),
  ];
  if (atual && atual.colunas.length > 0) {
    linhas.push(`${t("Substitui as etapas de hoje")} (${atual.colunas.join(", ")}).`);
  }
  linhas.push(t("Se o funil já tiver clientes dentro, nada é trocado e você ajusta as etapas pela tela."));
  return linhas.join("\n");
}

interface Dependencias {
  atual: (orgId: string) => Promise<QuadroAtual | null>;
  gravar: (orgId: string, proposta: PropostaDeFunil) => Promise<ResultadoDaGravacao>;
}

const dependenciasDeProducao: Dependencias = {
  atual: (orgId) => carregarQuadroAtual(createAdminClient(), orgId),
  gravar: (orgId, proposta) => gravarQuadroAprovado(createAdminClient(), { orgId, proposta, origem: "vix" }),
};

let dependencias: Dependencias = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDoFunil(d: Partial<Dependencias> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

const funilMontar = capacidade({
  nome: "funil_montar",
  descricao:
    "Propõe MONTAR o funil de vendas da empresa (as etapas do quadro de CRM por onde o cliente passa, do primeiro contato à venda), trocando as etapas de exemplo com que toda conta nasce. Use na implantação, depois de entender como a empresa vende, ou quando a pessoa pedir para arrumar o funil. Proponha de 4 a 8 etapas com o vocabulário do negócio dela (ex.: numa clínica, 'Novo contato', 'Avaliação agendada', 'Em tratamento'...). Toda proposta tem UMA etapa com passo 'won' (fechou) e UMA com passo 'lost' (não fechou); as do meio podem ter o passo em que o agente de IA move o cliente ('new', 'contacted', 'qualifying', 'qualified', 'negotiating') ou nenhum. Se a pessoa disser que o funil de hoje já está bom, chame com as etapas atuais para ela confirmar. Nada muda até a pessoa confirmar no cartão; se o funil já tiver clientes dentro, nada é trocado e o cartão avisa.",
  nivel: "escrever",
  papelMinimo: "admin",
  // O passo do wizard é uma action, sem rota própria; o plano não decide o funil.
  rotaDaTela: null,
  entrada: entradaDoFunil,
  temInverso: { parcial: "as etapas podem ser renomeadas, reordenadas ou trocadas pela tela Funis; o Vix não desfaz sozinho" },
  teste: TESTE_DO_FUNIL,
  origem: { tipo: "tela", handler: "lib/onboarding/aplicar-quadro.ts#gravarQuadroAprovado" },
  preparar: async (entrada, ctx): Promise<RascunhoDoCartao> => {
    const proposta = propostaDaConversa(entrada);
    const veredito = validarProposta(proposta);
    if (!veredito.ok) throw new Error(`funil_invalido: ${veredito.erros.join(" ")}`);
    const t = (s: string) => traduzir(s, ctx.idioma);
    const atual = await dependencias.atual(ctx.orgId);
    return {
      resumo: resumoDoFunil(proposta, atual, t),
      // Cada etapa vai como item: o painel desenha a lista (`lib/assistente/cartao-do-funil.ts`).
      itens: [
        { id: "funil", rotulo: `${t("Funil")} ${proposta.nome}` },
        ...proposta.etapas.map((e, i) => ({ id: idDaEtapa(i + 1, e.passo), rotulo: e.nome })),
      ],
    };
  },
  executar: async (entrada, ctx) => {
    const proposta = propostaDaConversa(entrada);
    const veredito = validarProposta(proposta);
    if (!veredito.ok) return { montado: false, aviso: veredito.erros.join(" ") };

    const r = await dependencias.gravar(ctx.orgId, proposta);
    if (!r.ok) {
      // Recusa de negócio (funil com clientes, etapa usada por integração): vai como aviso.
      return { montado: false, motivo: r.motivo ?? null, aviso: r.erro };
    }
    void audit({
      action: "onboarding.quadro_montado",
      actorUserId: ctx.userId,
      organizationId: ctx.orgId,
      resourceType: "crm_pipeline",
      resourceId: r.pipelineId,
      requestId: ctx.requestId,
      metadata: { origem: "vix", etapas: r.etapas, nome: proposta.nome },
    });
    return { montado: true, etapas: r.etapas, nome: proposta.nome };
  },
});

export const ESCRITAS_DO_FUNIL: readonly Capacidade[] = [funilMontar];
