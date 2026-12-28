"use client";
import { createContext, useContext } from "react";
import Link from "next/link";
import { Aviso } from "@/components/ui/aviso";
import { useT } from "@/hooks/i18n/useT";
import { AvisoFechavel } from "@/components/ui/AvisoFechavel";

/**
 * Aviso "Sem SMTP configurado" (#2755, item 3).
 *
 * RODADA DE FIDELIDADE (21/12/2026): no protótipo aprovado (`X.smtp` em
 * `assets/completo-admin.js`) o aviso mora DENTRO do conteúdo, logo abaixo do
 * título da tela, e não numa faixa no topo. O layout do admin lê o estado uma
 * vez e o publica por contexto; quem desenha é `CabecalhoDoAdmin`.
 *
 * ─── O X (#6157) ────────────────────────────────────────────────────────────
 *
 * "Persistente" continua significando que não é toast: aparece em toda tela do
 * admin e só some quando o SMTP é configurado ou quando quem administra a fecha
 * NA SESSÃO do navegador (`AvisoFechavel`). A caixa do `.notice` fica na faixa
 * do `AvisoFechavel`, para o X morar dentro dela.
 */
export const SemSmtpContext = createContext(false);

export function AvisoSemSmtp() {
  const t = useT();
  const semSmtp = useContext(SemSmtpContext);
  if (!semSmtp) return null;
  return (
    <AvisoFechavel
      chave="admin-sem-smtp"
      versao="sem-smtp"
      role="status"
      rotulo={t("Aviso: sem SMTP na instalação")}
      faixaClassName="items-start rounded-md border border-warning/30 bg-warning-bg px-3.5 py-3"
      conteudoClassName="block"
    >
      <Aviso tipo="warning" titulo={t("Sem SMTP configurado")} className="rounded-none border-0 bg-transparent p-0">
        {t("Convites, recuperação de senha e avisos por e-mail não saem por SMTP até configurá-lo aqui.")}{" "}
        {/* Alvo de toque de pelo menos 24px (regra da tela do admin no celular):
            o link no meio do texto, sem altura própria, media ~20px. */}
        <Link href="/admin/email" className="inline-flex min-h-6 items-center underline underline-offset-2">
          {t("Configurar em /admin/email")}
        </Link>
      </Aviso>
    </AvisoFechavel>
  );
}
