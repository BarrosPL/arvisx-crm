/**
 * A conexão caiu — e você vê isso na tela em que já está.
 *
 * ─── Por que uma faixa, se o aviso já vai para a Central ───────────────────
 *
 * Porque a Central é uma tela que se ABRE, e ninguém a abre por acaso. A falha
 * que originou este componente não foi a falta do aviso — foi a falta de alguém
 * para lê-lo: a sessão caiu, o estado foi gravado, e a descoberta aconteceu
 * horas depois, quando o dono estranhou o silêncio e foi olhar por conta própria.
 * Um aviso guardado onde ninguém passa repete exatamente esse defeito.
 *
 * Esta faixa aparece em TODA tela de /app — inclusive no inbox, onde a pessoa
 * está justamente quando as mensagens deveriam estar chegando. É o lugar onde a
 * ausência delas é sentida.
 *
 * ─── Por que não é e-mail ──────────────────────────────────────────────────
 *
 * Seria melhor: chega mesmo com o navegador fechado. Mas `RESEND_API_KEY` é
 * opcional e está VAZIA numa instalação real — e um aviso que depende de env
 * opcional é um aviso que não existe justamente em quem instalou sozinho e não
 * configurou nada. A faixa funciona em toda instalação, sem configurar nada.
 * O e-mail é um acréscimo possível depois; a faixa é o que não pode faltar.
 */
"use client";
// Client de propósito, e a razão não é interatividade: a faixa é renderizada
// pelo layout de /app, que é servidor, mas fica DENTRO do `IdiomaProvider`. Um
// componente de servidor não enxerga contexto de client, então ou ele recebia o
// idioma por prop — mudando a assinatura e todo chamador — ou passa a ser
// client e o lê de onde já está. Ele não faz nada de servidor: é Link e prosa.
import Link from "next/link";

import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { ROLE_RANK } from "@/lib/auth/types";
import type { ConexaoCaida } from "@/lib/channels/health";

/**
 * `precisaEscanear` muda o texto do botão, não só a cor: reconectar por QR é uma
 * ação concreta ("Escanear"), enquanto um canal em FAILED exige olhar o que
 * aconteceu antes de agir. Mandar "Escanear" para quem precisa investigar faria
 * a pessoa perder tempo numa tela que não resolve o problema dela.
 */
export function ConexaoCaidaBanner({ caidas }: { caidas: ConexaoCaida[] }) {
  const t = useT();
  const { user, activeOrg } = useAuth();
  if (caidas.length === 0) return null;

  const podeAbrirConexoes = (user.is_platform_admin && !user.support)
    || (activeOrg !== null && ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin);
  const uma = caidas.length === 1 ? caidas[0] : null;
  const precisaEscanear = caidas.some((c) => c.status === "SCAN_QR_CODE");
  // O clique que diz "Escanear o QR" tem que ABRIR o QR, não a lista: a faixa
  // mora em toda tela de /app, inclusive na própria Central de Conexões, onde
  // um link para ela mesma é um clique que nada faz. `?qr=<id>` leva à sessão
  // que precisa parear e abre o diálogo de pareamento direto (`ConnectionsClient`
  // lê o `qrInicial`); o primeiro em escanear serve — os outros continuam na
  // lista, e a faixa fica de pé até o estado mudar.
  const escanearAgora = caidas.find((c) => c.status === "SCAN_QR_CODE");

  // Desenho do protótipo (`#/estados`): o `.notice` de perigo, com título
  // ("WhatsApp Pós-venda desconectado"), a frase "Clientes não estão recebendo
  // respostas." e os dois botões, Escanear o QR e Ver conexões.
  return (
    <div className="bg-bg px-4 pt-3 last:pb-3">
      <Aviso
        tipo="danger"
        role="alert"
        aria-live="assertive"
        titulo={uma
          ? t("WhatsApp {nome} desconectado").replace("{nome}", uma.apelido)
          : t("{n} conexões de WhatsApp desconectadas").replace("{n}", String(caidas.length))}
        acoes={podeAbrirConexoes ? (
          <>
            {precisaEscanear && escanearAgora ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={`/app/connections?qr=${escanearAgora.id}`}>{t("Escanear o QR")}</Link>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="secondary">
              <Link href="/app/connections">{t("Ver conexões")}</Link>
            </Button>
          </>
        ) : undefined}
      >
        <p>{t("Clientes não estão recebendo respostas.")}</p>
        {podeAbrirConexoes ? null : (
          <p className="mt-1 text-text-muted">{t("Peça a quem administra para revisar a conexão do WhatsApp.")}</p>
        )}
      </Aviso>
    </div>
  );
}
