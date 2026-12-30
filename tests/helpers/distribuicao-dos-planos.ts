/**
 * A DISTRIBUIÇÃO DAS TELAS NOS QUATRO PLANOS (ArvisX, tarefa 2 dos planos),
 * escrita À MÃO, de propósito: não deriva do código. Os planos reais são criados
 * pelo dono em /admin/cobranca (sem seed); estas listas são a referência do que
 * marcar lá (docs/arvisx/PLANOS.md) e a base dos testes
 * `planos-distribuicao-das-telas` (a cerca) e `planos-comparativo` (a tela).
 */
/** ESSENCIAL — atender e organizar (13). */
export const ESSENCIAL = [
  "/app/inbox", // Atendimento › Inbox
  "/app/agenda", // Atendimento › Agenda
  "/app/templates", // Atendimento › Respostas rápidas
  "/app/kanban", // CRM › Funis
  "/app/settings/tenant/pipelines", // CRM › Etapas do funil
  "/app/contacts", // CRM › Contatos
  "/app/tasks", // CRM › Tarefas
  "/app/connections", // Canais › Conexões
  "/app/settings/tenant/agenda", // Organização › Tipos de agendamento
  "/app/agenda/avisos", // Organização › Aviso de agendamento
  "/app/settings/tags", // Organização › Tags
  "/app/settings/links-de-contato", // Organização › Tipos de link do contato (configura a ficha de Contatos)
  "/app/lgpd/requests", // Organização › LGPD (obrigação legal: nunca fica de fora)
] as const;

/** STANDARD — mais 29: automatizar com IA e organizar a operação (total 42). A página do Vix vale em todo plano (fora do seletor). */
export const STANDARD_A_MAIS = [
  "/app/radar", // Atendimento › Radar
  "/app/companies", // CRM › Empresas
  "/app/people", // CRM › Pessoas
  "/app/tasks/planos", // CRM › Planos de tarefa
  "/app/imports", // CRM › Importações
  "/app/ai/agents", // Agente de IA › Agentes
  "/app/ai/followups", // Agente de IA › Follow-ups
  "/app/ai/atendimento", // Agente de IA › Fluxos de atendimento
  "/app/ai/knowledge/sources", // Agente de IA › Conhecimento
  "/app/ai/credentials", // Agente de IA › Credenciais
  "/app/ai/providers", // Agente de IA › Provedores
  "/app/ai/cases", // Agente de IA › Casos
  "/app/ai/inbox", // Agente de IA › Alertas
  "/app/ai/cases/avisos", // Agente de IA › Aviso no WhatsApp
  "/app/ai/usage", // Agente de IA › Uso e orçamento
  "/app/activities", // Análise › Atividades
  "/app/settings/atendimento", // Organização › Distribuição de atendimento
  "/app/settings/recursos", // Organização › Recursos opcionais
  "/app/settings/automacoes", // Organização › Automações
  "/app/agenda/lista-de-espera", // CRM › Lista de espera (organizar a agenda)
  "/app/painel", // Análise › Painel de atendimento (organizar a operação)
  "/app/operacao", // Análise › Operação do dia (organizar a operação)
  "/app/operacao/relatorios", // Análise › Relatórios do dia (o relatório da operação, não o de desempenho)
  "/app/ouvidoria", // Organização › Ouvidoria (atendimento de reclamação, com protocolo)
  "/app/settings/followup-por-etapa", // Organização › Follow-up por etapa (automatizar)
  "/app/settings/materiais", // Organização › Materiais da empresa (o que a IA envia)
  "/app/settings/modulos", // Organização › Módulos desta empresa (veio na 1.145, junto de Recursos opcionais)
  "/app/relatorio-mensal", // Análise › Relatório mensal (o resultado do mês da IA e da equipe; ao lado dos Relatórios do dia)
  "/app/settings/relatorio-mensal", // Organização › Envio do relatório mensal (configura a tela acima)
] as const;

/**
 * PREMIUM — mais 45: vender, prospectar, medir, integrar e IA avançada (total 87).
 * Feegow, Loja Integrada e Yampi (1.146+) não estão aqui: valem em todo plano
 * (telas livres do catálogo, decisão do dono de 27/12/2026), atrás do módulo opcional.
 */
export const PREMIUM_A_MAIS = [
  // Vender
  "/app/proposals", // CRM › Propostas
  "/app/products", // CRM › Produtos
  "/app/comandas", // CRM › Comandas
  "/app/pagamentos", // Análise › Pagamentos de clientes (1.180, módulo opcional; mesmo degrau do Financeiro)
  "/app/settings/pagamentos", // Organização › Receber pagamentos (1.180, módulo opcional)
  "/app/campaigns", // CRM › Campanhas
  "/app/settings/tenant/proposals", // Organização › Propostas (configuração)
  "/app/settings/tenant/proposals/modelos", // Organização › Modelos de proposta
  "/app/settings/tenant/financeiro", // Organização › Financeiro
  "/app/settings/metas", // Organização › Meta de vendas
  "/app/servicos", // CRM › Serviços
  // Prospectar
  "/app/prospecting", // CRM › Prospecção
  "/app/cold-call", // CRM › Cold Call
  "/app/calls", // CRM › Chamadas
  "/app/settings/voip-trunk", // Organização › Trunk SIP
  "/app/cadencias", // CRM › Cadências de e-mail
  "/app/settings/cadencias", // Organização › Configurar cadências
  // IA avançada
  "/app/ai/equipe-pronta", // Agente de IA › Equipe pronta (os 4 agentes prontos)
  "/app/ai/routers", // Agente de IA › Roteadores
  "/app/ai/memory", // Agente de IA › Memória
  "/app/ai/skills", // Agente de IA › Skills
  "/app/ai/proposals", // Agente de IA › Propostas (da IA)
  "/app/ai/runs", // Agente de IA › Execuções
  // Medir e gerir
  "/app/metrics", // Análise › Desempenho
  "/app/faturamento", // Análise › Faturamento
  "/app/honorarios", // Análise › Honorários
  "/app/ads/meta", // Análise › Meta Ads
  "/app/ads/google", // Análise › Google Ads
  "/app/vendas", // Análise › Vendas
  "/app/ai/evolution", // Análise › Evolução da IA
  "/app/audit", // Análise › Audit Log
  "/app/settings/conversoes", // Organização › Conversões
  "/app/settings/meta-ads", // Organização › Meta Ads (configuração)
  "/app/analise/conversas", // Análise › Conversas e vendas (veio na 1.145)
  "/app/analise/leads", // Análise › Leads por origem (veio na 1.145)
  // Integrar e controlar
  "/app/webhooks", // Canais › Webhooks
  "/app/integrations/nuvemshop", // Canais › Nuvemshop
  "/app/integrations/amigo", // CRM › Amigo (integração com o sistema de clínicas)
  "/app/hotelaria", // CRM › Hotelaria (módulo de hotéis, veio na 1.145)
  "/app/hotelaria/hoteis", // CRM › Hotéis (módulo de hotéis, veio na 1.145)
  "/app/settings/hotelaria", // Organização › Configurar hotelaria (veio na 1.145)
  "/app/settings/api-tokens", // Organização › API Tokens
  "/app/settings/servidor-mcp-externo", // Organização › Servidor MCP externo
  "/app/extensions", // Organização › Extensões
  "/app/integracao-dados", // Organização › Dados externos
  "/app/settings/marca", // Organização › Marca
  "/app/settings/aparencia", // Organização › Aparência (junto da Marca)
] as const;

export const DEGRAUS = { ESSENCIAL, STANDARD_A_MAIS, PREMIUM_A_MAIS } as const;

/** As telas de cada plano, como o dono as marca no seletor (`destinos`). */
export const PLANOS = {
  Essencial: [...ESSENCIAL],
  Standard: [...ESSENCIAL, ...STANDARD_A_MAIS],
  Premium: [...ESSENCIAL, ...STANDARD_A_MAIS, ...PREMIUM_A_MAIS],
  "Equipe Completa": [...ESSENCIAL, ...STANDARD_A_MAIS, ...PREMIUM_A_MAIS],
} as const;
export type NomeDoPlano = keyof typeof PLANOS;
