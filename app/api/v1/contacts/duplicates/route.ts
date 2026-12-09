/**
 * GET /api/v1/contacts/duplicates — quem é a MESMA pessoa cadastrada duas vezes.
 *
 * A detecção é PURA (`lib/contacts/duplicados.ts`) e roda aqui, no servidor,
 * sobre a página de contatos vivos que a RLS deixa o usuário ver. Não é um
 * `select` esperto: os índices únicos parciais de `contacts` — telefone, e-mail
 * normalizado e hash de CPF — já impedem duas linhas ativas com a MESMA string,
 * então o que sobra para o produto é a grafia diferente do mesmo número (o nono
 * dígito), o telefone que a ingestão do WhatsApp parkou em
 * `source_metadata.telefone_em_conflito` e a duplicata exata de CPF no clone em
 * que o índice não nasceu (`if not exists` num `update.sh` sem `ON_ERROR_STOP`).
 * Nenhuma dessas é comparação que o índice garante, e é por isso que a regra vive
 * em TypeScript testável em vez de virar SQL que ninguém relê.
 *
 * A tela e o agente (`crm_find_duplicate_contacts`) usam a MESMA varredura,
 * `lib/contacts/varredura-de-duplicados.ts` (ArvisX), que também lê o CPF e a
 * opção da empresa de sugestão por nome (#4138).
 *
 * Há um segundo motivo, que NÃO é igualdade: `nome_parecido` (Spec 31). Ele vem
 * DEPOIS dos fortes, com o mesmo formato, e é sugestão para conferir — o nome
 * sozinho não prova nada. Os pares que a pessoa dispensou ("não são a mesma
 * empresa") saem da lista para todo papel, porque a leitura da dispensa usa o
 * cliente administrador, filtrado pela organização da sessão.
 *
 * ─── O que sai daqui e o que não sai ─────────────────────────────────────────
 * `cpf_hash` é lido pelo SERVIDOR (a comparação precisa dele), só para as fichas
 * que a sessão já viu, e NÃO é devolvido: é PII derivada, e a tela de conferência
 * mostra pessoa, telefone e e-mail — não hash de documento. O mesmo vale para `wa_identity`/`wa_lid`:
 * identificam a CONTA do WhatsApp, não a pessoa para quem se liga; a tela mostra
 * `phone_number`. O mapeamento do
 * `ok(...)` abaixo é a lista fechada do que o cliente recebe; campo novo em
 * `contacts` não vaza por acidente.
 *
 * `viewer` pode LISTAR (é leitura de contato, que ele já enxerga na tabela);
 * quem funde é `manager`, e esse gate está na rota de POST /contacts/merge.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { loadAuthUser } from "@/lib/auth/server";
import { orgAtivaDaApi } from "@/lib/auth/require-role";
import { extractBearer } from "@/lib/mcp/auth";
import { varrerContatosDuplicados } from "@/lib/contacts/varredura-de-duplicados";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();

  if (extractBearer(req.headers.get("authorization"))) {
    const authz = await resolveAuthDual(req, {
      requestId,
      resource: "contacts",
      role: "viewer",
      scope: "mcp:read",
    });
    if (!authz.ok) return authz.response;
    const teto = await tetoDeEscritaDoToken(authz, "contacts", requestId);
    if (teto) return teto;
    return responderDuplicates(authz.supabase, authz.organizationId, requestId);
  }

  const user = await loadAuthUser();
  if (!user) {
    return fail("unauthenticated", "Auth required.", 401, { requestId });
  }
  const ativa = await orgAtivaDaApi(user, requestId);
  if (!ativa.ok) return ativa.response;
  const org = ativa.org;
  if (!org) {
    const t = (texto: string) => traduzir(texto, user.idioma);
    return fail("forbidden_tenant", t("Organização ativa não resolvida."), 403, { requestId });
  }

  return responderDuplicates(await createClient(), org.orgId, requestId);
}

async function responderDuplicates(
  supabase: SupabaseClient,
  organizationId: string,
  requestId: string,
): Promise<Response> {
  // A varredura (páginas, teto, CPF, opção da empresa por nome, dispensas e
  // detecção) mora em `lib/contacts/varredura-de-duplicados.ts`, a MESMA que o
  // agente usa (ArvisX). Os contatos são lidos com o cliente recebido (sessão:
  // a RLS vale; token: service role filtrado pela organização), e o CPF, a
  // opção e as dispensas com o cliente administrador, filtrado pela
  // organização de quem chama.
  const varredura = await varrerContatosDuplicados(
    { contatos: supabase, dispensas: createAdminClient() },
    organizationId,
  );
  if (!varredura.ok) {
    if (varredura.etapa === "contatos") {
      return fail("internal_error", varredura.mensagem, 500, { requestId });
    }
    // Sem o detalhe do erro na resposta: a mensagem do banco não é para quem opera a tela.
    return fail("internal_error", "Não foi possível ler os dados de duplicados.", 500, {
      requestId,
    });
  }

  return ok(
    varredura.grupos.map(({ grupo, principalSugerido }) => ({
      chave: grupo.chave,
      motivos: grupo.motivos,
      principal_sugerido: principalSugerido,
      contatos: grupo.contatos.map((c) => ({
        id: c.id,
        name: c.name,
        display_name: c.display_name,
        address_book_name: c.address_book_name ?? null,
        email: c.email,
        phone_number: c.phone_number,
        created_at: c.created_at,
        last_activity_at: c.last_activity_at,
      })),
    })),
    {
      requestId,
      meta: {
        varreu_tudo: varredura.varreuTudo,
        contatos_varridos: varredura.contatosVarridos,
        sugestao_por_nome: varredura.sugestaoPorNome,
      },
    },
  );
}
