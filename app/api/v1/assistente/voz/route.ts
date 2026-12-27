/**
 * POST /api/v1/assistente/voz — o áudio de uma fala do Vix (OpenAI `tts-1`).
 *
 * ## O que esta rota NÃO faz
 *
 * Não lê o texto que o cliente mandar. O corpo diz SÓ qual fala se quer:
 *   - `{ "saudacao": true }`: as boas-vindas, que são um texto fixo do produto; ou
 *   - `{ "turn_id": "<uuid>" }`: a resposta que o Vix JÁ deu a esta pessoa, nesta empresa, neste turno.
 * O texto sai do código ou do banco (`assistente_mensagens`, filtrado por empresa e usuário da SESSÃO).
 * Por isso a chave de voz da plataforma não serve de leitor para texto arbitrário.
 *
 * ## A ordem das portas (cada uma recusa antes de gastar)
 *
 *  1. sessão e papel (`requireRole`); 2. o Vix está ligado para a empresa; 3. a voz está configurada
 *  na instalação (senão 503, e o painel usa a voz do navegador); 4. corpo válido; 5. freio por pessoa
 *  (falas por minuto); 6. o texto; 7. o áudio já guardado (a saudação só é paga uma vez); 8. o teto
 *  mensal de falas da instalação; 9. o provedor.
 *
 * Toda recusa é um código HTTP sem corpo falável: o painel cai na voz do navegador em silêncio.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { comIdDaRequisicao, fail } from "@/lib/api/wrappers";
import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import {
  configuracaoDaVoz,
  falaGuardada,
  pedacosDaFala,
  sintetizarFala,
  textoParaFalar,
} from "@/lib/assistente/voz/sintese";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { traduzir } from "@/lib/i18n/dicionario";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Falas por minuto, por pessoa. Mais do que isso não é conversa: é laço. */
const FALAS_POR_MINUTO = 12;
const TRINTA_DIAS_EM_SEGUNDOS = 30 * 24 * 60 * 60;

const corpoDoPost = z.union([
  z.object({ saudacao: z.literal(true) }).strict(),
  z.object({ turn_id: z.string().uuid() }).strict(),
]);

export async function POST(req: NextRequest): Promise<Response> {
  // Gasta a cota de voz da plataforma: quem só acompanha (suporte em modo leitura) não aciona.
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { user, org } = authz;
  const t = (texto: string) => traduzir(texto, user.idioma);

  const admin = createAdminClient();
  const estado = await estadoDoVix(admin, org.orgId);
  if (!estado.ligado) return fail("assistente_desligado", "indisponível", 403, { requestId });

  const voz = configuracaoDaVoz();
  if (!voz.pronta) return fail("voz_indisponivel", "indisponível", 503, { requestId });

  const lido = corpoDoPost.safeParse(await req.json().catch(() => null));
  if (!lido.success) return fail("validation_failed", "inválido", 422, { requestId });
  const pedido = lido.data;

  const porPessoa = await checkRateLimit(`vix:voz:u:${user.id}`, FALAS_POR_MINUTO, 60);
  if (!porPessoa.allowed) return fail("rate_limited", "muitas falas", 429, { requestId });

  let texto: string | null = null;
  if ("saudacao" in pedido) {
    texto = [
      t("Oi! Eu sou o Vix e vou te ajudar a deixar o seu CRM pronto, do zero até atender os seus clientes."),
      t("Para começar: o que a sua empresa vende?"),
    ].join(" ");
  } else {
    // A resposta do Vix a ESTA pessoa, NESTA empresa: o filtro vem da sessão, nunca do corpo.
    const { data } = await admin
      .from("assistente_mensagens")
      .select("corpo")
      .eq("organization_id", org.orgId)
      .eq("user_id", user.id)
      .eq("turn_id", pedido.turn_id)
      .eq("autor", "assistente")
      .maybeSingle();
    const corpo = (data as { corpo: string | null } | null)?.corpo ?? null;
    if (corpo === null) return fail("not_found", "não encontrada", 404, { requestId });
    texto = textoParaFalar(corpo);
  }
  if (texto === null || texto === "") return comIdDaRequisicao(new Response(null, { status: 204 }), requestId);

  const respostaDeAudio = (audio: Buffer, deOndeVeio: "guardado" | "provedor"): Response =>
    new Response(new Uint8Array(audio), {
      status: 200,
      headers: {
        "content-type": "audio/mpeg",
        "content-length": String(audio.length),
        "cache-control": "private, no-store",
        "x-voz-origem": deOndeVeio,
        "X-Request-Id": requestId,
      },
    });

  const pedacos = pedacosDaFala(texto);
  const guardado = falaGuardada(voz, pedacos);
  if (guardado) return respostaDeAudio(guardado, "guardado");

  // O teto da instalação: cada fala paga é contada UMA vez, na janela de 30 dias.
  const teto = await checkRateLimit("vix:voz:instalacao", voz.tetoMensal, TRINTA_DIAS_EM_SEGUNDOS);
  if (!teto.allowed) {
    logger.warn("vix: voz — teto mensal de falas atingido", { teto: voz.tetoMensal, requestId });
    return fail("voz_teto_atingido", "indisponível", 429, { requestId });
  }

  const audio = await sintetizarFala(voz, pedacos);
  if (!audio) return fail("voz_falhou", "indisponível", 502, { requestId });
  logger.info("vix: voz — fala gerada", {
    requestId,
    organizationId: org.orgId,
    caracteres: texto.length,
    pedacos: pedacos.length,
    modelo: voz.modelo,
    contagem: teto.count,
  });
  return respostaDeAudio(audio, "provedor");
}
