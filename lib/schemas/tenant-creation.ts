import { configuracaoAgenciaSchema } from "@/lib/agencias/configuracao";
import { z } from "zod";
import { interfaceSettingsSchema, interfaceTemDestino } from "@/lib/navigation/interface";

/** Mesmo vocabulário no formulário e no limite HTTP. */
export const tenantCreationFields = {
  agencia: configuracaoAgenciaSchema.optional(),
  display_name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, "Apenas letras minúsculas, números e hífens"),
  legal_name: z.string().max(255).optional(),
  cnpj: z.string().max(18).optional(),
  /** Spec da cobrança §9: com a chave `cobranca` ligada, o plano de cobrança (ausente = isenta). */
  plano_id: z.string().uuid().optional(),
  owner_interface_settings: interfaceSettingsSchema.optional(),
  owner_email: z.string().trim().email(),
};
export const createTenantSchema = z
  // O rótulo legado `plan` (standard/pro/enterprise) saiu em 22/12/2026: nada
  // decidia por ele, só uma tela o mostrava. Quem ainda o mandar tem a chave
  // descartada aqui (o Zod tira chave desconhecida), e `settings.plan` deixa de
  // nascer. O que já está gravado continua lá e segue aparecendo como rótulo antigo.
  .object(tenantCreationFields)
  .refine(
    (v) => !v.owner_interface_settings || interfaceTemDestino(v.owner_interface_settings, "admin"),
    { message: "Selecione ao menos uma área de trabalho.", path: ["owner_interface_settings"] },
  );
