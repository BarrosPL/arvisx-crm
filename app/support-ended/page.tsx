import { traduzir } from "@/lib/i18n/dicionario";
import { redirect } from "next/navigation";
import { loadAuthUser } from "@/lib/auth/server";
import { ImpersonateBanner } from "@/components/app/ImpersonateBanner";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { CascaDaEntrada } from "@/components/auth/CascaDaEntrada";
import { LogoDaEntrada } from "@/components/auth/LogoDaEntrada";
import { marcaDaSaida } from "@/lib/branding/saida";
export default async function SupportEndedPage() {
  const user = await loadAuthUser();
  if (!user) redirect("/login");
  const t = (text: string) => traduzir(text, user.idioma);
  if (!user.support) redirect("/app/inbox");
  return (
    <div className="min-h-screen bg-background">
      <ImpersonateBanner
        ended
        impersonating={{
          agencyId: user.support.agency_id,
          tenantId: user.support.organization_id,
          tenantName: user.support.name,
          expiresAt: user.support.expires_at,
        }}
      />
      {/* Direção D · Simples (protótipo de entrada, "acompanhamento-encerrado").
          A faixa do acompanhamento fica onde sempre esteve, de ponta a ponta no
          topo (é o componente do app, com o botão de sair); o resto é a casca do
          login. */}
      <CascaDaEntrada logo={<LogoDaEntrada marca={await marcaDaSaida(null)} />} t={t}>
        <CartaoDeEntrada>
          <CabecalhoDaEntrada titulo={t("Encerre o acompanhamento para continuar")}>
            <SubtituloDaEntrada>
              {t(
                "O prazo ou as permissões desta sessão mudaram. Saia do acompanhamento para voltar à sua organização.",
              )}
            </SubtituloDaEntrada>
          </CabecalhoDaEntrada>
        </CartaoDeEntrada>
      </CascaDaEntrada>
    </div>
  );
}
