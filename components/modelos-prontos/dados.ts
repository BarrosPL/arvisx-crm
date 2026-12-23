/**
 * O que as telas dos Modelos prontos leem das rotas `/api/v1/pacotes-de-ramo`.
 * Tipos e contas puras: nada aqui fala com o banco.
 */
import type { PacoteDeRamo } from "@/lib/pacotes-de-ramo/esquema";
import type { Diferenca, ItemDaPrevia, LinhaDaInstalacao, Previa } from "@/lib/pacotes-de-ramo/motor";
import type { Peca, SituacaoDoItem } from "@/lib/pacotes-de-ramo/vocabulario";

export const BASE_DA_API = "/api/v1/pacotes-de-ramo";
export const BASE_DA_TELA = "/app/settings/tenant/modelos-prontos";

export interface ModeloListado {
  id: string;
  nome: string;
  versao: number;
  resumo: string;
  como_se_apresenta: string;
  icone: string;
  numeros: { funis: number; etapas: number; campos: number; respostas: number };
  validado_com_cliente_real: boolean;
  revisao_pendente: string | null;
  instalacao: { id: string; versao: number; estado: string; criado_em: string; versao_nova: boolean } | null;
}

export interface Lista {
  modelos: ModeloListado[];
  proximos: ReadonlyArray<{ nome: string; quando: "segunda" | "sob_procura" }>;
}

export interface ItemDoRegistro {
  id: string;
  peca: Peca;
  chave: string;
  situacao: SituacaoDoItem;
  motivo: string | null;
  alvo_tabela: string | null;
  alvo_id: string | null;
  atualizado_em: string;
}

export interface Detalhe {
  modelo: PacoteDeRamo;
  previa: Previa & { instalacao: LinhaDaInstalacao | null };
  registro: ItemDoRegistro[];
  diferenca: Diferenca | null;
  pode: { instalar: boolean; desfazer_tudo: boolean };
}

export type { ItemDaPrevia, PacoteDeRamo };

/** Quantas etapas o modelo traz, somando os funis. */
export function totalDeEtapas(p: PacoteDeRamo): number {
  return p.funis.reduce((n, f) => n + f.etapas.length, 0);
}

/** O nome legível de um item do registro, pelo manifesto. */
export function nomeDoItem(p: PacoteDeRamo, peca: Peca, chave: string): string {
  switch (peca) {
    case "funis": {
      const [f, e] = chave.split(":");
      const funil = p.funis.find((x) => x.chave === f);
      if (!e) return funil?.nome ?? chave;
      return funil?.etapas.find((x) => x.chave === e)?.nome ?? chave;
    }
    case "campos":
      return p.campos.find((c) => c.chave === chave.split(":")[1])?.rotulo ?? chave;
    case "tags":
      return p.tags.find((t) => t.chave === chave)?.nome ?? chave;
    case "respostas":
      return p.respostasRapidas.find((r) => r.chave === chave)?.atalho ?? chave;
    case "agendamentos":
      return p.tiposDeAgendamento.find((a) => a.chave === chave)?.nome ?? chave;
    case "proposta":
      return p.modeloDeProposta.nome;
    case "metas":
      return p.metas.find((m) => m.chave === chave)?.nome ?? chave;
    case "followups":
      return p.followups.find((f) => f.chave === chave)?.nome ?? chave;
    case "automacoes":
      return p.automacoes.find((a) => a.chave === chave)?.quando ?? chave;
    case "modelosWhatsapp":
      return p.modelosWhatsapp.find((m) => m.chave === chave)?.nome ?? chave;
    default:
      return chave;
  }
}

/** Respostas rápidas que ainda têm `[PREENCHER]` (o "Falta o que é só seu"). */
export function respostasComPreencher(p: PacoteDeRamo): number {
  return p.respostasRapidas.filter((r) => r.texto.includes("[PREENCHER")).length;
}

export function dataCurta(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
