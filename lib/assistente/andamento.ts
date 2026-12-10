/**
 * O QUE O VIX ESTÁ FAZENDO, EM UMA FRASE — a linha de status do painel.
 *
 * Enquanto o modelo chama uma ferramenta, o painel mostra "Lendo as etapas do
 * seu funil…" em vez de um pontinho girando. São chaves do dicionário (o painel
 * traduz). Só o NOME da ferramenta decide a frase: nada do que ela leu passa
 * por aqui, então a linha nunca vaza dado.
 */
export const FRASES_DE_ANDAMENTO = {
  crm_list_leads: "Lendo os negócios do seu funil…",
  crm_get_lead: "Abrindo o negócio…",
  crm_list_at_risk_leads: "Procurando negócios parados…",
  crm_list_lead_notes: "Lendo as anotações do negócio…",
  crm_list_pipelines: "Olhando os seus funis…",
  crm_get_pipeline_forecast: "Calculando a previsão do funil…",
  crm_list_stages: "Lendo as etapas do funil…",
  crm_search_contacts: "Procurando nos contatos…",
  crm_get_contact: "Abrindo o contato…",
  crm_list_conversations: "Olhando as conversas…",
  crm_get_conversation: "Abrindo a conversa…",
  crm_get_conversation_history: "Lendo o histórico da conversa…",
  crm_get_queue_status: "Vendo a fila de atendimento…",
  crm_list_tasks: "Olhando as tarefas…",
  crm_list_appointments: "Olhando a agenda…",
  crm_list_event_types: "Lendo os tipos de agendamento…",
  crm_list_human_cases: "Olhando os casos com a equipe…",
  crm_get_human_case: "Abrindo o caso…",
  crm_list_followups: "Lendo os follow-ups…",
  crm_search_products: "Procurando nos produtos…",
  crm_list_tags: "Lendo as tags…",
  crm_list_message_templates: "Lendo as respostas rápidas…",
  crm_list_team_members: "Olhando a equipe…",
  crm_get_honorarios_contrato: "Lendo o contrato…",
  crm_list_honorarios_parcelas: "Lendo as parcelas…",
  crm_find_duplicate_contacts: "Procurando contatos repetidos…",
  crm_find_free_slots: "Procurando horários livres…",
  crm_list_automation_rules: "Lendo as automações…",
  crm_list_automation_runs: "Vendo o que as automações fizeram…",
  crm_list_knowledge_sources: "Olhando os materiais dos agentes…",
  ajuda_buscar: "Procurando na ajuda do sistema…",
  telas_apontar: "Achando a tela certa…",
  diagnostico_canais: "Conferindo as conexões…",
  metricas_atendentes: "Lendo os números do time…",
  metricas_canais: "Lendo os números por canal…",
  diagnostico_turno: "Investigando a conversa…",
  configuracao_credencial_de_ia: "Conferindo a credencial de IA…",
  configuracao_agentes: "Olhando os seus agentes…",
  configuracao_plano: "Conferindo o seu plano…",
  suporte_abrir_chamado: "Preparando o chamado…",
  etiquetas_adicionar: "Preparando as tags…",
  tarefas_criar: "Preparando a tarefa…",
  etapa_criar: "Preparando a etapa…",
  modelo_de_mensagem_criar: "Preparando a resposta rápida…",
  agente_testar: "Preparando o teste do agente…",
  conhecimento_criar_perguntas: "Preparando o material de perguntas e respostas…",
  equipe_pronta_instalar: "Montando o resumo da sua equipe de atendimento…",
  funil_montar: "Montando a proposta do seu funil…",
} as const;

export type FerramentaComFrase = keyof typeof FRASES_DE_ANDAMENTO;

export function temFrase(nome: string): nome is FerramentaComFrase {
  return Object.prototype.hasOwnProperty.call(FRASES_DE_ANDAMENTO, nome);
}

export const FRASE_PADRAO_DE_ANDAMENTO = "Consultando a sua conta…";

/** A frase de andamento da ferramenta; uma genérica se ela não tiver a sua. */
export function frasesDeAndamento(): readonly string[] {
  return [...Object.values(FRASES_DE_ANDAMENTO), FRASE_PADRAO_DE_ANDAMENTO];
}

export function andamentoDaFerramenta(nome: string): string {
  return temFrase(nome) ? FRASES_DE_ANDAMENTO[nome] : FRASE_PADRAO_DE_ANDAMENTO;
}
