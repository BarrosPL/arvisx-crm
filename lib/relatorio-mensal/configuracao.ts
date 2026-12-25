/**
 * A configuração do relatório mensal (`config_relatorio_mensal`, migration
 * 9856). SEM linha = ligado, só e-mail aos administradores. O schema Zod é o
 * contrato da rota de Configurações e da leitura: ninguém lê o jsonb/colunas
 * por fora dele.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const MAXIMO_DE_EMAILS_EXTRAS = 10;

export const configuracaoDoRelatorioMensalSchema = z.strictObject({
  ligado: z.boolean(),
  emails_extras: z
    .array(z.string().trim().toLowerCase().pipe(z.email({ message: "E-mail inválido." })))
    .max(MAXIMO_DE_EMAILS_EXTRAS, { message: `No máximo ${MAXIMO_DE_EMAILS_EXTRAS} e-mails.` }),
  whatsapp_ligado: z.boolean(),
});

export type ConfiguracaoDoRelatorioMensal = z.infer<typeof configuracaoDoRelatorioMensalSchema>;

export const CONFIGURACAO_PADRAO: ConfiguracaoDoRelatorioMensal = { ligado: true, emails_extras: [], whatsapp_ligado: false };

export async function lerConfiguracaoDoRelatorioMensal(db: SupabaseClient, orgId: string): Promise<ConfiguracaoDoRelatorioMensal> {
  const { data, error } = await db
    .from("config_relatorio_mensal")
    .select("ligado, emails_extras, whatsapp_ligado")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) throw new Error(`configuração do relatório mensal ilegível (${error.code ?? error.message})`);
  if (!data) return CONFIGURACAO_PADRAO;
  const lida = configuracaoDoRelatorioMensalSchema.safeParse(data);
  return lida.success ? lida.data : { ...CONFIGURACAO_PADRAO, ligado: (data as { ligado?: boolean }).ligado !== false };
}
