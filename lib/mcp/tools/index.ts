/**
 * Catalogo agregado de tools MCP.
 *
 *  Wave 3 (S-13.03): 5 read tools (contacts, conversations, messages history).
 *  Wave 4 (S-13.04): +3 read (leads list/get, pipelines list)
 *                    +4 write (create_lead, update_lead, move_lead_stage, send_whatsapp)
 *                    +1 handoff (request_human_handoff). Total 13 tools.
 *  +1 write (start_conversation_and_send): cold-start de conversa nova num
 *  canal escolhido, pra automação externa com chave (`requiresRole: manager`,
 *  `apenasHumano` no catálogo — nunca alcançável pelo agente publicado).
 */
import type { McpToolDefinition } from "../types";
import { feegowTools } from "./feegow";
import { amigoTools } from "./amigo";
import { hotelariaTools } from "./hotelaria";
import { TOOL_CATALOG, VALID_TOOL_IDS } from "./catalog";
// `crm_update_contact` registrado é o de `./atualizar-contato` (Equipe pronta v2,
// só preenche campo vazio); o homônimo de `./contacts` (#4517) não entra no
// registro — dois handlers com o mesmo nome se sombreariam.
import { crmSearchContacts, crmGetContact, crmProposeContactField } from "./contacts";
// `crm_close_conversation` registrado é o de `./fechar-conversa` (AJ-1: o agente
// fecha sem falar com o cliente); o homônimo de `./comandos-de-conversa` recusa
// o próprio agente e não entra no registro.
import { crmPauseAi, crmResumeAi, crmReopenConversation } from "./comandos-de-conversa";
import {
  crmListConversations,
  crmCountConversations,
  crmGetConversation,
  crmGetConversationHistory,
  crmCreateConversationDraft,
} from "./conversations";
import {
  crmListLeads,
  crmCountLeads,
  crmGetLead,
  crmCreateLead,
  crmUpdateLead,
  crmMoveLeadStage,
  crmRetomarLead,
  crmProposeLeadFieldsFromDocument,
  // `crm_list_lead_attachments` registrado é o de `./anexos-do-negocio`.
  crmGetLeadAttachment,
  crmLinkContactToLead,
} from "./leads";
import { crmGetPipelineForecast, crmListPipelines } from "./pipelines";
// O relatório do funil num período: de gestão (papel `manager`, `apenasHumano`).
import { crmGetFunnelReport } from "./relatorios";
import { crmSendMaterial, crmSendWhatsappMessage } from "./messages";
// #5836 — o upload que faltava: guarda o arquivo que o próprio integrador gerou
// e devolve o `storage_path` que o envio acima aceita.
import { crmUploadConversationMedia } from "./midia";
import { crmPublishWhatsappStatus } from "./status";
import { crmSolicitarPagamento } from "./pagamentos";
import { crmStartConversationAndSend } from "./start-conversation";
import {
  crmAssignConversation,
  crmManageTags,
  crmGetQueueStatus,
  crmSetConversationSector,
} from "./governance";
import {
  crmListAvailableAttendants,
  crmListHumanCases,
  crmGetHumanCase,
  crmAddCaseNote,
  crmCloseHumanCase,
  crmResumeAiAttendance,
} from "./escalacao";
import { crmRequestHumanHandoff } from "./handoff";
import { crmAddLeadNote } from "./lead-note";
import {
  crmSearchKnowledge,
  crmListKnowledgeSources,
  crmListImprovementProposals,
  crmGetOrgMemory,
  crmSaveOrgMemory,
} from "./evolucao";
import {
  crmCreateContactFromComment,
  crmGetComment,
  crmIgnoreComment,
  crmListComments,
  crmPrivateReplyComment,
  crmReplyComment,
} from "./comentarios";
import { crmListContactOrders, crmSearchProducts } from "./comercio";
import { crmGetHonorariosContrato, crmListHonorariosParcelas } from "./honorarios";
import { financeiroTools } from "./financeiro";
import { crmDescribeExternalData, crmQueryExternalData } from "./dados-externos";
import { crmConsultarReceita } from "./receitas-externas";
import { crmListPrivacyRequests } from "./privacidade";
import { crmGetProspectingSiteAudit } from "./prospeccao-site";
import {
  crmArchiveStage,
  crmCreateStage,
  crmCreateWebhookSource,
  crmListAutomationRules,
  crmListAutomationRuns,
  crmListMessageTemplates,
  crmListStages,
  crmListTags,
  crmListTeamMembers,
  crmListWebhookSourceEvents,
  crmGetChannelStatus,
  crmGetIgnoredDeviceMessages,
  crmSetIgnoredDeviceMessages,
  crmListWebhookSources,
  crmRenderMessageTemplate,
  crmSetAutomationRuleActive,
  crmSetWebhookSourceActive,
  crmUpdateStage,
} from "./operacao";
import {
  crmBookAppointment,
  crmCancelAppointment,
  crmConfirmAppointment,
  crmFindAndBookAppointment,
  crmFindFreeSlots,
  crmListAppointments,
  crmListEventTypes,
  crmRescheduleAppointment,
  crmSetAppointmentOutcome,
} from "./agendamento";
import {
  crmScheduleFollowup,
  crmEnrollFollowupFlow,
  crmCancelFollowup,
  crmListFollowups,
  crmListAtRiskLeads,
  crmCloseDemand,
  crmProposeReactivation,
} from "./retencao";
import { crmDraftProposal, crmPrepararProposta } from "./propostas";
import { crmGetProposal } from "./consulta-de-proposta";
import { crmSendProposal } from "./envio-de-proposta";
import { crmUpdateContact } from "./atualizar-contato";
import { crmCreateContact } from "./criar-contato";
import { crmCompleteTask, crmCreateTask, crmListTasks, crmUpdateTask } from "./tarefas";
import { crmAddLeadNote, crmListLeadNotes } from "./notas-do-negocio";
import { crmAttachToLead, crmListLeadAttachments } from "./anexos-do-negocio";
import { crmSetNextAction } from "./proxima-acao";
import { crmCloseConversation } from "./fechar-conversa";
import { crmContactOptOut } from "./contato-nao-quer-mensagens";
import { crmListLeadEvents } from "./eventos-do-negocio";
import { crmFindDuplicateContacts } from "./contatos-duplicados";
import {
  crmGetAiAgentTurn,
  crmGetAiAgentVersion,
  crmListAiAgents,
  crmPublishAiAgentVersion,
  crmRollbackAiAgent,
  crmSaveAiAgentDraft,
  crmTestAiAgentVersion,
} from "./agentes";
import { crmSaveLeadDiagnosis } from "./diagnostico";
// A exclusão de tarefa (#4516), a única que `./tarefas` não tem.
import { crmDeleteTask } from "./tarefas-escrita";

// Cast via `unknown` porque McpToolDefinition<TInput> nao e covariante
// em TInput (handler usa TInput em posicao contravariante). Coletar
// definicoes heterogeneas em array unico exige apagar o input shape no
// nivel do array. Quem valida os args contra o `inputSchema` e o ponto de
// entrada, antes do handler: `lib/mcp/server.ts` (MCP externo, estrito) e
// `lib/ai/runtime/tools.ts` (agente interno).
export const allTools: ReadonlyArray<McpToolDefinition> = [
  // módulo opcional `amigo` — fora do catálogo quando desligado (`deModuloDesligado`)
  ...amigoTools,
  ...feegowTools,
  // módulo opcional `hotelaria` — fora do catálogo sem o módulo ou sem a capacidade da empresa
  ...hotelariaTools,
  // financeiro (caixa do núcleo): 3 leituras + 3 escritas com `area.financeiro.escrita` no token
  ...financeiroTools,
  // read
  crmListEventTypes,
  crmFindFreeSlots,
  crmListAppointments,
  crmSearchContacts,
  crmGetContact,
  crmProposeContactField,
  // write — grava direto no cadastro (Equipe pronta v2)
  crmUpdateContact,
  // write — cria o contato por token com `contacts:write`, sem enviar mensagem (21/12/2026)
  crmCreateContact,
  crmListConversations,
  crmCountConversations,
  // #4517 — os quatro comandos da conversa, por token e pelo agente.
  crmPauseAi,
  crmResumeAi,
  crmCloseConversation,
  crmReopenConversation,
  crmGetConversation,
  crmGetConversationHistory,
  crmGetQueueStatus,
  crmListLeads,
  crmCountLeads,
  crmGetLead,
  // #4544 (item 2) — o documento anexado ao card: listar para descobrir o id,
  // ler para tirar dali os valores. Entram logo depois do get_lead porque são a
  // leitura do MESMO negócio, um nível abaixo.
  crmListLeadAttachments,
  crmGetLeadAttachment,
  crmListPipelines,
  crmGetPipelineForecast,
  crmGetFunnelReport,
  crmSearchKnowledge,
  crmListKnowledgeSources,
  crmListImprovementProposals,
  crmGetOrgMemory,
  crmSaveOrgMemory,
  crmListContactOrders,
  crmSearchProducts,
  crmSolicitarPagamento,
  crmGetHonorariosContrato,
  crmListHonorariosParcelas,
  crmPrepararProposta,
  crmDescribeExternalData,
  crmQueryExternalData,
  crmConsultarReceita,
  crmListPrivacyRequests,
  crmGetProspectingSiteAudit,
  // read — comentários das publicações (migration 9812)
  crmListComments,
  crmGetComment,
  // read — organizar a operação (W4)
  crmListStages,
  crmListTags,
  crmListMessageTemplates,
  crmRenderMessageTemplate,
  crmListWebhookSources,
  crmListWebhookSourceEvents,
  crmGetChannelStatus,
  crmGetIgnoredDeviceMessages,
  crmSetIgnoredDeviceMessages,
  crmListAutomationRules,
  crmListAutomationRuns,
  crmListTeamMembers,
  crmListFollowups,
  crmListAtRiskLeads,
  crmListAvailableAttendants,
  crmListHumanCases,
  crmGetHumanCase,
  // read — acompanhamento do negócio (superfície de agente, PR 1).
  // `crmListLeadAttachments` já entrou acima, ao lado do `crmGetLeadAttachment`.
  crmListTasks,
  crmListLeadNotes,
  // read — consulta de proposta (superfície de agente, PR 2)
  crmGetProposal,
  // read — linha do tempo do negócio (ajustes, AJ-2)
  crmListLeadEvents,
  // read — contatos duplicados (ajustes, AJ-3)
  crmFindDuplicateContacts,
  // read — editar os assistentes de IA (só admin; ver `./agentes.ts`)
  crmListAiAgents,
  crmGetAiAgentVersion,
  crmGetAiAgentTurn,
  // write
  // A que consulta E marca numa chamada só vem primeiro: quando o cliente já deu
  // dia e hora, é o caminho curto, e é o que evita o turno morrer no meio (#831).
  crmFindAndBookAppointment,
  crmBookAppointment,
  crmRescheduleAppointment,
  crmCancelAppointment,
  crmConfirmAppointment,
  crmSetAppointmentOutcome,
  crmCreateLead,
  crmUpdateLead,
  crmMoveLeadStage,
  crmRetomarLead,
  // #1506 F3 — as OUTRAS pessoas do negócio: vincula/desvincula participante
  // com papel. Fica ao lado de quem escreve no card porque o vínculo é do card.
  crmLinkContactToLead,
  crmAddLeadNote,
  crmProposeLeadFieldsFromDocument,
  // Diagnóstico da empresa na ficha do contato (decisão D7: grava direto).
  crmSaveLeadDiagnosis,
  crmSendWhatsappMessage,
  // #5836 — o PRIMEIRO passo do envio de arquivo sem link público. Vem antes
  // do material de propósito: é ele que produz o `storage_path` que os dois
  // envios abaixo consomem.
  crmUploadConversationMedia,
  // #4129 — o material cadastrado da empresa, como documento. Serve ao wire
  // (API/MCP); no turno, o envio é da nativa `send_message` com `material_id`.
  crmSendMaterial,
  // Status não é mensagem: não tem destinatário nem conversa, e quem publica
  // escolhe um PÚBLICO. Vem logo depois do envio porque é a outra forma de
  // alcançar o cliente pelo mesmo número.
  crmPublishWhatsappStatus,
  crmStartConversationAndSend,
  crmCreateConversationDraft,
  // write — comentários das publicações (migration 9812). As duas de resposta
  // falam com a pessoa: críticas, marcadas uma a uma, nunca por pacote.
  crmReplyComment,
  crmPrivateReplyComment,
  crmIgnoreComment,
  crmCreateContactFromComment,
  crmAssignConversation,
  crmManageTags,
  // #3881 — a triagem da IA escolhe a FILA da conversa (módulo `setores`).
  crmSetConversationSector,
  // write — organizar a operação (W4)
  crmCreateStage,
  crmUpdateStage,
  crmArchiveStage,
  crmCreateWebhookSource,
  crmSetWebhookSourceActive,
  crmSetAutomationRuleActive,
  crmScheduleFollowup,
  crmEnrollFollowupFlow,
  crmCancelFollowup,
  crmCloseDemand,
  crmProposeReactivation,
  crmAddCaseNote,
  crmCloseHumanCase,
  crmResumeAiAttendance,
  crmDraftProposal,
  // write — envia a proposta ao cliente (Equipe pronta v2); fala com o cliente
  crmSendProposal,
  // write — acompanhamento do negócio (superfície de agente, PR 1)
  crmCreateTask,
  crmCompleteTask,
  crmUpdateTask,
  crmAddLeadNote,
  crmAttachToLead,
  crmSetNextAction,
  // Apagar (#4516): a única de tarefa que `./tarefas` não traz.
  crmDeleteTask,
  // write — registrar o pedido de parar de receber mensagem (Equipe pronta, agentes)
  crmContactOptOut,
  // write — editar os assistentes de IA: rascunho, teste, publicar, reverter
  crmSaveAiAgentDraft,
  crmTestAiAgentVersion,
  crmPublishAiAgentVersion,
  crmRollbackAiAgent,
  // handoff (special)
  crmRequestHumanHandoff,
] as unknown as ReadonlyArray<McpToolDefinition>;

// Sanity: catalogo estatico (importavel por client) deve cobrir 1:1 os handlers.
// Erro em dev se alguem adicionar handler sem atualizar catalog.ts.
if (process.env.NODE_ENV !== "production") {
  const handlerNames = new Set(allTools.map((t) => t.name));
  const catalogNames = new Set(TOOL_CATALOG.map((t) => t.name));
  for (const n of handlerNames) {
    if (!catalogNames.has(n)) {
      throw new Error(`mcp/tools: handler "${n}" ausente em lib/mcp/tools/catalog.ts`);
    }
  }
  for (const n of catalogNames) {
    if (!handlerNames.has(n)) {
      throw new Error(`mcp/tools: catalog "${n}" sem handler correspondente`);
    }
  }
}

export { VALID_TOOL_IDS };

export function getToolByName(name: string): McpToolDefinition | undefined {
  return allTools.find((t) => t.name === name);
}
