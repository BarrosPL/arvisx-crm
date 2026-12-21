/**
 * MCP write tool — crm_create_contact (21/12/2026).
 *
 * ═══ A promessa que faltava cumprir ═══
 *
 * A tela API Tokens oferece o escopo `contacts:write` ("Criar e editar
 * contatos"), mas por token não havia como CRIAR um contato: a única porta era
 * `crm_start_conversation_and_send`, que cria o contato MANDANDO mensagem. Os
 * agentes de fora (atendimento, cobrança, jurídico) precisam cadastrar a pessoa
 * — nome, telefone, e-mail, documento, campos — sem falar com ela.
 *
 * ═══ Uma regra só ═══
 *
 * A criação é o `createContactHandler` da rota `POST /api/v1/contacts`, a MESMA
 * que a tela e o Bearer usam: dedupe por telefone, documento e e-mail (409
 * `contact_exists` com o id do contato que já existe), régua de campos
 * personalizados, conversa da ficha manual, evento `contact.created` e audit
 * assinado pelo token. A validação é o `contactCreateSchemaDoPais` da rota,
 * com a régua do país da organização. Nada é reescrito aqui.
 *
 * Criar contato NUNCA envia mensagem.
 *
 * ═══ Quem pode ═══
 *
 *  - token de integração: só com `contacts:write` (403 nomeado sem ele —
 *    `exigeEscopoDoTokenDeIntegracao`, o mesmo portão dos comandos de conversa);
 *  - papel `agent` ou mais, paridade com a rota;
 *  - num turno de atendimento (`contatoDoTurno`), não: o cliente da conversa já
 *    tem cadastro, e dado dele se grava com `crm_update_contact`.
 *
 * `organization_id` SEMPRE do contexto, nunca do input. O documento nunca volta
 * em claro (nem na resposta, nem na auditoria da chamada).
 */
import { z } from "zod";

import { createContactHandler } from "@/app/api/v1/contacts/_handler";
import { ESCOPO_CONTATOS_ESCRITA } from "@/lib/api/escopos-do-token";
import { ApiError } from "@/lib/api/types";
import { perfilDaOrganizacao } from "@/lib/legal/perfil-do-pais";
import { contactCreateSchemaDoPais, type ContactCreate } from "@/lib/schemas/contacts";
import { exigeEscopoDoTokenDeIntegracao } from "../escopo-do-token";
import { conferirCamposPersonalizados } from "../conferencia-de-campos";
import { comChaveDoPedido } from "../idempotencia";
import { recusa } from "../negocio-do-contexto";
import type { McpToolDefinition } from "../types";

const PROTEGIDO = "[protegido]";

/**
 * A forma que o MODELO vê. Frouxa de propósito nos formatos (telefone e
 * documento como texto): quem decide se o valor vale é a régua do PAÍS da
 * organização, aplicada no handler — a mesma da rota.
 */
const inputShape = {
  name: z.string().trim().min(1).max(200).optional().describe("Nome completo."),
  display_name: z.string().trim().min(1).max(200).optional().describe("Como a pessoa quer ser chamada."),
  phone_number: z
    .string()
    .trim()
    .max(32)
    .optional()
    .describe("Telefone principal, de preferência em formato internacional (+5511999998888)."),
  email: z.string().trim().max(254).optional(),
  cpf: z.string().trim().max(32).optional().describe("Documento da pessoa (CPF no Brasil). Nunca é devolvido."),
  birthdate: z.string().trim().max(10).optional().describe("AAAA-MM-DD."),
  contact_type: z.enum(["cliente", "fornecedor"]).optional(),
  zip_code: z.string().trim().max(16).optional(),
  street: z.string().trim().max(300).optional(),
  number: z.string().trim().max(40).optional(),
  complement: z.string().trim().max(120).optional(),
  district: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  state: z.string().trim().max(2).optional().describe("UF, 2 letras."),
  tags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  custom_fields: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Campos personalizados do contato, pela chave do campo."),
  source: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .optional()
    .describe("Origem do cadastro (ex.: nome da integração). Padrão: manual."),
};

const NO_TURNO = recusa(
  "contato_ja_existe_na_conversa",
  "nesta conversa a pessoa já tem cadastro. Para gravar um dado dela use crm_update_contact; " +
    "esta ferramenta é para cadastrar alguém novo fora de um atendimento.",
);

const SEM_IDENTIFICACAO = recusa(
  "sem_identificacao",
  "informe ao menos nome, telefone ou e-mail para criar o contato.",
);

export const crmCreateContact: McpToolDefinition<typeof inputShape> = {
  name: "crm_create_contact",
  description:
    "Cria um contato novo no CRM (nome, telefone, e-mail, documento, endereço, tags e campos " +
    "personalizados) SEM enviar mensagem. Exige no token a permissão 'Criar e editar contatos' " +
    "(contacts:write). Se o telefone, o documento ou o e-mail já pertencem a um contato desta " +
    "conta, nada é criado: o retorno traz motivo 'contact_exists' e o contact_id do existente " +
    "(use crm_update_contact nele). O documento nunca é devolvido: a resposta só diz se o " +
    "cadastro tem um. Envie a Idempotency-Key para repetir com segurança.",
  inputSchema: inputShape,
  category: "write",
  // Paridade com `POST /api/v1/contacts`, que exige `agent` (spec 13 §4).
  requiresRole: "agent",
  requiresScope: "mcp:write",
  // O documento é dado de titular: não entra na auditoria da chamada.
  redigirParaAuditoria: (args) => ("cpf" in args ? { ...args, cpf: PROTEGIDO } : args),
  handler: async (input, ctx) => {
    exigeEscopoDoTokenDeIntegracao(ctx, ESCOPO_CONTATOS_ESCRITA);
    if (ctx.contatoDoTurno) return NO_TURNO;
    if (!input.name && !input.phone_number && !input.email && !input.display_name) {
      return SEM_IDENTIFICACAO;
    }

    return comChaveDoPedido(
      ctx,
      "crm_create_contact",
      input,
      async () => {
        // Campos personalizados passam pela MESMA conferência das irmãs
        // (`crm_update_contact`): o padrão e a chave do escopo `contato`. Para
        // token de integração ela não pergunta nada; para agente de IA, segura o
        // que não cabe. O que foi recusado volta ao chamador, não some calado.
        const conferencia = await conferirCamposPersonalizados(ctx, { contato: true }, input.custom_fields);
        const camposConferidos = conferencia.custom_fields ?? input.custom_fields;
        const recusadosDosCampos = conferencia.recusados;

        // A régua do PAÍS da organização (#1033), a mesma da rota.
        const perfil = await perfilDaOrganizacao(ctx.supabase, ctx.organizationId);
        const validado = contactCreateSchemaDoPais(perfil).safeParse({
          ...input,
          ...(camposConferidos !== undefined ? { custom_fields: camposConferidos } : {}),
        });
        if (!validado.success) {
          const campos = validado.error.flatten().fieldErrors as Record<string, string[] | undefined>;
          return recusa(
            "dados_invalidos",
            "algum campo não vale e nada foi criado: " +
              Object.entries(campos)
                .map(([campo, erros]) => `${campo} (${(erros ?? []).join("; ")})`)
                .join(", "),
            { campos: Object.keys(campos) },
          );
        }

        try {
          const r = await createContactHandler(
            ctx.supabase,
            {
              organization_id: ctx.organizationId,
              actor: ctx.actor,
              requestId: ctx.requestId,
              via: "token",
            },
            validado.data as ContactCreate,
          );
          const c = r.contact;
          return {
            criado: true,
            contact_id: c.id,
            contato: {
              id: c.id,
              name: c.name,
              display_name: c.display_name,
              email: c.email,
              phone_number: c.phone_number,
              cpf_available: (c as { cpf_available?: boolean }).cpf_available ?? false,
              tags: c.tags,
            },
            conversa_aberta: r.conversa.aberta,
            mensagem_enviada: false,
            ...(recusadosDosCampos.length > 0 ? { campos_personalizados_recusados: recusadosDosCampos } : {}),
          };
        } catch (e) {
          if (!(e instanceof ApiError)) throw e;
          if (e.status === 409 && e.code === "contact_exists") {
            const existente = (e.details as { contact_id?: string } | undefined)?.contact_id;
            return recusa(
              "contact_exists",
              `${e.message} Nada foi criado; use crm_update_contact no contato que já existe.`,
              existente ? { contact_id: existente } : {},
            );
          }
          if (e.status === 422) {
            return recusa("dados_invalidos", e.message || "algum campo não vale e nada foi criado.", {
              ...(e.details ? { detalhes: e.details } : {}),
            });
          }
          return recusa("nao_gravou", "não consegui criar o contato agora; nada foi gravado.");
        }
      },
      { derivarDe: input },
    );
  },
};
