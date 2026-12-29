/**
 * POST /api/v1/assistente/mensagens — uma mensagem do usuário ao Vix, com a
 * resposta em stream.
 *
 * A empresa vem da SESSÃO (`requireRole`). Nenhum campo do corpo, nenhum
 * argumento do modelo e nenhuma ferramenta escolhe a empresa.
 *
 * ## A ordem das portas, e por que é esta
 *
 * Cada porta que recusa o faz ANTES de qualquer custo ou gravação:
 *
 *  1. sessão, papel (`viewer`), empresa operante: `requireRole`. Empresa
 *     suspensa para aqui, com 403 `org_suspended`;
 *  2. o Vix está ligado na instalação e na empresa, e a empresa tem acesso
 *     (assinatura ativa ou a marca da plataforma): `estadoDoVix`. Senão, 403;
 *  3. FREIO TÉCNICO: tamanho máximo da mensagem (413) e mensagens por minuto,
 *     por pessoa e por empresa (429). Nada gravado, modelo não chamado;
 *  4. FILTRO DE SEGREDO: mensagem com cara de chave, senha ou código não vai
 *     ao modelo, não entra no histórico, não entra na auditoria nem no log;
 *  5. o provedor do pagador escolhido está pronto: senão, "indisponível";
 *  5b. TETO DE CUSTO DO DIA da empresa (`VIX_TETO_DIARIO_USD_CENTS`, decisão do
 *     dono de 25/12/2026): passou, a frase fixa do teto; leitura que falha
 *     também recusa (falha fechada). Nada gravado, modelo não chamado;
 *  6. a conversa é DESTE usuário NESTA empresa: senão, 404;
 *  7. o registro de uso: gravado no banco antes do modelo (não há limite de mensagens).
 *
 * Só então a mensagem é gravada, o modelo é chamado e a resposta sai em stream.
 *
 * ## O que o modelo consegue fazer
 *
 * Ler, pelo executor, com a sessão do usuário; e PROPOR escrita, que só grava
 * um cartão. Quem executa escrita é `acoes/[id]/confirmar`, no clique.
 *
 * ## Respostas que não são stream
 *
 * Recusa de porta volta em JSON (`fail`). Bloqueio de segredo, limite do mês e
 * provedor indisponível voltam em JSON 200 com `data.tipo` e a frase fixa: são
 * respostas do assistente ao usuário, não erros da rota.
 *
 * ## Silêncio
 *
 * Nenhum erro técnico chega ao usuário: falha do provedor ou de capacidade
 * vira frase fixa; o motivo vai para a auditoria e para o log.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import type { ModelMessage } from "ai";
import { z } from "zod";

import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { sobreATela } from "@/lib/ajuda/treinamento/conteudo";
import { fail, ok } from "@/lib/api/wrappers";
import { pistaDaAjuda } from "@/lib/assistente/ajuda-da-pergunta";
import { TAMANHO_MAXIMO_ABSOLUTO, concluirUso, conferirTetoDoDia, registrarMensagem } from "@/lib/assistente/custo";
import { escritasDoVixLigadas, estadoDoVix } from "@/lib/assistente/disponibilidade";
import { detectarSegredo } from "@/lib/assistente/filtro-de-segredo";
import { neutralizarDelimitadores } from "@/lib/assistente/dado-nao-confiavel";
import { conferirAfirmacoes } from "@/lib/assistente/afirmacoes";
import { descreverCartoes, lerCartoesDaConversa } from "@/lib/assistente/estado-dos-cartoes";
import { FRASES } from "@/lib/assistente/frases";
import { descreverCadastro, lerCadastroDaEmpresa } from "@/lib/assistente/cadastro-da-empresa";
import { descreverFicha, lerFicha } from "@/lib/assistente/ficha";
import { paraMensagensDoModelo } from "@/lib/assistente/historico";
import { descreverImplantacao, lerImplantacao } from "@/lib/assistente/implantacao";
import { montarPromptEmPartes } from "@/lib/assistente/prompt";
import { descreverHoje, lerFusoDaEmpresa } from "@/lib/assistente/hoje";
import { provedorDoVix } from "@/lib/assistente/provedor";
import { abrirConversa, auditarVix, dependenciasReais, gravarMensagem, historicoCurto } from "@/lib/assistente/servidor";
import { MODOS, RANK_DO_PAPEL, type ContextoDoAssistente, type PapelHumano } from "@/lib/assistente/tipos";
import { rodarTurno } from "@/lib/assistente/turno";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const JANELA_SEGUNDOS = 60;
/** O print chega reduzido pelo painel (lado maior de 1600 px, JPEG); este teto (~2 MB) é a trava do servidor. */
const TAMANHO_MAXIMO_DO_PRINT = 2_800_000;
/** O teto por empresa é este múltiplo do teto por usuário. */
const FATOR_DA_EMPRESA = 10;

const corpoDoPost = z
  .object({
    conversa_id: z.string().uuid().optional(),
    // Gerado no cliente: agrupa pergunta e resposta e é a idempotência do envio.
    turn_id: z.string().uuid(),
    // Texto já transcrito também entra por aqui (`origem_da_entrada`): a voz é fase posterior.
    // Vazio só no aviso de cartão concluído (`acao_id`): a fala, nesse caso, é do servidor.
    texto: z.string().trim().min(1).max(TAMANHO_MAXIMO_ABSOLUTO).optional(),
    // O cartão que acabou de ser concluído: o Vix comenta o desfecho sem a pessoa digitar.
    acao_id: z.string().uuid().optional(),
    origem_da_entrada: z.enum(["texto", "voz_transcrita"]).default("texto"),
    // O painel não escolhe mais o modo (quem decide é o servidor). O campo continua aceito,
    // e ignorado, para uma aba aberta com a versão anterior não receber 422.
    modo: z.enum(MODOS).optional(),
    // A resposta será lida em voz alta: o Vix escreve como se fala.
    resposta_em_voz: z.boolean().optional(),
    tela_atual: z.string().trim().startsWith("/app").max(200).optional(),
    // "Mandar um print": uma imagem da tela, só para este turno. Vai ao modelo junto da
    // pergunta e NÃO é gravada (nem no histórico, nem no Storage): o histórico guarda o texto.
    imagem: z
      .object({
        tipo: z.enum(["image/png", "image/jpeg", "image/webp"]),
        base64: z.string().min(1).max(TAMANHO_MAXIMO_DO_PRINT).regex(/^[A-Za-z0-9+/]+={0,2}$/),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((c) => (c.texto === undefined) !== (c.acao_id === undefined) && (c.acao_id === undefined || c.conversa_id !== undefined));

/** Junta o print à última fala da pessoa (só neste turno; o histórico segue só com texto). */
function comPrint(mensagens: ModelMessage[], imagem: { tipo: string; base64: string } | undefined): ModelMessage[] {
  if (!imagem) return mensagens;
  const ultima = mensagens[mensagens.length - 1];
  if (!ultima || ultima.role !== "user") return mensagens;
  const texto = typeof ultima.content === "string" ? [{ type: "text" as const, text: ultima.content }] : ultima.content;
  return [
    ...mensagens.slice(0, -1),
    { role: "user", content: [...texto, { type: "image", image: imagem.base64, mediaType: imagem.tipo }] },
  ];
}

function linhaSse(dados: unknown): string {
  return `data: ${JSON.stringify(dados)}\n\n`;
}

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { user, org } = authz;
  const t = (texto: string) => traduzir(texto, user.idioma);

  const lido = corpoDoPost.safeParse(await req.json().catch(() => null));
  if (!lido.success) {
    return fail("validation_failed", t("Dados inválidos."), 422, { requestId });
  }
  const corpo = lido.data;
  // No aviso de cartão concluído a fala não é da pessoa, e o turno tem o id do próprio cartão:
  // a unique do turno garante UM comentário por cartão, mesmo com dois cliques ou duas abas.
  const textoDaPessoa = corpo.texto ?? "";
  const turnoId = corpo.acao_id ?? corpo.turn_id;

  // O papel vem do banco (`requireRole`), e só um papel de PESSOA serve aqui.
  const papel = org.role as PapelHumano;
  if (RANK_DO_PAPEL[papel] === undefined) {
    return fail("forbidden_role", t("Você não tem permissão para esta ação."), 403, { requestId });
  }

  const admin = createAdminClient();
  const ctx: ContextoDoAssistente = {
    orgId: org.orgId,
    userId: user.id,
    papel,
    idioma: user.idioma,
    requestId,
    db: await createClient(),
    telaAtual: corpo.tela_atual ?? null,
  };

  const estado = await estadoDoVix(admin, org.orgId);
  if (!estado.ligado) {
    return estado.motivo === "sem_acesso"
      ? fail("assistente_sem_acesso", t(FRASES.semAcesso), 403, { requestId })
      : fail("assistente_desligado", t(FRASES.desligado), 403, { requestId });
  }
  const { config } = estado;

  // FREIO TÉCNICO 1: o tamanho da mensagem, da configuração da instalação.
  // Antes de taxa, de banco e de modelo: mensagem recusada aqui não gasta nada.
  if (textoDaPessoa.length > config.tamanhoMaximoDaMensagem) {
    return fail("assistente_mensagem_longa", t(FRASES.longa), 413, {
      requestId,
      details: { maximo: config.tamanhoMaximoDaMensagem },
    });
  }

  // FREIO TÉCNICO 2: mensagens por minuto, por pessoa (e um teto por empresa).

  const porUsuario = await checkRateLimit(`vix:u:${user.id}`, config.mensagensPorMinuto, JANELA_SEGUNDOS);
  const porEmpresa = await checkRateLimit(
    `vix:o:${org.orgId}`,
    config.mensagensPorMinuto * FATOR_DA_EMPRESA,
    JANELA_SEGUNDOS,
  );
  if (!porUsuario.allowed || !porEmpresa.allowed) {
    return fail("rate_limited", t(FRASES.taxa), 429, {
      requestId,
      headers: {
        "Retry-After": String(JANELA_SEGUNDOS),
        "X-RateLimit-Limit": String(porUsuario.limit),
        "X-RateLimit-Remaining": String(Math.max(0, porUsuario.limit - porUsuario.count)),
      },
    });
  }

  // O FILTRO DE SEGREDO, antes de o texto ir a qualquer lugar. A auditoria leva
  // só o TIPO do padrão; o texto não é gravado nem logado.
  const segredo = detectarSegredo(textoDaPessoa);
  if (segredo) {
    auditarVix("assistente.segredo_bloqueado", ctx, { metadata: { tipo: segredo } });
    return ok({ tipo: "segredo_bloqueado", mensagem: t(FRASES.segredo), abrir: "/app/ai/credentials" }, { requestId });
  }

  const provedor = await provedorDoVix(admin);
  if (!provedor.disponivel) {
    logger.warn("vix: provedor indisponível", { organization_id: org.orgId, motivo: provedor.motivo });
    auditarVix("assistente.recusa", ctx, { metadata: { motivo: `provedor:${provedor.motivo}` } });
    return ok({ tipo: "indisponivel", mensagem: t(FRASES.indisponivel) }, { requestId });
  }

  // O TETO DE CUSTO DO DIA, antes de gravar e de chamar o modelo.
  const teto = await conferirTetoDoDia(admin, org.orgId);
  if (!teto.ok) {
    logger.warn("vix: teto de custo do dia", { organization_id: org.orgId, motivo: teto.motivo });
    auditarVix("assistente.recusa", ctx, { metadata: { motivo: teto.motivo } });
    return teto.motivo === "teto_do_dia"
      ? ok({ tipo: "teto_do_dia", mensagem: t(FRASES.tetoDoDia) }, { requestId })
      : ok({ tipo: "indisponivel", mensagem: t(FRASES.indisponivel) }, { requestId });
  }

  // A implantação (o que a empresa já montou) só acompanha quem pode montar: o administrador.
  // Enquanto faltar passo, o Vix conduz como consultor de implantação; depois, é o mesmo Vix.
  const implantacao = papel === "admin" ? await lerImplantacao(admin, org.orgId).catch(() => null) : null;
  const emImplantacao = implantacao !== null && !implantacao.completa;

  const conversa = await abrirConversa(admin, ctx, {
    conversaId: corpo.conversa_id,
    modo: emImplantacao ? "onboarding" : "consultor",
    telaDeOrigem: corpo.tela_atual ?? null,
    titulo: textoDaPessoa,
  });
  if (!conversa.ok) {
    return conversa.motivo === "nao_encontrada"
      ? fail("not_found", t("Conversa não encontrada."), 404, { requestId })
      : fail("internal_error", t(FRASES.naoConseguiu), 500, { requestId });
  }

  // O aviso de cartão concluído: o cartão tem de ser desta conversa, desta pessoa e desta empresa,
  // e já ter um desfecho. Sem isso não há o que comentar, e o modelo não é chamado.
  let falaDoAviso: string | null = null;
  // Desde quando um cartão executado sustenta "está tudo pronto" (a trava de afirmação).
  // No aviso de cartão, a referência é o próprio cartão: executado, ele vale.
  let falouEm = new Date().toISOString();
  if (corpo.acao_id) {
    const cartao = (await lerCartoesDaConversa(admin, ctx, conversa.id)).find((c) => c.id === corpo.acao_id);
    if (!cartao || !["executada", "falhou", "cancelada"].includes(cartao.estado)) {
      return fail("conflict", t("Esta ação ainda não terminou."), 409, { requestId });
    }
    if (cartao.estado === "executada") falouEm = new Date(Date.parse(cartao.created_at) - 1).toISOString();
    falaDoAviso = `AVISO DE CARTÃO CONCLUÍDO (não é a pessoa falando; o cartão acabou de terminar): comente o desfecho do cartão "${neutralizarDelimitadores(cartao.resumo.slice(0, 200))}".`;
  }

  // O histórico é lido ANTES de gravar a mensagem nova, que entra por último.
  const historico = await historicoCurto(admin, ctx, conversa.id);

  // A mensagem do usuário entra primeiro: a unique do turno é a idempotência, e
  // um segundo POST do mesmo turno para aqui, antes de contar e de chamar o modelo.
  const gravada = await gravarMensagem(admin, ctx, {
    conversaId: conversa.id,
    turnId: turnoId,
    autor: "usuario",
    // O aviso de cartão não é fala da pessoa: não aparece no histórico nem na conversa reaberta.
    corpo: corpo.acao_id ? null : textoDaPessoa,
    origemDaEntrada: corpo.origem_da_entrada,
  });
  if (!gravada.ok) {
    return gravada.motivo === "turno_repetido"
      ? fail("conflict", t("Esta mensagem já foi enviada."), 409, { requestId })
      : fail("internal_error", t(FRASES.naoConseguiu), 500, { requestId });
  }

  // O registro de uso, gravado antes do modelo. Não há limite a conferir: sem
  // conseguir registrar, o assistente não chama o modelo.
  const contada = await registrarMensagem(admin, {
    orgId: org.orgId,
    userId: user.id,
    conversaId: conversa.id,
    pagador: provedor.pagador,
  });
  if (!contada.ok) {
    const frase = t(FRASES.indisponivel);
    auditarVix("assistente.recusa", ctx, {
      recursoTipo: "assistente_conversa",
      recursoId: conversa.id,
      metadata: { motivo: "uso_nao_registrado" },
    });
    await gravarMensagem(admin, ctx, {
      conversaId: conversa.id,
      turnId: turnoId,
      autor: "assistente",
      corpo: frase,
      erroCodigo: contada.motivo,
    });
    return ok(
      { tipo: "indisponivel", mensagem: frase, conversa_id: conversa.id },
      { requestId },
    );
  }

  auditarVix("assistente.pedido", ctx, {
    recursoTipo: "assistente_conversa",
    recursoId: conversa.id,
    metadata: { turn_id: turnoId, modo: conversa.modo, tamanho: textoDaPessoa.length, origem: corpo.origem_da_entrada, ...(corpo.acao_id ? { aviso_de_cartao: true } : {}), ...(corpo.imagem ? { com_print: true } : {}) },
  });

  const escritasLigadas = await escritasDoVixLigadas(admin);
  const deps = await dependenciasReais(admin, ctx, { escritasLigadas, limiteDeLote: config.limiteDeLote });

  const cartoes = descreverCartoes(await lerCartoesDaConversa(admin, ctx, conversa.id));
  const mensagens: ModelMessage[] = comPrint(
    paraMensagensDoModelo([...historico, { autor: "usuario", corpo: falaDoAviso ?? textoDaPessoa }]),
    corpo.acao_id ? undefined : corpo.imagem,
  );
  const system = montarPromptEmPartes({
    papel,
    idioma: user.idioma,
    implantacao: emImplantacao && implantacao ? descreverImplantacao(implantacao) : null,
    cadastro: emImplantacao ? descreverCadastro(await lerCadastroDaEmpresa(admin, ctx.orgId)) : null,
    // A ficha do negócio vai em TODA mensagem (decisão de 25/12/2026); falha de leitura = sem ficha, a conversa segue.
    ficha: await lerFicha(admin, ctx.orgId).then(descreverFicha, () => null),
    respostaEmVoz: corpo.resposta_em_voz === true,
    nomeDoUsuario: user.full_name,
    // O dia de hoje no fuso da empresa; falha de leitura = fuso padrão, a conversa segue.
    hoje: descreverHoje(new Date(), await lerFusoDaEmpresa(admin, ctx.orgId).catch(() => null), user.idioma),
    telaAtual: corpo.tela_atual ?? null,
    sobreATelaAtual: sobreATela(corpo.tela_atual ?? null),
    // O aviso de cartão não é pergunta da pessoa: não leva pista.
    pistaDaAjuda: falaDoAviso ? null : pistaDaAjuda(textoDaPessoa, corpo.tela_atual ?? null),
    podePropor: escritasLigadas && RANK_DO_PAPEL[papel] >= RANK_DO_PAPEL.agent,
    cartoes,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enviar = (dados: unknown) => {
        try {
          controller.enqueue(encoder.encode(linhaSse(dados)));
        } catch {
          /* o navegador fechou a conexão: o turno segue e é gravado */
        }
      };
      enviar({ tipo: "inicio", conversa_id: conversa.id, modo: conversa.modo });
      let texto = "";
      let falha: string | null = null;
      let uso: { entrada: number; saida: number; cacheLeitura?: number; cacheEscrita?: number } = { entrada: 0, saida: 0 };
      let ferramentasUsadas: string[] = [];
      let cartoesPropostos = 0;
      try {
        const r = await rodarTurno({
          ctx,
          conversaId: conversa.id,
          modo: conversa.modo,
          system,
          mensagens,
          provedor,
          ferramentasPorTurno: config.ferramentasPorTurno,
          deps,
          aoEscrever: (pedaco) => enviar({ tipo: "texto", texto: pedaco }),
          aoApontarTela: (tela) =>
            enviar({ tipo: "tela", nome: tela.nome, abrir: tela.abrir, ...(tela.botao ? { botao: tela.botao } : {}) }),
          aoAndamento: (ferramenta) => enviar({ tipo: "andamento", ferramenta }),
          aoCartao: (cartao) =>
            enviar({
              tipo: "cartao",
              cartao: {
                id: cartao.acaoId,
                nivel: cartao.nivel,
                resumo: cartao.resumo,
                itens: cartao.itens,
                expira_em: cartao.expiraEm,
              },
            }),
        });
        texto = r.texto;
        uso = r.uso;
        ferramentasUsadas = r.ferramentas;
        cartoesPropostos = r.cartoes.length;
        falha = r.falha ?? null;
      } catch (erro) {
        falha = "falha_do_turno";
        logger.error("vix: o turno lançou", {
          organization_id: org.orgId,
          erro: erro instanceof Error ? erro.message : String(erro),
        });
      }

      // A TRAVA: a fala que afirma ação concluída sem cartão executado é corrigida antes
      // de gravar e de falar (`lib/assistente/afirmacoes.ts`). O painel troca o texto já mostrado.
      if (texto !== "") {
        const conferida = conferirAfirmacoes(
          texto,
          {
            cartoesDaConversa: await lerCartoesDaConversa(admin, ctx, conversa.id).catch(() => []),
            cartoesDoTurno: cartoesPropostos,
            ultimaFalaDaPessoaEm: falouEm,
            canalConectado: implantacao?.passos.some((p) => p.passo === "canal" && p.situacao === "feito") ?? false,
            implantacaoCompleta: implantacao?.completa ?? false,
          },
          t,
        );
        if (!conferida.ok) {
          logger.warn("vix: afirmação sem ferramenta corrigida", { organization_id: org.orgId, trechos: conferida.trechos });
          texto = conferida.textoCorrigido;
          enviar({ tipo: "correcao", texto });
        }
      }

      if (falha) {
        logger.warn("vix: resposta não concluída", { organization_id: org.orgId, motivo: falha });
        const frase = texto === "" ? t(FRASES.indisponivel) : t(FRASES.naoConseguiu);
        enviar({ tipo: "indisponivel", mensagem: frase });
        texto = texto === "" ? frase : `${texto}\n\n${frase}`;
      }

      await gravarMensagem(admin, ctx, {
        conversaId: conversa.id,
        turnId: turnoId,
        autor: "assistente",
        corpo: texto,
        erroCodigo: falha,
      });
      await concluirUso(admin, {
        orgId: org.orgId,
        usoId: contada.usoId,
        provedor: provedor.provedor,
        modelo: provedor.modelo,
        tokensDeEntrada: uso.entrada,
        tokensDeSaida: uso.saida,
        tokensCacheLeitura: uso.cacheLeitura ?? 0,
        tokensCacheEscrita: uso.cacheEscrita ?? 0,
        ferramentas: ferramentasUsadas,
        cartoesPropostos,
        falhou: falha !== null,
        custoUsdCents: provedor.custoUsdCents(uso),
        pagador: provedor.pagador,
      });
      enviar({ tipo: "fim", conversa_id: conversa.id });
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      "X-Request-Id": requestId,
    },
  });
}
