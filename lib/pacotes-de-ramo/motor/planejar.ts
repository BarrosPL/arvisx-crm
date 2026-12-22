/**
 * A PRÉVIA — função pura: manifesto + foto da empresa + registro → o que vai
 * ser criado, reaproveitado, perguntado e o que fica de fora.
 *
 * Nada é gravado aqui. É o que a tela e o cartão do Vix mostram antes do clique.
 *
 * Decisão D3 (22/12/2026): nome repetido SEMPRE pergunta, sugerindo "usar o que
 * já existe". Nem o "Faz pra mim" decide sozinho.
 */
import { listaDaResposta } from "./itens";
import { chaveDaDecisao, itensDoPacote, nomeComSufixo, nomeNormalizado, type ItemDoManifesto } from "./itens";
import { chaveDoRegistro, SITUACOES_RESOLVIDAS, type LinhaDoItem } from "./registro";
import type { FotoDaEmpresa } from "./foto";
import type { PacoteDeRamo } from "../esquema";
import type { Peca } from "../vocabulario";

export const DECISOES = ["usar_existente", "criar_com_sufixo", "pular"] as const;
export type Decisao = (typeof DECISOES)[number];

/** Por que um item fica de fora sem perguntar (o que a tela explica). */
export const MOTIVOS = {
  meta_pede_alvo: "meta_pede_alvo",
  automacao_pela_tela: "automacao_pela_tela",
  sem_numero_oficial: "sem_numero_oficial",
  funil_nao_instalado: "funil_nao_instalado",
  funil_ja_tem_ganho: "funil_ja_tem_ganho",
  funil_ja_tem_perda: "funil_ja_tem_perda",
  outro_segmento: "outro_segmento",
  perfil_existente: "perfil_existente",
  limite_de_campos: "limite_de_campos",
  fora_do_plano: "fora_do_plano",
  conflito_sem_decisao: "conflito_sem_decisao",
  escolha_da_pessoa: "escolha_da_pessoa",
} as const;

export type AcaoDaPrevia = "criar" | "conflito" | "instalado" | "rascunho" | "fora";

export interface ConflitoDoItem {
  existente_id: string;
  nome_existente: string;
  /** Quantos negócios usam (tag e funil). `null` quando não se aplica. */
  usos: number | null;
  sugestao: "usar_existente";
  nome_com_sufixo: string;
  /** Campo: o conflito só vale se a pessoa usar o funil que já existe. */
  se_usar_o_funil?: string;
}

export interface ItemDaPrevia {
  peca: Peca;
  chave: string;
  decisao: string;
  nome: string;
  detalhe?: string;
  acao: AcaoDaPrevia;
  motivo?: string;
  conflito?: ConflitoDoItem;
}

const n = nomeNormalizado;

function existeAlvo(foto: FotoDaEmpresa, linha: LinhaDoItem): boolean {
  const id = linha.alvo_id;
  if (!linha.alvo_tabela || !id) return true;
  switch (linha.alvo_tabela) {
    case "crm_pipelines":
      return foto.funis.some((f) => f.id === id);
    case "crm_stages":
      return foto.etapas.some((e) => e.id === id);
    case "crm_pipelines.settings.fields": {
      const [pid, key] = id.split("#");
      const f = foto.funis.find((x) => x.id === pid);
      const campos = (f?.settings?.fields as Array<{ key?: string }> | undefined) ?? [];
      return campos.some((c) => c.key === key);
    }
    case "organizations.settings.tags":
      return foto.tags.includes(id);
    case "message_templates":
      return foto.respostas.some((r) => r.id === id);
    case "calendar_event_types":
      return foto.tipos.some((t) => t.id === id);
    case "proposal_templates":
      return foto.propostas.some((p) => p.id === id);
    case "followup_flow_pointers":
      return foto.fluxos.some((f) => f.id === id);
    case "equipe_pronta_perfis":
      return foto.perfil !== null;
  }
}

/** O item já foi resolvido numa rodada anterior e o que ele aponta continua lá? */
export function jaResolvido(foto: FotoDaEmpresa, registro: Map<string, LinhaDoItem>, item: Pick<ItemDoManifesto, "peca" | "chave">): LinhaDoItem | null {
  const linha = registro.get(chaveDoRegistro(item.peca, item.chave));
  if (!linha || !SITUACOES_RESOLVIDAS.includes(linha.situacao)) return null;
  return existeAlvo(foto, linha) ? linha : null;
}

/** O funil que já existe com o mesmo nome (ativo). */
export function funilComOMesmoNome(foto: FotoDaEmpresa, nome: string) {
  return foto.funis.find((f) => !f.is_archived && n(f.name) === n(nome)) ?? null;
}

export function conflitoDoItem(
  pacote: PacoteDeRamo,
  foto: FotoDaEmpresa,
  item: ItemDoManifesto,
  pipelineDoFunil?: (funilChave: string) => string | null,
): ConflitoDoItem | null {
  const sufixo = (nome: string) => nomeComSufixo(item.peca, nome, pacote.id);
  switch (item.peca) {
    case "funis": {
      if (item.funil) return null; // etapa: acha pelo nome e cria só a que falta
      const f = funilComOMesmoNome(foto, item.nome);
      return f ? { existente_id: f.id, nome_existente: f.name, usos: null, sugestao: "usar_existente", nome_com_sufixo: sufixo(item.nome) } : null;
    }
    case "campos": {
      const funilChave = item.funil!;
      const funilDoPacote = pacote.funis.find((f) => f.chave === funilChave)!;
      const pid = pipelineDoFunil ? pipelineDoFunil(funilChave) : funilComOMesmoNome(foto, funilDoPacote.nome)?.id ?? null;
      if (!pid) return null;
      const f = foto.funis.find((x) => x.id === pid);
      const key = item.chave.split(":")[1]!;
      const existe = ((f?.settings?.fields as Array<{ key?: string; label?: string }> | undefined) ?? []).find((c) => c.key === key);
      if (!existe) return null;
      return {
        existente_id: `${pid}#${key}`,
        nome_existente: existe.label ?? key,
        usos: null,
        sugestao: "usar_existente",
        nome_com_sufixo: sufixo(key),
        ...(pipelineDoFunil ? {} : { se_usar_o_funil: funilDoPacote.nome }),
      };
    }
    case "tags": {
      const t = foto.tags.find((x) => x.toLowerCase() === item.nome.toLowerCase());
      return t ? { existente_id: t, nome_existente: t, usos: null, sugestao: "usar_existente", nome_com_sufixo: sufixo(item.nome) } : null;
    }
    case "respostas": {
      const r = foto.respostas.find((x) => (x.shortcut ?? "").toLowerCase() === item.nome.toLowerCase());
      return r ? { existente_id: r.id, nome_existente: r.shortcut!, usos: null, sugestao: "usar_existente", nome_com_sufixo: sufixo(item.nome) } : null;
    }
    case "agendamentos": {
      const t = foto.tipos.find((x) => x.is_active && n(x.name) === n(item.nome));
      return t ? { existente_id: t.id, nome_existente: t.name, usos: null, sugestao: "usar_existente", nome_com_sufixo: sufixo(item.nome) } : null;
    }
    case "proposta": {
      const p = foto.propostas.find((x) => x.is_active && x.nome && n(x.nome) === n(item.nome));
      return p ? { existente_id: p.id, nome_existente: p.nome!, usos: null, sugestao: "usar_existente", nome_com_sufixo: sufixo(item.nome) } : null;
    }
    case "followups": {
      const f = foto.fluxos.find((x) => n(x.name) === n(item.nome));
      return f ? { existente_id: f.id, nome_existente: f.name, usos: null, sugestao: "usar_existente", nome_com_sufixo: sufixo(item.nome) } : null;
    }
    default:
      return null;
  }
}

/** O que fica de fora sem perguntar, e por quê. */
export function motivoDeFora(item: ItemDoManifesto): string | null {
  if (item.peca === "metas") return MOTIVOS.meta_pede_alvo;
  if (item.peca === "automacoes") return MOTIVOS.automacao_pela_tela;
  return null;
}

export function planejar(
  pacote: PacoteDeRamo,
  foto: FotoDaEmpresa,
  registro: Map<string, LinhaDoItem>,
): ItemDaPrevia[] {
  return itensDoPacote(pacote).map((item) => {
    const base = { peca: item.peca, chave: item.chave, decisao: chaveDaDecisao(item), nome: item.nome, detalhe: item.detalhe };
    if (jaResolvido(foto, registro, item)) return { ...base, acao: "instalado" as const };
    const fora = motivoDeFora(item);
    if (fora) return { ...base, acao: "fora" as const, motivo: fora };
    if (item.peca === "modelosWhatsapp") return { ...base, acao: "rascunho" as const, motivo: MOTIVOS.sem_numero_oficial };
    const conflito = conflitoDoItem(pacote, foto, item);
    return conflito ? { ...base, acao: "conflito" as const, conflito } : { ...base, acao: "criar" as const };
  });
}

/** Os conflitos que pedem resposta e ainda não a têm. Campo condicional só conta se o funil for reaproveitado. */
export function conflitosSemDecisao(previa: ItemDaPrevia[], decisoes: Record<string, Decisao>): ItemDaPrevia[] {
  return previa.filter((i) => {
    if (i.acao !== "conflito" || decisoes[i.decisao]) return false;
    if (i.peca === "campos" && i.conflito?.se_usar_o_funil) {
      const funil = previa.find((f) => f.peca === "funis" && !f.chave.includes(":") && f.nome === i.conflito!.se_usar_o_funil);
      return funil ? decisoes[funil.decisao] === "usar_existente" : false;
    }
    return true;
  });
}

/** Resumo da prévia para a tela e o cartão do Vix. */
export function resumoDaPrevia(previa: ItemDaPrevia[]) {
  const conta = (a: AcaoDaPrevia) => previa.filter((i) => i.acao === a).length;
  return { criar: conta("criar"), conflitos: conta("conflito"), instalados: conta("instalado"), rascunhos: conta("rascunho"), fora: conta("fora") };
}

export { listaDaResposta };
