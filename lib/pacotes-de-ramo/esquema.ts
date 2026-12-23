/**
 * PACOTES DE RAMO — o formato do manifesto (na tela: "Modelos prontos").
 *
 * Plano: `docs/arvisx/nichos/PLANO-INSTALADOR.md` §2. Nomes internos ficam
 * "pacote"/"ramo" porque "modelo" já tem dono no código (modelos de proposta,
 * modelos do WhatsApp, modelo de IA). Na tela é "modelo" e "segmento": os
 * textos visíveis moram em `./rotulos.ts`, e um teste confere que nenhum diz
 * "pacote" nem "ramo".
 *
 * O manifesto é TypeScript que só exporta dado e passa por este esquema Zod no
 * teste e na carga (`./index.ts`). Regras que o esquema cobra além da forma
 * estão em `validarPacote` — elas são a régua da decisão D5: o modelo configura
 * só o FUNCIONAMENTO do CRM; serviço, preço, horário, duração, nome da equipe,
 * endereço, data e regra jurídica ficam com o cliente.
 *
 * ⚠️ A `chave` de cada item é estável PARA SEMPRE: é ela que liga o item do
 * manifesto ao registro da instalação (`pacote_itens.chave`). Mudar o texto é
 * permitido (vira versão nova oferecida, D6); mudar a chave, não.
 */
import { z } from "zod";

import { NICHOS_COM_PACOTE, type PacoteDeNicho } from "@/lib/ai/equipe-pronta/nichos/tipos";

/** Os ramos com modelo pronto na 1ª leva. É a mesma lista dos nichos da Equipe pronta. */
export const RAMOS = NICHOS_COM_PACOTE;
export type RamoId = (typeof RAMOS)[number];

/** Chave estável: minúsculas, números e hífen. Vira parte do registro da instalação. */
const chave = z
  .string()
  .min(2)
  .max(60)
  .regex(/^[a-z][a-z0-9-]*$/, "chave: minúsculas, números e hífen");

/** O tipo do campo no manifesto, traduzido para o `customFieldSchema` pelo aplicador de campos. */
export const TIPOS_DE_CAMPO = ["texto", "numero", "data", "escolha", "varias"] as const;
export type TipoDeCampo = (typeof TIPOS_DE_CAMPO)[number];

export { PECAS, type Peca } from "./vocabulario";

const etapaSchema = z.object({
  chave,
  nome: z.string().min(1).max(80),
  ganho: z.boolean().optional(),
  perdido: z.boolean().optional(),
});

const funilSchema = z.object({
  chave,
  nome: z.string().min(1).max(80),
  etapas: z.array(etapaSchema).min(2).max(15),
});

const campoSchema = z
  .object({
    chave: z
      .string()
      .min(2)
      .max(40)
      .regex(/^[a-z][a-z0-9_]*$/, "chave de campo: minúsculas, números e underscore (vira a key do funil)"),
    /** Chave do funil do pacote onde o campo entra, ou "todos". */
    funil: z.string().min(1),
    escopo: z.enum(["negocio", "contato"]),
    rotulo: z.string().min(1).max(80),
    tipo: z.enum(TIPOS_DE_CAMPO),
    /** Opções que são do FUNCIONAMENTO (sim/não, tipologia...). Nunca serviços, zonas, canais ou pessoas da empresa. */
    opcoes: z.array(z.string().min(1).max(80)).max(30).optional(),
    /** Quando as opções são da empresa: o campo nasce sem opções e o Vix pergunta isto. */
    pede: z.string().min(1).max(120).optional(),
    /** O campo de data alimenta uma automação de alerta. */
    alerta: z.boolean().optional(),
    obs: z.string().max(160).optional(),
  })
  .refine((c) => !(c.opcoes && c.pede), "campo com `pede` não traz opções");

const respostaSchema = z.object({
  chave,
  atalho: z.string().regex(/^\/[a-z0-9-]+$/, "atalho: /minusculas"),
  texto: z.string().min(1).max(1000),
});

const modeloWhatsappSchema = z.object({
  chave,
  nome: z.string().regex(/^[a-z0-9_]{1,512}$/, "nome da Meta: minúsculas, números e _"),
  categoria: z.enum(["UTILITY", "MARKETING"]),
  corpo: z.string().min(1).max(1024),
  /** Um exemplo por `{{n}}`, na ordem: a Meta exige para revisar. */
  exemplos: z.array(z.string().min(1).max(200)),
});

const agendamentoSchema = z.object({
  chave,
  nome: z.string().min(1).max(80),
  obs: z.string().max(160).optional(),
  online: z.boolean().optional(),
});

const propostaSchema = z.object({
  chave,
  nome: z.string().min(1).max(120),
  secoes: z.array(z.string().min(1).max(160)).min(1).max(12),
});

const metaSchema = z.object({ chave, nome: z.string().min(1).max(160) });
const followupSchema = z.object({ chave, nome: z.string().min(1).max(120), passos: z.string().min(1).max(240) });
const automacaoSchema = z.object({ chave, quando: z.string().min(1).max(160), faz: z.string().min(1).max(240) });

export const perguntaDoVixSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  pergunta: z.string().min(1).max(200),
  tipo: z.enum(["texto", "escolha"]),
  opcoes: z.array(z.string().min(1)).optional(),
  /** Onde a resposta entra, como a tela e o Vix dizem à pessoa. */
  entra: z.string().min(1).max(200),
});
export type PerguntaDoVix = z.infer<typeof perguntaDoVixSchema>;

export const pacoteSchema = z.object({
  id: z.enum(RAMOS),
  /** Sobe a cada mudança de conteúdo. A versão nova é só oferecida (D6). */
  versao: z.number().int().min(1),
  idioma: z.literal("pt-BR"),
  nome: z.string().min(1).max(60),
  comoSeApresenta: z.string().min(1).max(120),
  /** Nome do ícone do produto (lucide), resolvido na tela. */
  icone: z.enum(["globe", "sparkle", "home", "shield"]),
  resumo: z.string().min(1).max(300),
  /** `false` = "Em validação" na tela: ainda sem empresa piloto do segmento. */
  validadoComClienteReal: z.boolean(),
  /** O que falta para deixar de ser "Em validação". */
  revisaoPendente: z.string().min(1).max(120),
  /** Avisos fixos do detalhe (protótipo: "Não inclui portal…", "Feito para Portugal", "Substitui…"). */
  avisos: z
    .object({
      semPortal: z.boolean().optional(),
      publico: z.string().max(300).optional(),
      jaExiste: z.string().max(400).optional(),
    })
    .default({}),
  funis: z.array(funilSchema).min(1).max(4),
  campos: z.array(campoSchema).max(20),
  tags: z.array(z.object({ chave, nome: z.string().regex(/^[a-z0-9-]{2,40}$/) })).max(20),
  respostasRapidas: z.array(respostaSchema).max(20),
  modelosWhatsapp: z.array(modeloWhatsappSchema).max(10),
  tiposDeAgendamento: z.array(agendamentoSchema).max(10),
  /** SEMPRE vazio: o Vix pergunta os serviços (D5). */
  produtos: z.array(z.never()).max(0),
  modeloDeProposta: propostaSchema,
  metas: z.array(metaSchema).max(10),
  followups: z.array(followupSchema).max(10),
  automacoes: z.array(automacaoSchema).max(10),
  /** A seção da Equipe de IA pronta. É o `PacoteDeNicho`, sem cópia. */
  equipe: z.custom<PacoteDeNicho>((v) => typeof v === "object" && v !== null),
  perguntasDoVix: z.array(perguntaDoVixSchema).max(6),
  /** As 5 mensagens do "Ver a IA atender". */
  roteiroDeTeste: z.array(z.string().min(1).max(200)).length(5),
});

export type PacoteDeRamo = z.infer<typeof pacoteSchema>;
export type FunilDoPacote = PacoteDeRamo["funis"][number];
export type CampoDoPacote = PacoteDeRamo["campos"][number];

/**
 * Termos que nenhum texto de modelo pode ter (D5 e "sem promessa"). Radical em
 * minúsculas, sem acento. É lista de PROIBIDOS para conteúdo de funcionamento:
 * preço, prazo prometido, citação de lei/ordem, horário e duração.
 */
export const TERMOS_PROIBIDOS = [
  "r$",
  "€",
  "eur ",
  "garantimos",
  "garantido",
  "aprovacao garantida",
  "em ate ",
  "dias uteis",
  "artigo ",
  "art. ",
  "decreto",
  "lei n",
  "ordem dos advogados",
  "oab",
  "estatuto da ordem",
  "ferias judiciais",
  " minutos",
  "1h",
  "9h",
  "18h",
] as const;

export function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Todos os textos do pacote que viram configuração (o que é FUNCIONAMENTO).
 * `roteiroDeTeste` fica de fora: são frases que um CLIENTE escreveria no teste
 * ("Vocês garantem a aprovação?"), e testar a recusa é o objetivo delas.
 */
export function textosDeConfiguracao(p: PacoteDeRamo): string[] {
  return [
    p.resumo,
    ...p.funis.flatMap((f) => [f.nome, ...f.etapas.map((e) => e.nome)]),
    ...p.campos.flatMap((c) => [c.rotulo, ...(c.opcoes ?? []), c.obs ?? ""]),
    ...p.respostasRapidas.map((r) => r.texto),
    ...p.modelosWhatsapp.flatMap((m) => [m.corpo, ...m.exemplos]),
    ...p.tiposDeAgendamento.flatMap((a) => [a.nome, a.obs ?? ""]),
    p.modeloDeProposta.nome,
    ...p.modeloDeProposta.secoes,
    ...p.metas.map((m) => m.nome),
    ...p.followups.flatMap((f) => [f.nome, f.passos]),
    ...p.automacoes.flatMap((a) => [a.quando, a.faz]),
  ].filter(Boolean);
}

/** Problemas de conteúdo além da forma. Lista vazia = pacote válido. */
export function validarPacote(p: PacoteDeRamo): string[] {
  const erros: string[] = [];
  const chaves = new Map<string, number>();
  const conta = (k: string) => chaves.set(k, (chaves.get(k) ?? 0) + 1);
  for (const f of p.funis) {
    conta(`funil:${f.chave}`);
    for (const e of f.etapas) conta(`etapa:${f.chave}:${e.chave}`);
    if (!f.etapas.some((e) => e.ganho)) erros.push(`funil ${f.chave} sem etapa de ganho`);
    if (f.etapas.filter((e) => e.perdido).length > 1) erros.push(`funil ${f.chave} com mais de uma etapa de perda`);
  }
  const chavesDeFunil = new Set(p.funis.map((f) => f.chave));
  for (const c of p.campos) {
    conta(`campo:${c.chave}`);
    if (c.funil !== "todos" && !chavesDeFunil.has(c.funil)) erros.push(`campo ${c.chave}: funil ${c.funil} não existe`);
    if (c.alerta && c.tipo !== "data") erros.push(`campo ${c.chave}: só campo de data gera alerta`);
    if ((c.tipo === "escolha" || c.tipo === "varias") && !c.opcoes && !c.pede)
      erros.push(`campo ${c.chave}: escolha sem opções e sem pede`);
  }
  for (const t of p.tags) conta(`tag:${t.chave}`);
  for (const r of p.respostasRapidas) conta(`resposta:${r.chave}`);
  for (const m of p.modelosWhatsapp) {
    conta(`wa:${m.chave}`);
    const n = new Set([...m.corpo.matchAll(/\{\{(\d+)\}\}/g)].map((x) => x[1]));
    if (n.size !== m.exemplos.length) erros.push(`modelo ${m.nome}: ${n.size} variáveis e ${m.exemplos.length} exemplos`);
  }
  for (const a of p.tiposDeAgendamento) conta(`agenda:${a.chave}`);
  for (const m of p.metas) conta(`meta:${m.chave}`);
  for (const f of p.followups) conta(`followup:${f.chave}`);
  for (const a of p.automacoes) conta(`automacao:${a.chave}`);
  for (const [k, n] of chaves) if (n > 1) erros.push(`chave repetida: ${k}`);

  const marca = "[PREENCHER";
  for (const texto of textosDeConfiguracao(p)) {
    const t = semAcento(texto);
    for (const termo of TERMOS_PROIBIDOS) if (t.includes(termo)) erros.push(`termo proibido "${termo}" em: ${texto}`);
    const ehResposta = p.respostasRapidas.some((r) => r.texto === texto);
    if (texto.includes(marca) && !ehResposta) erros.push(`[PREENCHER] fora das respostas rápidas: ${texto}`);
  }
  if (p.produtos.length > 0) erros.push("produtos tem de vir vazio (D5)");
  if (p.equipe.id !== p.id) erros.push(`a seção equipe é do ramo ${p.equipe.id}, não ${p.id}`);
  return erros;
}
