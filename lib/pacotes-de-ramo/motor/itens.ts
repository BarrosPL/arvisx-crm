/**
 * O MANIFESTO ACHATADO EM ITENS — cada item é uma linha possível de `pacote_itens`.
 *
 * Função pura: nenhuma leitura de banco. A ordem dos itens é a ordem em que o
 * motor instala (plano §3.3; protótipo `pecas()`).
 *
 * O CONTEÚDO de um item é a projeção que o motor compara: o que ele grava e o
 * que ele lê de volta têm a mesma forma, e o hash dessa forma é o
 * `hash_instalado`. Quando o hash do que está no banco difere do instalado, a
 * empresa editou o item à mão — desfazer pergunta, atualizar não toca.
 */
import { createHash } from "node:crypto";

import { nomeNormalizado } from "@/lib/ai/equipe-pronta/etapas";

import type { CampoDoPacote, PacoteDeRamo, TipoDeCampo } from "../esquema";
import type { Peca } from "../vocabulario";

/** A duração que a tabela grava quando o tipo nasce sem duração (o default da coluna). */
export const DURACAO_PADRAO_DO_TIPO = 30;

export const TIPO_DO_CAMPO: Record<TipoDeCampo, "text" | "number" | "date" | "select" | "multiselect"> = {
  texto: "text",
  numero: "number",
  data: "date",
  escolha: "select",
  varias: "multiselect",
};

export interface ItemDoManifesto {
  peca: Peca;
  /** Única dentro da peça. Para etapa e campo: `<funil>:<item>`. */
  chave: string;
  /** O nome que a pessoa reconhece (tela e conflito). */
  nome: string;
  /** Detalhe curto para a linha da prévia. */
  detalhe?: string;
  /** A chave do funil do pacote, para etapas e campos. */
  funil?: string;
  conteudo: Record<string, unknown>;
}

export function hashDe(conteudo: unknown): string {
  return createHash("sha256").update(JSON.stringify(ordenado(conteudo))).digest("hex");
}

function ordenado(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(ordenado);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, ordenado((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

export { nomeNormalizado };

/** As opções do campo. As que são da empresa (`pede`) vêm da resposta ao Vix. */
export function opcoesDoCampo(c: CampoDoPacote, respostas: Record<string, string>, perguntaDoCampo?: string): string[] {
  if (c.opcoes) return [...c.opcoes];
  const resposta = perguntaDoCampo ? respostas[perguntaDoCampo] : undefined;
  return resposta ? listaDaResposta(resposta) : [];
}

/** "Visto D7, renovação e nacionalidade" → ["Visto D7", "renovação", "nacionalidade"]. */
export function listaDaResposta(texto: string): string[] {
  const itens = texto
    .split(/\n|;|,|\s+e\s+/)
    .map((s) => s.trim().replace(/\.$/, ""))
    .filter((s) => s.length > 0 && s.length <= 80);
  const vistos = new Set<string>();
  return itens.filter((s) => {
    const k = nomeNormalizado(s);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).slice(0, 30);
}

/**
 * Que pergunta do Vix preenche as opções de um campo com `pede`. Liga pelo
 * assunto do campo: serviços, tratamentos e áreas vêm de `servicos`/`areas`;
 * pessoas da equipe de `profissionais`; zonas de `zonas`.
 */
export function perguntaDoCampo(p: PacoteDeRamo, c: CampoDoPacote): string | undefined {
  if (!c.pede) return undefined;
  const ids = new Set(p.perguntasDoVix.map((q) => q.id));
  const pede = nomeNormalizado(c.pede);
  const candidatas: [RegExp, string][] = [
    [/servic|tratament/, "servicos"],
    [/area/, "areas"],
    [/equipe|nomes/, "profissionais"],
    [/zona/, "zonas"],
  ];
  for (const [re, id] of candidatas) if (re.test(pede) && ids.has(id)) return id;
  return undefined;
}

/** O conteúdo comparável de um campo: opções entram só quando são do modelo. */
export function conteudoDoCampo(c: CampoDoPacote, rotulo: string = c.rotulo, opcoes?: string[]): Record<string, unknown> {
  return {
    label: rotulo,
    type: TIPO_DO_CAMPO[c.tipo],
    ...(c.opcoes ? { options: opcoes ?? [...c.opcoes] } : {}),
  };
}

export function conteudoDoTipo(nome: string, online: boolean | undefined, duracao = DURACAO_PADRAO_DO_TIPO): Record<string, unknown> {
  return { name: nome, duration_minutes: duracao, location_kind: online ? "video_link" : "in_person" };
}

export function itensDoPacote(p: PacoteDeRamo): ItemDoManifesto[] {
  const itens: ItemDoManifesto[] = [];
  for (const f of p.funis) {
    itens.push({ peca: "funis", chave: f.chave, nome: f.nome, detalhe: `${f.etapas.length} etapas`, conteudo: { name: f.nome } });
    for (const e of f.etapas) {
      itens.push({
        peca: "funis",
        chave: `${f.chave}:${e.chave}`,
        nome: e.nome,
        funil: f.chave,
        conteudo: { name: e.nome, is_won: e.ganho === true, is_lost: e.perdido === true },
      });
    }
  }
  for (const c of p.campos) {
    const funis = c.funil === "todos" ? p.funis.map((f) => f.chave) : [c.funil];
    for (const f of funis) {
      itens.push({ peca: "campos", chave: `${f}:${c.chave}`, nome: c.rotulo, funil: f, conteudo: conteudoDoCampo(c) });
    }
  }
  for (const t of p.tags) itens.push({ peca: "tags", chave: t.chave, nome: t.nome, conteudo: { tag: t.nome } });
  for (const r of p.respostasRapidas) {
    itens.push({ peca: "respostas", chave: r.chave, nome: r.atalho, conteudo: { shortcut: r.atalho, body: r.texto } });
  }
  for (const a of p.tiposDeAgendamento) {
    itens.push({ peca: "agendamentos", chave: a.chave, nome: a.nome, conteudo: conteudoDoTipo(a.nome, a.online) });
  }
  const pr = p.modeloDeProposta;
  itens.push({ peca: "proposta", chave: pr.chave, nome: pr.nome, conteudo: { nome: pr.nome, secoes: [...pr.secoes] } });
  for (const m of p.metas) itens.push({ peca: "metas", chave: m.chave, nome: m.nome, conteudo: { nome: m.nome } });
  for (const f of p.followups) itens.push({ peca: "followups", chave: f.chave, nome: f.nome, detalhe: f.passos, conteudo: { name: f.nome } });
  for (const a of p.automacoes) itens.push({ peca: "automacoes", chave: a.chave, nome: a.quando, detalhe: a.faz, conteudo: { quando: a.quando, faz: a.faz } });
  for (const m of p.modelosWhatsapp) {
    itens.push({ peca: "modelosWhatsapp", chave: m.chave, nome: m.nome, conteudo: { name: m.nome, category: m.categoria, body: m.corpo, language: "pt_BR" } });
  }
  itens.push({ peca: "equipe", chave: "equipe", nome: "Equipe de IA pronta", conteudo: { tipo_de_negocio: p.id } });
  return itens;
}

/** A chave da decisão de um conflito no corpo da instalação. */
export function chaveDaDecisao(item: Pick<ItemDoManifesto, "peca" | "chave">): string {
  return `${item.peca}:${item.chave}`;
}

/**
 * O nome alternativo quando a pessoa escolhe "Criar com outro nome".
 * Tag e atalho ganham o id do ramo (`familia-imigracao`, `/docs-imigracao`);
 * funil e os outros nomes ganham " (modelo)". Campo ganha `_<ramo>` na chave.
 */
export function nomeComSufixo(peca: Peca, nome: string, ramo: string): string {
  if (peca === "tags") return `${nome}-${ramo}`.slice(0, 60);
  if (peca === "respostas") return `${nome}-${ramo}`.slice(0, 40);
  if (peca === "campos") return `${nome}_${ramo}`.slice(0, 40);
  return `${nome} (modelo)`;
}
