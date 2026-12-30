import type { FlexibleSchema } from "ai";
import { countTokens } from "gpt-tokenizer/encoding/o200k_base";
import type { z } from "zod";
import { describe, expect, it } from "vitest";

import {
  AGENT_TOOL_DEFS,
  SCHEDULE_FOLLOWUP_COM_NEGOCIO,
} from "@/lib/agent-engine/agent/inbound-turn";
import {
  ESQUEMA_SEM_PADRAO_PADRAO,
  esquemaParaOProvedor,
} from "@/lib/agent-engine/edge/llm/stable-prefix";
import { shapeToZodObject } from "@/lib/ai/runtime/tools";
import { allTools } from "@/lib/mcp/tools";

/**
 * CERCA DE PESO POR FERRAMENTA.
 *
 * Toda ferramenta do agente vai INTEIRA em todo passo do turno (nome, descrição e
 * esquema), e o peso cresce calado: uma frase a mais numa descrição, um `.uuid()`
 * que traz 100 tokens de regex. Medido em 2026-10-31: o catálogo pesava 30.518
 * tokens, e um terço era `pattern` e `$schema` gerados pelo zod.
 *
 * A régua é o que vai no fio: o esquema passa por `esquemaParaOProvedor` com o
 * default ÚNICO do knob (`ESQUEMA_SEM_PADRAO_PADRAO`, importado, nunca literal),
 * e conta com o tokenizer o200k_base (gpt-tokenizer, já dependência). Não é o
 * tokenizer de todo provedor — é uma régua estável para comparar consigo mesma.
 *
 * Reprova quando:
 *  - uma ferramenta não tem teto, ou um teto não tem ferramenta;
 *  - uma ferramenta passa do teto — suba o teto E reescreva o motivo;
 *  - uma ferramenta fica abaixo de 90% do teto — CATRACA: desça o teto no mesmo PR
 *    (é o que obriga a baixar os tetos no PR que virar o default do knob);
 *  - a soma passa de TETO_TOTAL.
 */

const COMENTARIOS =
  "capacidade nova (comentários do Instagram, migration 9812): o agente externo lê os comentários e decide responder em público, em privado, ignorar ou criar contato; a descrição precisa dizer os limites da rede (uma resposta, 7 dias, transmissão ao vivo) e o que `simulada` e `resposta_incerta` querem dizer, senão ele repete a resposta";

const BASE = "linha de base, medida quando a cerca nasceu (2026-10-31)";
/** Módulo opcional `amigo` (#4227): só entram no catálogo com o módulo instalado. */
const AMIGO = "módulo amigo, fora do catálogo de quem não instalou";
const FEEGOW = "módulo opcional Feegow (#4783), medido no catálogo com o módulo instalado";
/** Módulo opcional `hotelaria` (T8 do plano da hotelaria): só entram com o módulo instalado E a empresa tendo ligado. */
const FINANCEIRO =
  "ferramentas do financeiro no MCP (spec Financeiro item 4, 24/12/2026), medidas na criação; ids e datas como string validada no handler (sem `.uuid()`, que pesa ~100 cada)";
const FINANCEIRO_MOEDA =
  "financeiro em várias moedas (migration 9854, 25/12/2026): moeda, parcela n de m, referência de origem e data de pagamento; descrições curtas de propósito, medidas na mudança";
const FINANCEIRO_FASE1 =
  "Módulo Financeiro fase 1 (migration 9904, 30/12/2026): fornecedor (`supplier_id`) no lançar e no listar, filtros de direção e conta, e o saldo por conta nas leituras; medidas na mudança";
const HOTELARIA = "módulo hotelaria, fora do catálogo de quem não instalou ou não ligou (medida na criação, 2026-12-11)";
/** Editar os assistentes de IA pelo ChatGPT: só admin, nunca montadas no turno do agente. */
const EDITAR_ASSISTENTES = "editar assistentes (só admin, por aplicativo conectado); nunca montada no turno do agente";

const SUPERFICIE_DE_AGENTE =
  "capacidade nova (superfície de agente, PR 1): o agente externo e o nativo passam a registrar tarefa, nota, anexo e próxima ação por MCP; datas e responsável vão como texto e são conferidos no handler, para não pagar a expressão regular do zod";

const TETO: Readonly<Record<string, { tokens: number; motivo: string }>> = {
  "crm_list_event_types": { tokens: 227, motivo: "+23 de `tem_horarios`: sem a frase, o modelo escolhe um tipo de agenda sem horário publicado, ouve recusa e chama humano (ensaio de 17/11/2026)" },
  "crm_find_free_slots": { tokens: 1012, motivo: "merge Deskcomm 1.141 (09/12/2026): MEDIDO pelo próprio teste na árvore mesclada (1012). ArvisX +71: aceita `event_type_id` ao lado do slug (campo sem `.uuid()`, para não pagar o pattern) e ensina a repetir a chamada com `tipos_validos` na recusa de tipo desconhecido. Deskcomm +53 (#2889): cada horário traz `dia` completo, e `dia`/`dias_a_frente` aceitam null" },
  "crm_list_appointments": { tokens: 1478, motivo: BASE },
  "crm_search_contacts": { tokens: 135, motivo: BASE },
  "crm_get_contact": { tokens: 188, motivo: BASE },
  "crm_propose_contact_field": { tokens: 438, motivo: BASE },
  "crm_create_contact": {
    tokens: 473,
    // REMEDIR (merge Deskcomm 1.160.1): o upstream trouxe outra `crm_create_contact`
    // (#5900, 311 tokens, em `contacts.ts`). A chave é uma só; vale a que o catálogo registrar.
    motivo: "ferramenta nova (21/12/2026): criar contato por token com `contacts:write`, sem enviar mensagem; medida na criação",
  },
  // #4517 — os comandos de conversa, medidos na criação (2026-11-12) e remedidos
  // no Deskcomm em 2026-11-18. A ficha (`crm_update_contact`) e o encerrar
  // (`crm_close_conversation`) registrados no ArvisX são os da casa: os tetos
  // deles estão mais abaixo, com os da superfície de agente. Os comandos
  // são pequenos de propósito: um input só (o id da conversa, mais a revisão
  // opcional) e uma descrição que ensina o EFEITO, não a rota.
  "crm_pause_ai": {
    tokens: 243,
    motivo: "ferramenta nova de pausa da IA (#4517), medida na criação (2026-11-12)",
  },
  "crm_resume_ai": {
    tokens: 244,
    motivo: "ferramenta nova de retomada da IA (#4517), medida na criação (2026-11-12)",
  },
  "crm_reopen_conversation": {
    tokens: 242,
    motivo: "ferramenta nova de reabertura por token (#4517), medida na criação (2026-11-12)",
  },
  "crm_list_conversations": { tokens: 283, motivo: BASE },
  "crm_get_conversation": { tokens: 266, motivo: "+38 do bloco `ai` (superfície de agente, PR 3): sem a frase, o agente não sabe que a resposta diz se uma pessoa assumiu a conversa, nem que com `ai.paused` ele não deve responder ao cliente" },
  "crm_get_conversation_history": { tokens: 324, motivo: "+31 (ArvisX, 14/12/2026): a descrição anuncia status, delivered_at, read_at e error_code por mensagem, para o agente externo conferir a entrega de um template sem a chave de serviço. merge Deskcomm 1.141 (09/12/2026): ESTIMADO somando os dois lados, não medido — rode o teste e cole a tabela que ele imprime. +10 (revisão 20/11, item 2.32): a descrição diz que o id e o nome de outro token só saem para gerente, para o agente não tratar o `null` como defeito. +22 da frase que avisa que cada mensagem traz `author` (cliente, ia, agente, equipe ou sistema) e `channel` (ajustes, AJ-2): sem ela o agente não sabe que pode separar o que a equipe disse do que a IA disse. +21 de `agente` e `is_self` (ajustes, AJ-4): sem a frase o agente externo não sabe que a própria fala vem marcada, e a confunde com a de outra integração. Deskcomm +37 (#4077): a descrição diz que cada mensagem traz sent_by_user_id e sent_by_user_name" },
  "crm_get_queue_status": { tokens: 83, motivo: BASE },
  "crm_count_conversations": { tokens: 117, motivo: "#4996 (item 2): ferramenta nova, só leitura, 1 filtro (status). Conta conversas por status sem paginar crm_list_conversations (que traz prévia de mensagem). Medido, não somado à mão" },
  "crm_list_leads": { tokens: 602, motivo: "+11 (revisão 20/11, item 2.27): o campo `tag` diz que a comparação ignora caixa, para o modelo não repetir a busca em cada grafia; +91 de cinco filtros (ajustes, AJ-2): criados desde, na etapa atual desde, sem atividade desde, com tag e sem tag. Os instantes vão como texto sem `.min()`/`.max()` e são conferidos no handler, para não pagar a expressão regular do zod" },
  "crm_get_lead": { tokens: 202, motivo: BASE },
  "crm_count_leads": { tokens: 356, motivo: "#4996: ganhou por_etapa (+31 tokens) e a descrição passou a dizer que por_etapa traz só o stage_id, em vez de 'nunca ids' (+8, pedido do mantenedor no #5192): com ele o agente conta todas as etapas de um funil numa chamada, em vez de uma chamada por etapa (ou de paginar crm_list_leads). Base: 317 da ferramenta nova (3 filtros — funil, etapa, status —, sem responsável, de propósito, para pesar menos)" },
  "crm_get_lead_attachment": {
    tokens: 518,
    motivo:
      "#4544: a leitura devolve url_assinada de vida curta (+105) — a descrição precisa dizer QUANDO entregar o arquivo (voucher, contrato, foto de documento) e que o link EXPIRA, senão o agente promete um endereço que morre; e continua dizendo que imagem/binário NÃO é transcrito e que o teto é por chamada",
  },
  "crm_list_pipelines": { tokens: 118, motivo: "#4667: a descrição passou a dizer que a lista traz os CAMPOS do funil (key/label/type/escopo/options[].value) e que em `custom_fields` se usa a key daí; sem isso o agente inventava a chave" },
  "crm_get_pipeline_forecast": { tokens: 299, motivo: "#4322: a descrição passou a dizer que `truncado: true` marca valores parciais quando o funil passa do teto de leitura; sem isso o agente apresenta um recorte como o total. +18 de `vencidos`, que já está somado em meses e totais; sem isso o agente soma de novo" },
  "crm_search_knowledge": { tokens: 250, motivo: BASE },
  "crm_list_knowledge_sources": { tokens: 86, motivo: BASE },
  "crm_list_improvement_proposals": { tokens: 85, motivo: BASE },
  "crm_get_org_memory": { tokens: 114, motivo: BASE },
  "crm_save_org_memory": { tokens: 296, motivo: "a descrição diz que `pendente_de_aprovacao` decide se a anotação já vale ou espera uma pessoa aprovar; medida em 2026-12-23" },
  // Editar os assistentes de IA (só admin, por um aplicativo conectado como o
  // ChatGPT). Pesam aqui porque a cerca mede `allTools` inteira; no turno do
  // agente nenhuma é montada (`apenasHumano`, `lib/ai/runtime/tools.ts`).
  "crm_list_ai_agents": { tokens: 115, motivo: EDITAR_ASSISTENTES },
  "crm_get_ai_agent_version": { tokens: 294, motivo: EDITAR_ASSISTENTES },
  "crm_get_ai_agent_turn": { tokens: 265, motivo: EDITAR_ASSISTENTES },
  "crm_save_ai_agent_draft": { tokens: 1042, motivo: "editar assistentes: +478 com `configuracoes` (modelo, voz, ferramentas, passar para pessoa, dividir, imagens), +4 com o provedor aimlapi no enum, +23 com `agente_decide` no enum de `voz_quando` e a frase que diz ao modelo o que ele faz (#4228); nunca montada no turno do agente" },
  "crm_test_ai_agent_version": { tokens: 406, motivo: EDITAR_ASSISTENTES },
  "crm_publish_ai_agent_version": { tokens: 264, motivo: EDITAR_ASSISTENTES },
  "crm_rollback_ai_agent": { tokens: 235, motivo: EDITAR_ASSISTENTES },
  "crm_list_contact_orders": { tokens: 234, motivo: BASE },
  "crm_search_products": { tokens: 362, motivo: BASE },
  "crm_get_honorarios_contrato": { tokens: 253, motivo: BASE },
  "crm_list_honorarios_parcelas": { tokens: 222, motivo: BASE },
  "crm_preparar_proposta": { tokens: 132, motivo: BASE },
  "crm_describe_external_data": { tokens: 300, motivo: BASE },
  "crm_query_external_data": { tokens: 641, motivo: BASE },
  "crm_consultar_receita": { tokens: 403, motivo: BASE },
  "crm_list_privacy_requests": { tokens: 248, motivo: BASE },
  "crm_get_prospecting_site_audit": { tokens: 220, motivo: BASE },
  "crm_list_comments": { tokens: 330, motivo: COMENTARIOS + " +9 na 9841: o filtro `estado` ganhou `sugerido` e `com_a_equipe`, os estados do agente de comentários, para a fila de sugestões ser filtrável pelo MCP; +10 na 9842: a descrição diz que a lista traz também a página do Facebook (campo `rede`), senão o agente externo supõe que todo comentário é do Instagram" },
  "crm_get_comment": { tokens: 192, motivo: COMENTARIOS },
  "crm_reply_comment": { tokens: 281, motivo: COMENTARIOS },
  "crm_private_reply_comment": { tokens: 311, motivo: COMENTARIOS },
  "crm_ignore_comment": { tokens: 216, motivo: COMENTARIOS },
  "crm_create_contact_from_comment": { tokens: 479, motivo: COMENTARIOS },
  "crm_list_stages": { tokens: 330, motivo: "+57 de description e agent_stage_hint no retorno (#4319, recorte do #3915): o Operador precisa do CRITÉRIO da etapa para decidir para onde mover o card; +18 do parâmetro opcional incluir_fluxos e do campo fluxos na descrição (#6436, #6528): os fluxos de follow-up da etapa só vêm para quem pede" },
  "crm_list_tags": { tokens: 111, motivo: BASE },
  "crm_list_message_templates": { tokens: 146, motivo: BASE },
  "crm_render_message_template": { tokens: 597, motivo: BASE },
  "crm_list_webhook_sources": { tokens: 82, motivo: BASE },
  "crm_list_webhook_source_events": { tokens: 229, motivo: BASE },
  "crm_get_channel_status": { tokens: 94, motivo: "#5427, @diogoamorim2: estado da conexão de cada número, sem entrada; só leitura" },
  "crm_get_funnel_report": { tokens: 650, motivo: "ferramenta nova: o relatório do funil num período, para quem gerencia (`apenasHumano`, papel manager, fora do turno do agente). A descrição carrega a régua: o que mede, o que NÃO mede, o formato das datas e que a origem é dado de terceiro. +94 da revisão a frio, MEDIDO pelo próprio teste: a descrição passou a dizer que período já encerrado sai APROXIMADO (e onde a resposta diz o que distorce), os dois motivos de `taxa null`, e que a origem pode conter o que alguém digitou ali (2026-12-22). +15 da prova por chamada real, MEDIDO pelo próprio teste: um cliente de verdade apresentou a taxa de uma passagem como a conversão do funil, e a lista do que NÃO mede passou a abrir com a taxa do funil inteiro (2026-12-22). +0 da taxa do funil inteiro, MEDIDO pelo próprio teste: o relatório passou a dar essa taxa (`taxa_do_funil`), e a descrição foi reescrita no mesmo peso, com a definição no lugar do item que dizia não medi-la (2026-12-23)" },
  "crm_get_ignored_device_messages": { tokens: 228, motivo: "mensagens do aparelho a ignorar, por canal: leitura da lista; só administrador, fora do turno do agente (`apenasHumano`)" },
  "crm_set_ignored_device_messages": { tokens: 362, motivo: "mensagens do aparelho a ignorar, por canal: grava a lista (texto que a mensagem contém); só administrador, fora do turno do agente (`apenasHumano`)" },
  "crm_list_automation_rules": { tokens: 99, motivo: BASE },
  "crm_list_automation_runs": { tokens: 229, motivo: BASE },
  "crm_list_team_members": { tokens: 154, motivo: BASE },
  "crm_list_followups": { tokens: 472, motivo: BASE },
  "crm_list_at_risk_leads": {
    tokens: 255,
    motivo:
      "+6 da dica do argumento (o contact_id do item), devolvida quando o nome da ferramenta de retorno saiu da descrição: o Operador e o MCP externo dependem dela",
  },
  "crm_list_available_attendants": {
    tokens: 187,
    motivo:
      "+4 do campo capacity_unlimited (#5601) e +4 do campo online_any_time (A29 parte 2): o agente e o MCP externo precisam saber que capacity não vale para quem está sem limite e que a jornada não vale para quem recebe a qualquer hora",
  },
  "crm_list_human_cases": { tokens: 149, motivo: BASE },
  "crm_get_human_case": { tokens: 208, motivo: BASE },
  "crm_find_and_book_appointment": { tokens: 1242, motivo: "merge Deskcomm 1.141 (09/12/2026): ESTIMADO somando os dois lados, não medido — rode o teste e cole a tabela que ele imprime. ArvisX +87: aceita `event_type_id` ao lado do slug (campo sem `.uuid()`) e ensina a repetir a chamada com `tipos_validos`; Deskcomm +127: a sala (`space_id`, #5225)" },
  "crm_book_appointment": { tokens: 1330, motivo: "+127 da sala (`space_id`, #5225), medido no Deskcomm" },
  "crm_reschedule_appointment": { tokens: 610, motivo: "DES-1952: ganhou `idempotency_key` opcional (+38) — repetir a remarcação com a mesma chave não remarca de novo, no local e no Amigo (pedido do DeskVoice, R7). Base: 572" },
  "crm_cancel_appointment": { tokens: 275, motivo: BASE },
  "crm_confirm_appointment": { tokens: 318, motivo: BASE },
  "crm_set_appointment_outcome": { tokens: 263, motivo: BASE },
  "crm_delete_task": {
    tokens: 194,
    motivo:
      "ferramenta exclusiva do #4516 (a main nao tem esta): exclusao pelo MCP, medida na criacao (2026-11-12); +8 quando a descricao passou a apontar para `crm_update_task` com status done (2026-11-30). No ArvisX quem conclui e `crm_complete_task`",
  },
  "crm_create_lead": { tokens: 1003, motivo: "referencia_externa (Spec 25 R5): +70 do item escolhido e do funil opcional; a forma é conferida por refine, sem padrão no esquema" },
  "crm_update_lead": {
    tokens: 966,
    motivo:
      "#4666: a descrição diz que `tags` SUBSTITUI a lista inteira, e entram `tags_adicionar`/`tags_remover` — sem essas palavras o agente apagava etiqueta acreditando acrescentar",
  },
  "crm_move_lead_stage": { tokens: 424, motivo: "+44 (ArvisX, 14/12/2026): a descrição ensina o caminho da venda paga que segue para outro funil — mover para a etapa de ganho, e a automação de ganho (#2769) abre o card no outro funil com o original ganho; sem a frase o agente só via o \"proibido\" e trocava de funil por fora, encerrando a venda" },
  "crm_link_contact_to_lead": { tokens: 508, motivo: "ferramenta nova (#1506 F3): vincula/desvincula pessoa ao negócio com papel; a descrição diz que o contato principal é recusado, que repetir atualiza o papel em vez de duplicar e que o agente nunca inventa o contact_id — medido na criação (2026-12-12)" },
  "crm_add_lead_note": { tokens: 221, motivo: "ferramenta nova: anotação de texto livre na linha do tempo do negócio; medida na criação (2026-12-29)" },
  "crm_retomar_lead": { tokens: 394, motivo: BASE },
  "crm_propose_lead_fields_from_document": { tokens: 583, motivo: BASE },
  "crm_save_lead_diagnosis": { tokens: 353, motivo: "capacidade nova (#4632, decisão D7): o agente qualificador grava o diagnóstico da empresa na ficha; a descrição diz QUANDO usar (o que ele concluiu da empresa, só do contato da conversa), que grava DIRETO com o selo e que não serve para dado pessoal nem para copiar a fala do cliente" },
  "crm_send_whatsapp_message": {
    tokens: 367,
    motivo:
      "#5034 + #5284 mensagens institucionais: +47 tokens do campo opcional `dispatch_mode` (operational|institutional) para aviso sem efeitos colaterais no atendimento (medido em 367 vs 320)",
  },
  // #4129 — capacidade de WIRE que envia o material da empresa como documento.
  // O peso é quase todo a descrição: é ela que ensina o integrador que o
  // arquivo NÃO é lido nem resumido. Medido na criação (2026-11-06), sem gordura.
  "crm_solicitar_pagamento": { tokens: 364, motivo: "cobrar na conversa (ADR-0009), medida na criação (2026-12-29)" },
  "crm_send_material": { tokens: 407, motivo: "material da empresa no caminho de mídia (#4129), medida na criação (2026-11-06)" },
  // #5836 — a capacidade de WIRE que faltava: sobe o arquivo que o próprio
  // integrador gerou e devolve o `storage_path` do envio. O peso é a descrição
  // (a que ensina o par upload → envio) e os quatro campos; medido na criação
  // em 304, sem gordura.
  "crm_upload_conversation_media": {
    tokens: 304,
    motivo: "ferramenta nova (#5836): upload de mídia por base64 na conversa, a primeira metade do envio sem link público; medida na criação (2026-12-07)",
  },
  "crm_publish_whatsapp_status": { tokens: 464, motivo: "ferramenta nova do módulo opcional status_whatsapp (#3463), medida na criação (2026-11-10); só é oferecida com o módulo ligado" },
  "crm_start_conversation_and_send": {
    tokens: 634,
    motivo: "phone_whatsapp opcional para o cadastro novo (DES-1950), medido em 2026-11-26",
  },
  "crm_create_conversation_draft": { tokens: 411, motivo: BASE },
  "crm_set_conversation_sector": { tokens: 383, motivo: "capacidade nova (#3881): a triagem da IA escolhe a FILA da conversa; a descrição precisa nomear os setores de exemplo e as recusas, senão o modelo tenta resolver fila com crm_assign_conversation (que é dono, não setor)" },
  "crm_assign_conversation": { tokens: 380, motivo: "+26 da frase que diz ao modelo que atribuir não interrompe o próprio turno e pode ir junto com a passagem (#3926, veio da main)" },
  "crm_manage_tags": { tokens: 229, motivo: BASE },
  "crm_create_stage": { tokens: 212, motivo: BASE },
  "crm_update_stage": { tokens: 611, motivo: BASE },
  "crm_archive_stage": { tokens: 454, motivo: BASE },
  "crm_create_webhook_source": { tokens: 363, motivo: BASE },
  "crm_set_webhook_source_active": { tokens: 199, motivo: BASE },
  "crm_set_automation_rule_active": { tokens: 232, motivo: BASE },
  "crm_schedule_followup": { tokens: 539, motivo: BASE },
  "crm_enroll_followup_flow": { tokens: 365, motivo: BASE },
  "crm_cancel_followup": { tokens: 254, motivo: BASE },
  "crm_close_demand": { tokens: 244, motivo: BASE },
  "crm_propose_reactivation": { tokens: 204, motivo: BASE },
  "crm_add_case_note": { tokens: 216, motivo: BASE },
  "crm_close_human_case": { tokens: 246, motivo: BASE },
  "crm_resume_ai_attendance": { tokens: 228, motivo: BASE },
  "crm_draft_proposal": { tokens: 1059, motivo: BASE },
  "crm_request_human_handoff": { tokens: 583, motivo: BASE },
  "crm_list_tasks": { tokens: 606, motivo: `${SUPERFICIE_DE_AGENTE}; +demanda_id, due_from e due_to do Deskcomm (#4838) — merge Deskcomm 1.141 (09/12/2026): MEDIDO pelo próprio teste na árvore mesclada` },
  "crm_create_task": { tokens: 563, motivo: `${SUPERFICIE_DE_AGENTE}; +demanda_id do Deskcomm (#4838) — merge Deskcomm 1.141 (09/12/2026): MEDIDO pelo próprio teste na árvore mesclada` },
  "crm_complete_task": { tokens: 206, motivo: SUPERFICIE_DE_AGENTE },
  "crm_update_task": { tokens: 437, motivo: `${SUPERFICIE_DE_AGENTE}; +title, description, priority e demanda_id do Deskcomm (#4838) — merge Deskcomm 1.141 (09/12/2026): MEDIDO pelo próprio teste na árvore mesclada` },
  "crm_list_lead_notes": { tokens: 325, motivo: SUPERFICIE_DE_AGENTE },
  "crm_add_lead_note": { tokens: 247, motivo: SUPERFICIE_DE_AGENTE },
  "crm_list_lead_attachments": { tokens: 194, motivo: SUPERFICIE_DE_AGENTE },
  "crm_attach_to_lead": { tokens: 428, motivo: SUPERFICIE_DE_AGENTE },
  "crm_set_next_action": { tokens: 233, motivo: SUPERFICIE_DE_AGENTE },
  "crm_close_conversation": { tokens: 261, motivo: "capacidade nova (ajustes, AJ-1): o agente fecha a conversa que ficou sem resposta, sem falar com o cliente; a descrição diz o que ela NÃO fecha (chamado, negócio) para o modelo não a confundir com as duas que já existem; +15 (revisão 20/11, item 2.31): a descrição avisa que ela fecha também a conversa que uma pessoa assumiu, porque a régua de controle da tela não vale para token; +11 (decisão do dono em 23/11, que troca a de 20/11): a descrição passa a dizer que ela NÃO fecha conversa assumida por uma pessoa e que nesse caso recusa" },
  "crm_contact_opt_out": { tokens: 326, motivo: "capacidade nova (Equipe pronta, agentes): o agente registra o pedido de parar de receber mensagem que a regra de texto da ingestão não pegou; a descrição separa pedido claro de pausa ('agora não') e diz que a ferramenta já envia a despedida e encerra o turno, para o modelo não escrever por cima" },
  "crm_get_proposal": { tokens: 338, motivo: "capacidade nova (superfície de agente, PR 2): o agente consulta status, validade, itens, valor e link do PDF de uma proposta; a descrição lista os status porque o modelo os recebe como estão no banco" },
  "crm_list_lead_events": { tokens: 504, motivo: "+10 (revisão 20/11, item 2.32): a descrição diz que o id e o nome de outro token só saem para gerente. +24 (revisão 20/11, item 2.28): a descrição diz que a página pode vir vazia com `has_more` e que o autor `nao_registrado` da troca de responsável nunca casa o filtro `author`; capacidade nova (ajustes, AJ-2): a linha do tempo de um negócio ou de um funil por MCP, com filtro de período, tipo e autor. A descrição diz o que não entra (mensagem) e que a página pode vir menor que o limite, porque o modelo pararia de paginar numa página curta. +7 de `is_self` (ajustes, AJ-4): diz ao agente que a linha feita por ele vem marcada" },
  "crm_find_duplicate_contacts": { tokens: 201, motivo: "capacidade nova (ajustes, AJ-3): os grupos de contatos que parecem a mesma pessoa. A descrição diz que `nome_parecido` é sugestão e não prova, porque é o motivo que junta gente diferente" },
  "crm_update_contact": { tokens: 500, motivo: "capacidade nova (Equipe pronta v2): o agente grava direto no cadastro do contato; são 13 campos opcionais (nome, e-mail, outro telefone, documento, nascimento, sete de endereço e os personalizados), todos como texto simples e conferidos no handler, para não pagar a expressão regular do zod; +32 de dizer que só preenche campo vazio e que o preenchido volta em `campos_ja_preenchidos` (revisão de 20/11, item 2.3): sem a frase o modelo promete ao cliente uma troca que a ferramenta não faz" },
  "crm_send_proposal": { tokens: 335, motivo: "capacidade nova (Equipe pronta v2): o agente envia a proposta; um argumento só, e a descrição lista as recusas porque é por elas que o modelo decide o que dizer ao cliente; +23 da recusa `proposta_mudou` (revisão de 20/11, itens 2.1 e 2.9): o envio só sai da revisão conferida e uma vez só, e o modelo precisa saber que deve consultar antes de repetir; +19 de dizer que o envio sem aprovação só vale na conversa com o próprio cliente (item 2.4): sem a frase, o chamador de fora de um atendimento só descobriria pela recusa" },
  "get_lead_context": { tokens: 46, motivo: BASE },
  "send_message": { tokens: 454, motivo: "Medição do merge (#4129 + Spec 25 R4): `material_id` e a descrição do anexo da empresa entram no envio nativo ANTES da `imagem_url`, cujo bloco já estava na main — 422 é o peso real dos dois, não a soma dos dois tetos; +32 do campo `citando` (#4880, ponto 2), MEDIDO pelo próprio teste: o modelo precisa do rótulo no esquema, e a descrição foi encurtada ao mínimo que ainda diz de onde ele vem e o que acontece sem ele" },
  "update_lead_state": { tokens: 240, motivo: BASE },
  "schedule_followup": { tokens: 200, motivo: BASE },
  "save_lead_note": { tokens: 229, motivo: BASE },
  "get_lead_note": { tokens: 99, motivo: BASE },
  "search_knowledge": { tokens: 131, motivo: BASE },
  // #4133: nasceu com o modo `leitura_direta` (índice no contexto + leitura do
  // documento pelo id). Entra no lugar da busca quando o agente escolhe o modo;
  // o teto é o da primeira medição, sem gordura.
  "ler_documento": { tokens: 142, motivo: "ferramenta nova do modo leitura_direta (#4133), medida na criação (2026-11-06)" },
  "request_human_handoff": { tokens: 510, motivo: BASE },
  "read_skill_reference": { tokens: 154, motivo: BASE },
  "open_human_case": { tokens: 384, motivo: BASE },
  "provide_case_update": { tokens: 102, motivo: BASE },
  "send_template": { tokens: 227, motivo: BASE },
  "schedule_followup (com negócio)": { tokens: 314, motivo: BASE },
  "crm_hotelaria_reservas_do_hospede": { tokens: 272, motivo: HOTELARIA },
  "crm_hotelaria_disponibilidade": { tokens: 357, motivo: HOTELARIA },
  "financeiro_contas_e_categorias": { tokens: 186, motivo: FINANCEIRO_FASE1 },
  "financeiro_resumo": { tokens: 212, motivo: FINANCEIRO_FASE1 },
  "financeiro_listar_lancamentos": { tokens: 406, motivo: FINANCEIRO_FASE1 },
  "financeiro_lancar": { tokens: 684, motivo: FINANCEIRO_FASE1 },
  "financeiro_dar_baixa": { tokens: 280, motivo: FINANCEIRO_MOEDA },
  "financeiro_estornar": { tokens: 193, motivo: FINANCEIRO },
  "financeiro_editar_pendente": { tokens: 165, motivo: FINANCEIRO_MOEDA },
  "financeiro_cancelar": { tokens: 166, motivo: FINANCEIRO_MOEDA },
  "crm_amigo_attendance_cancel": { tokens: 312, motivo: AMIGO },
  "crm_amigo_attendance_create": { tokens: 460, motivo: AMIGO },
  "crm_amigo_attendance_reschedule": { tokens: 595, motivo: AMIGO },
  "crm_amigo_attendance_status": { tokens: 315, motivo: AMIGO },
  "crm_amigo_attendances": { tokens: 465, motivo: AMIGO },
  "crm_amigo_calendar": { tokens: 379, motivo: AMIGO },
  "crm_amigo_doctor_dates": { tokens: 738, motivo: AMIGO },
  "crm_amigo_doctors_available": { tokens: 238, motivo: AMIGO },
  "crm_amigo_doctors": { tokens: 115, motivo: AMIGO },
  "crm_amigo_events": { tokens: 185, motivo: AMIGO },
  "crm_amigo_insurance_plans": { tokens: 210, motivo: AMIGO },
  "crm_amigo_insurance_products": { tokens: 134, motivo: AMIGO },
  "crm_amigo_insurances": { tokens: 149, motivo: AMIGO },
  "crm_amigo_link_patient": { tokens: 366, motivo: AMIGO },
  "crm_amigo_patient_attendances": { tokens: 573, motivo: AMIGO },
  "crm_amigo_patient_birthdays": { tokens: 140, motivo: AMIGO },
  "crm_amigo_patient_create": { tokens: 634, motivo: AMIGO },
  "crm_amigo_patient_doctors": { tokens: 260, motivo: AMIGO },
  "crm_amigo_patient_get": { tokens: 258, motivo: AMIGO },
  "crm_amigo_patient_search": { tokens: 284, motivo: AMIGO },
  "crm_amigo_patient_update": { tokens: 648, motivo: AMIGO },
  "crm_amigo_places": { tokens: 158, motivo: AMIGO },
  "crm_amigo_specialties": { tokens: 144, motivo: AMIGO },
  "crm_feegow_consultar_unidades": { tokens: 96, motivo: FEEGOW },
  "crm_feegow_consultar_locais": { tokens: 98, motivo: FEEGOW },
  "crm_feegow_consultar_profissionais": { tokens: 96, motivo: FEEGOW },
  "crm_feegow_consultar_especialidades": { tokens: 98, motivo: FEEGOW },
  "crm_feegow_consultar_procedimentos": { tokens: 99, motivo: FEEGOW },
  "crm_feegow_consultar_convenios": { tokens: 101, motivo: FEEGOW },
  "crm_feegow_consultar_planos": { tokens: 99, motivo: FEEGOW },
  "crm_feegow_consultar_buscar_paciente": { tokens: 237, motivo: FEEGOW },
  "crm_feegow_consultar_cadastro_paciente": { tokens: 232, motivo: FEEGOW },
  "crm_feegow_consultar_medicos_paciente": { tokens: 532, motivo: FEEGOW },
  "crm_feegow_consultar_consultas_paciente": { tokens: 531, motivo: FEEGOW },
  "crm_feegow_consultar_profissionais_disponiveis": { tokens: 374, motivo: FEEGOW },
  "crm_feegow_consultar_calendario": { tokens: 467, motivo: FEEGOW },
  "crm_feegow_consultar_vagas": { tokens: 479, motivo: FEEGOW },
  "crm_feegow_marcar_consulta": { tokens: 829, motivo: FEEGOW },
};

// 29952 até 2026-11-05; +142 com `ler_documento` (#4133), que só é montada no
// modo `leitura_direta` — nunca junto de `search_knowledge`; +54 com `imagem_url`
// no `send_message` (Spec 25 R4, #3276); +464 com `crm_publish_whatsapp_status`
// (#3463), que só entra no catálogo com o módulo `status_whatsapp` ligado; +37 na
// descrição de `crm_get_conversation_history`, que passou a dizer o AUTOR da
// mensagem (#4077).
// +638 com o material da empresa (#4129): 231 do `send_message` (o `material_id`
// e a sua descrição) e 407 da capacidade de wire `crm_send_material`, que entra
// no catálogo lido pelo integrador.
// O total é MEDIDO no merge com a main (31362 = 30724 medidos nela + 638 deste
// PR, remedido em 2026-11-14), não somado à mão.
// +7760 com as 23 ferramentas `crm_amigo_*` (#4227), que só entram no catálogo com
// o módulo `amigo` instalado. MEDIDO no merge com a main: 39122 = 31362 + 7760
// (2026-11-16).
// +65 com `referencia_externa` no `crm_create_lead` (#3328). MEDIDO no merge com a
// main: 39187 = 39122 + 65 (2026-11-16).
// +353 com `crm_save_lead_diagnosis` (#4632), o diagnóstico da empresa gravado
// na ficha pelo agente da prospecção. MEDIDO no merge com a main: 39537 = 39187 + 350
// (2026-11-16; o PR media +353 contra uma main mais velha).
// +672 com os documentos do negócio (#4544): 259 de `crm_list_lead_attachments`
// e 413 de `crm_get_lead_attachment`. MEDIDO no merge com a main: 40209 = 39537 + 672
// (2026-11-17, main de `0652fa6866`).
// +55 na descrição de `crm_list_pipelines`, que passou a dizer que a lista traz
// os CAMPOS do funil (#4667) — é o delta medido naquela entrada (63 → 118).
// +149 no `crm_update_lead` (#4666), que passou a dizer que `tags` substitui a
// lista inteira e ganhou `tags_adicionar`/`tags_remover`. MEDIDO no merge com a
// main pós-#4886 e #4684: 40675 (2026-11-18).
// +2556 com as três ferramentas de tarefa (#4838): 736 de `crm_create_task`, 901 de
// `crm_list_tasks` e 919 de `crm_update_task`. MEDIDO no merge com a main de 19/11
// (que já tinha 40730): 43286 (2026-11-19), não somado à mão.
// +2594 com as 7 ferramentas de editar os assistentes de IA (#4805; só admin, pelo
// ChatGPT; nenhuma vai para o turno do agente): 2116 das ferramentas e 478 de
// `configuracoes` no rascunho. MEDIDO no merge com a main de 20/11 (`4c7f1f2fd9`):
// 45880 = 43286 + 2594 (2026-11-20), não somado à mão.
// +39 de `crm_send_whatsapp_message` com media_storage_path e media_filename (#5034).
// MEDIDO no merge com a main de 20/11: 45919 = 45880 + 39 (2026-11-20), não somado à mão.
// +1.612 com as cinco ferramentas de #4517 (627 + 243 + 244 + 256 + 242), MEDIDO
// neste head em 2026-11-18 contra a main de então. MEDIDO de novo no merge com a
// main de 2026-11-22 (`b6c92fba97`, que já tinha 45919): 47531 = 45919 + 1612.
// +31 do `por_etapa` em `crm_count_leads` (#4996). MEDIDO no rebase sobre a main de
// 2026-11-23 (`da918574d`, que tinha 47531): 47562 = 47531 + 31, não somado à mão.
// +117 de `crm_count_conversations` (#4996, item 2). MEDIDO neste head sobre a main de
// 2026-11-24 (`ceaa51d67`, que tinha 47562): 47679 = 47562 + 117, não somado à mão.
// +8 da descrição de `crm_count_leads` corrigida (por_etapa traz stage_id). MEDIDO: 47687 = 47679 + 8.
// +431 com as DUAS ferramentas de tarefa que a main ainda não tem (#4516): 245 de
// `crm_complete_task` e 186 de `crm_delete_task`. As outras três da família
// (`list/create/update`) são as da main (#4838) e já estão contadas acima — o
// `lib/mcp/tools/tarefas.ts` deste PR é byte a byte o da main. MEDIDO na árvore
// mesclada com a main de 2026-11-24 (`4375600d37`, que já tinha 47687), não somado
// à mão: 48118 = 47687 + 431 (o teste imprime a tabela com a soma medida).
// +254 da sala em `crm_book_appointment` e `crm_find_and_book_appointment` (#5225, @paulolimajr77).
// MEDIDO no merge com a main de 2026-11-24 (`a33492d523`, que tinha 47687): 47941 = 47687 + 254,
// não somado à mão.
// +41 do `phone_whatsapp` em `crm_start_conversation_and_send` (DES-1950). MEDIDO neste
// head sobre a main de 2026-11-26 (`b2b5d4c0d`, que tinha 47945): 47986 = 47945 + 41.
// +38 do `idempotency_key` em `crm_reschedule_appointment` (DES-1952, #5300). MEDIDO no merge
// com a main de 2026-11-27 (`f28f722ae5`, que tinha 47986): 48024 = 47986 + 38, não somado à mão.
// +47 do `dispatch_mode` opcional em `crm_send_whatsapp_message` (#5284, mensagens
// institucionais). MEDIDO no merge com a main de 2026-11-27 (`127390e21e`, que tinha 48024).
// +459 em `crm_close_conversation` com as pré-condições de encerramento seguro condicional
// (#5311, @fcostamil-hub). MEDIDO no merge com a main de 2026-11-27 (`795f5f2379`, que tinha
// 48071): 48530 = 48071 + 459, não somado à mão.
// +431 das DUAS ferramentas de tarefa do #4516 (`crm_complete_task`/`crm_delete_task`), que a
// main ainda não tem; e +94 da `crm_get_channel_status` nova (#5427, @diogoamorim2). MEDIDO na
// árvore mesclada com a main de 2026-11-29 (`57fcf8d0e`, que tinha 48530), não somado à mão
// (o teste imprime a tabela com a soma medida): 49055 = 48530 + 431 + 94.
// −245 de `crm_complete_task`, que saiu (uma família de ferramentas de tarefa só:
// concluir é `crm_update_task` com status), e +8 da descrição de `crm_delete_task`.
// MEDIDO pelo próprio teste no head `fb76893fb4` + o conserto (2026-11-30), não
// somado à mão: 48818.
// +228 e +362 das DUAS ferramentas de "mensagens do aparelho a ignorar" (`crm_get_`/`crm_set_ignored_device_messages`),
// só de administrador. MEDIDO pelo próprio teste sobre a main de 2026-12-02 (`9de46c2c91`, que tinha 48818),
// não somado à mão: 49408 = 48818 + 228 + 362.
// +53 de `crm_find_free_slots` (#2889: cada horário passa a trazer `dia` completo, e `dia`/
// `dias_a_frente` aceitam null do modelo). MEDIDO pelo próprio teste neste head: a soma sem
// esta mudança media 49433 (o teto anterior, 49437, já estava 4 acima da medida), e 49486.
// +23 de `agente_decide` no enum de `voz_quando` do rascunho (#4228). O campo `falar`
// do `send_message` NÃO conta aqui: ele só entra no turno do agente em modo
// `agente_decide` (`CAMPO_FALAR`, fora de `AGENT_TOOL_DEFS`). MEDIDO pelo próprio teste
// na árvore do PR, não somado à mão: 49456 = 49433 (medido na main) + 23.
// Os dois crescimentos convivem no merge da onda 3846: +53 do #2889 e +23 do #4228 sobre a
// MESMA base (49433). MEDIDO pelo próprio teste na árvore mesclada (o total impresso na
// falha do `TETO_TOTAL = 0` foi 49509), não somado à mão: 49509 = 49433 + 53 + 23.
// +32 do campo `citando` do `send_message` (#4880, ponto 2) — a citação é opcional e o
// esquema é o único jeito de o modelo saber que o campo existe. MEDIDO pelo próprio teste
// nesta árvore (o total impresso na falha foi 49541), não somado à mão: 49541 = 49509 + 32.
// +304 de `crm_upload_conversation_media` (#5836). MEDIDO pelo próprio teste
// nesta árvore, não somado à mão: 49845 = 49541 + 304.
// Merge Deskcomm 1.141 no ArvisX (09/12/2026): o ArvisX estava em 37326 e o
// Deskcomm em 49845, cada um sobre a sua árvore. A soma abaixo é a dos tetos da
// tabela mesclada era 53441 (estimado). MEDIDO pelo próprio teste na árvore
// mesclada, não somado à mão: 53548 (+107 sobre a estimativa: `crm_find_free_slots`
// +29, `crm_list_tasks` +46, `crm_create_task` +43, `crm_update_task` +17 — os
// campos dos dois lados juntos pesam mais que a soma das diferenças estimada).
// Merge Deskcomm 1.145 (11/12/2026): +272 e +357 das duas leituras da hotelaria
// (`crm_hotelaria_reservas_do_hospede` e `crm_hotelaria_disponibilidade`), que o
// upstream somou ao seu teto. MEDIDO pelo próprio teste: 54177 = 53548 + 272 + 357.
// Comentários da página do Facebook (9842, 14/12/2026): +10 de `crm_list_comments`.
// MEDIDO pelo próprio teste: 54196 = 54186 + 10.
// ArvisX 14/12/2026: +44 de `crm_move_lead_stage` (o caminho do ganho que continua
// noutro funil) e +31 de `crm_get_conversation_history` (campos de entrega).
// MEDIDO pelo próprio teste: 54271 = 54196 + 44 + 31.
// +473 de `crm_create_contact` (21/12/2026). MEDIDO pelo próprio teste nesta árvore
// (o total impresso na falha foi 54744): 54744 = 54271 + 473.
// +1504 das seis ferramentas do financeiro (24/12/2026). MEDIDO pelo próprio teste:
// 56248 = 54744 + 130 + 166 + 320 + 443 + 252 + 193.
// Merge Deskcomm 1.160.1 (26/12/2026) — ESTIMADO, NÃO MEDIDO: os tetos abaixo
// ainda precisam ser REMEDIDOS pelo próprio teste na árvore mesclada (rodar e
// colar a tabela impressa na falha). Do upstream entraram: +508 de
// `crm_link_contact_to_lead` (#1506 F3); +105 de `crm_get_lead_attachment` (URL
// assinada, #4544); +18 de `vencidos` em `crm_get_pipeline_forecast`; +18 de
// `incluir_fluxos` em `crm_list_stages` (#6436); +4368 das 15 ferramentas do
// Feegow (#4783). Estimativa: 61265 = 56248 + 508 + 105 + 18 + 18 + 4368.
// Ficaram de fora da conta e também pedem remedição: `crm_create_contact` (o
// ArvisX tem 473 em `criar-contato.ts`; o upstream trouxe a sua, 311, em
// `contacts.ts`) e o +6 do upstream em `crm_list_lead_attachments` (a do ArvisX,
// 194, é a registrada).
// Merge Deskcomm bccfc29e8d (26/12/2026, depois da 1.177.0) — ESTIMADO, NÃO
// MEDIDO, pede a mesma remedição: o upstream subiu o seu teto de 55808 para 56469
// (+541 de `crm_get_funnel_report`; +94, +15 e +0 na mesma ferramenta; +11 da
// descrição de `crm_save_org_memory`). Estimativa: 61926 = 61265 + 661.
// + main (26/12/2026): +585 do financeiro em várias moedas (migration 9854).
// Módulo Financeiro fase 1 (migration 9904, 30/12/2026): +50 +46 +63 +44 das quatro
// ferramentas do financeiro que ganharam fornecedor, filtros e saldo por conta.
// MEDIDO pelo próprio teste antes do merge da main: +203 sobre o teto dela.
// Merge Deskcomm 1.180.0 (30/12/2026): +364 de `crm_solicitar_pagamento` (ADR-0009), que o
// upstream somou ao seu teto (56688 para 57052): só entra no turno de empresa com o módulo
// ligado, conta conectada e o agente autorizado. 63078 = 62714 + 364.
const TETO_TOTAL = 63078;

const VARIANTE = "schedule_followup (com negócio)";

const FERRAMENTAS: ReadonlyArray<{
  chave: string;
  nome: string;
  description: string;
  schema: FlexibleSchema<unknown>;
}> = [
  ...allTools.map((t) => ({
    chave: t.name,
    nome: t.name,
    description: t.description,
    schema: shapeToZodObject(t.inputSchema as Record<string, z.ZodTypeAny>),
  })),
  ...Object.entries(AGENT_TOOL_DEFS).map(([nome, d]) => ({
    chave: nome,
    nome,
    description: d.description,
    schema: d.inputSchema,
  })),
  {
    chave: VARIANTE,
    nome: "schedule_followup",
    description: SCHEDULE_FOLLOWUP_COM_NEGOCIO.description,
    schema: SCHEDULE_FOLLOWUP_COM_NEGOCIO.inputSchema,
  },
];

async function medir(): Promise<Map<string, number>> {
  const medidas = new Map<string, number>();
  for (const f of FERRAMENTAS) {
    const parameters = await esquemaParaOProvedor(f.schema, { semPadrao: ESQUEMA_SEM_PADRAO_PADRAO });
    medidas.set(f.chave, countTokens(JSON.stringify({ name: f.nome, description: f.description, parameters })));
  }
  return medidas;
}

/** A tabela como ela deveria estar — vai na mensagem de erro, pronta para colar. */
function tabelaSugerida(medidas: Map<string, number>): string {
  const linhas = [...medidas].map(([chave, n]) => {
    const motivo = TETO[chave]?.motivo;
    return `  ${JSON.stringify(chave)}: { tokens: ${n}, motivo: ${motivo === undefined || motivo === BASE ? "BASE" : JSON.stringify(motivo)} },`;
  });
  const total = [...medidas.values()].reduce((a, b) => a + b, 0);
  return `\nconst TETO = {\n${linhas.join("\n")}\n};\nconst TETO_TOTAL = ${total};\n`;
}

describe("o peso de cada ferramenta tem teto", () => {
  it("guarda de vacuidade: a cerca alcança o catálogo, as nativas e a variante", async () => {
    const medidas = await medir();
    expect(medidas.size).toBeGreaterThan(50);
    expect(medidas.has("crm_list_appointments")).toBe(true);
    expect(medidas.has("send_message")).toBe(true);
    expect(medidas.has(VARIANTE)).toBe(true);
  });

  it("⭐ cada ferramenta cabe no próprio teto, e a catraca não deixa o teto sobrar", async () => {
    const medidas = await medir();
    const problemas: string[] = [];
    for (const [chave, n] of medidas) {
      const teto = TETO[chave];
      if (teto === undefined) problemas.push(`${chave}: sem teto (mede ${n})`);
      else if (n > teto.tokens)
        problemas.push(`${chave}: cresceu ${n - teto.tokens} (mede ${n}, teto ${teto.tokens}) — suba o teto E reescreva o motivo`);
      else if (n < 0.9 * teto.tokens)
        problemas.push(`${chave}: mede ${n}, abaixo de 90% do teto ${teto.tokens} — desça o teto`);
    }
    for (const chave of Object.keys(TETO)) {
      if (!medidas.has(chave)) problemas.push(`${chave}: teto sem ferramenta — apague a linha`);
    }
    expect(problemas, tabelaSugerida(medidas)).toEqual([]);
  });

  it("a soma cabe em TETO_TOTAL", async () => {
    const medidas = await medir();
    const total = [...medidas.values()].reduce((a, b) => a + b, 0);
    expect(total, tabelaSugerida(medidas)).toBeLessThanOrEqual(TETO_TOTAL);
  });
});
