/**
 * AS ÁREAS DO PROTÓTIPO APROVADO (`assets/reorg.js`), num lugar só.
 *
 * - `CONFIGURAR_DA_AREA` é o `AREA_CFG` de lá: o botão "Configurar" no topo de
 *   cada área abre um menu com as telas de configuração daquela área. Cada item
 *   aponta para a tela que já existe no app (endereço próprio); nada é recriado.
 * - `ABAS_DA_AREA` é o `TABS` de lá: as abas de área acima das abas internas
 *   (ex.: "Automações · Webhooks · Follow-ups").
 *
 * Rótulos idênticos aos do protótipo (passam por `t()` na tela). Quem PODE ver
 * cada item continua decidido pelo catálogo (`destinosDaInterface`): o item cujo
 * destino é do catálogo só aparece para quem o alcança; o que não é destino do
 * catálogo (aba de outra tela, por exemplo) segue o destino em `decidePor`.
 */

export type AreaDoPrototipo =
  | "inbox"
  | "funil"
  | "propostas"
  | "agenda"
  | "conexoes"
  | "automacoes"
  | "agentes";

export interface ItemDaArea {
  /** Slug do protótipo (`#/<area>/configurar/<slug>`). */
  slug: string;
  label: string;
  href: string;
  /** Destino do catálogo que decide se o item aparece, quando `href` não é um. */
  decidePor?: string;
}

export interface ConfigurarDaArea {
  /** Nome da área como o protótipo escreve ("Conversas", "Funis"…). */
  titulo: string;
  /** Onde a área começa no app (o "Voltar para …"). */
  inicio: string;
  itens: readonly ItemDaArea[];
}

export const CONFIGURAR_DA_AREA: Readonly<Record<AreaDoPrototipo, ConfigurarDaArea>> = {
  inbox: {
    titulo: "Conversas",
    inicio: "/app/inbox",
    itens: [
      { slug: "respostas", label: "Respostas rápidas", href: "/app/templates" },
      { slug: "respostas-prontas", label: "Respostas prontas", href: "/app/templates" },
      { slug: "tags", label: "Tags", href: "/app/settings/tags" },
    ],
  },
  funil: {
    titulo: "Funis",
    inicio: "/app/kanban",
    itens: [
      { slug: "funis", label: "Funis", href: "/app/kanban?lista=1", decidePor: "/app/kanban" },
      { slug: "etapas", label: "Etapas do funil", href: "/app/settings/tenant/pipelines" },
      { slug: "metas", label: "Meta de vendas", href: "/app/settings/metas" },
      { slug: "conversoes", label: "Conversões", href: "/app/settings/conversoes" },
      {
        slug: "followup-por-etapa",
        label: "Follow-up por etapa",
        href: "/app/settings/followup-por-etapa",
        decidePor: "/app/kanban",
      },
    ],
  },
  propostas: {
    titulo: "Propostas",
    inicio: "/app/proposals",
    itens: [
      { slug: "modelos", label: "Modelos de proposta", href: "/app/settings/tenant/proposals/modelos" },
      { slug: "propostas", label: "Propostas", href: "/app/settings/tenant/proposals" },
      { slug: "financeiro", label: "Financeiro", href: "/app/settings/tenant/financeiro" },
    ],
  },
  agenda: {
    titulo: "Agenda",
    inicio: "/app/agenda",
    itens: [
      { slug: "tipos", label: "Tipos de agendamento", href: "/app/settings/tenant/agenda" },
      { slug: "avisos", label: "Aviso de agendamento", href: "/app/agenda/avisos" },
    ],
  },
  conexoes: {
    titulo: "Conexões",
    inicio: "/app/connections",
    itens: [
      {
        slug: "oficial",
        label: "WhatsApp oficial (API)",
        href: "/app/settings/canal-oficial",
        decidePor: "/app/connections",
      },
      {
        slug: "modelos",
        label: "Modelos do WhatsApp oficial",
        href: "/app/connections?aba=oficial&sub=templates",
        decidePor: "/app/connections",
      },
      {
        slug: "regras",
        label: "Regras do WhatsApp",
        href: "/app/settings/tenant/whatsapp",
        decidePor: "/app/connections",
      },
      { slug: "meta-ads", label: "Meta Ads", href: "/app/settings/meta-ads" },
      { slug: "voip", label: "Trunk SIP (telefonia)", href: "/app/settings/voip-trunk" },
      { slug: "nuvemshop", label: "Nuvemshop", href: "/app/integrations/nuvemshop" },
      { slug: "dados", label: "Integração de dados", href: "/app/integracao-dados" },
      { slug: "extensoes", label: "Extensões", href: "/app/extensions" },
    ],
  },
  automacoes: {
    titulo: "Automações",
    inicio: "/app/settings/automacoes",
    itens: [{ slug: "geral", label: "Automações", href: "/app/settings/automacoes" }],
  },
  agentes: {
    titulo: "Agentes",
    inicio: "/app/ai/agents",
    itens: [
      { slug: "credenciais", label: "Credenciais", href: "/app/ai/credentials" },
      { slug: "provedores", label: "Provedores", href: "/app/ai/providers" },
    ],
  },
};

export interface AbaDaArea {
  label: string;
  href: string;
  decidePor?: string;
}

export interface AbasDeUmaArea {
  /** Rótulo acessível da faixa de abas (o nome da área). */
  rotulo: string;
  abas: readonly AbaDaArea[];
}

/** As áreas agrupadas em abas (protótipo: `TABS` de `reorg.js`). */
export const ABAS_DA_AREA: Readonly<Record<"agentes" | "atendimento" | "automacoes", AbasDeUmaArea>> = {
  agentes: {
    rotulo: "Agentes de IA",
    abas: [
      { label: "Agentes", href: "/app/ai/agents" },
      { label: "Conhecimento", href: "/app/ai/knowledge/sources" },
      { label: "Skills", href: "/app/ai/skills" },
      { label: "Memória", href: "/app/ai/memory" },
      { label: "Roteadores", href: "/app/ai/routers" },
      { label: "Follow-ups", href: "/app/ai/followups" },
      { label: "Credenciais", href: "/app/ai/credentials" },
      { label: "Provedores", href: "/app/ai/providers" },
      { label: "Casos", href: "/app/ai/cases" },
      { label: "Execuções", href: "/app/ai/runs" },
    ],
  },
  atendimento: {
    rotulo: "Atendimento",
    abas: [
      { label: "Setores", href: "/app/team?aba=setores", decidePor: "/app/team" },
      { label: "Distribuição de atendimento", href: "/app/settings/atendimento" },
      { label: "Fluxos de atendimento", href: "/app/ai/atendimento" },
    ],
  },
  automacoes: {
    rotulo: "Automações",
    abas: [
      // As rotas de área da operação (`/app/automacoes…`), como no protótipo.
      // As abas internas de Webhooks e de Follow-ups sobem para esta faixa
      // (protótipo `#/automacoes`: Automações · Webhooks · Leads recebidos ·
      // Atividade · Follow-ups · Fila).
      { label: "Automações", href: "/app/automacoes", decidePor: "/app/webhooks" },
      { label: "Webhooks", href: "/app/automacoes/webhooks", decidePor: "/app/webhooks" },
      { label: "Leads recebidos", href: "/app/automacoes/webhooks?aba=leads", decidePor: "/app/webhooks" },
      { label: "Atividade", href: "/app/automacoes/webhooks?aba=atividade", decidePor: "/app/webhooks" },
      { label: "Follow-ups", href: "/app/automacoes/followups", decidePor: "/app/ai/followups" },
      { label: "Fila", href: "/app/automacoes/followups?aba=fila", decidePor: "/app/ai/followups" },
    ],
  },
};

/** O destino do catálogo que decide a visibilidade (sem a query string). */
export function destinoQueDecide(item: { href: string; decidePor?: string }): string {
  return item.decidePor ?? item.href.split("?")[0]!;
}

/**
 * Filtra itens pela régua do catálogo: o que é destino do catálogo só fica se a
 * pessoa o alcança (`visiveis`); o que não é (ex.: uma aba de outra tela) fica.
 */
export function itensVisiveis<T extends { href: string; decidePor?: string }>(
  itens: readonly T[],
  visiveis: ReadonlySet<string>,
  doCatalogo: ReadonlySet<string>,
): T[] {
  return itens.filter((i) => {
    const destino = destinoQueDecide(i);
    return !doCatalogo.has(destino) || visiveis.has(destino);
  });
}
