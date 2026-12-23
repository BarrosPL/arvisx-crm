import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  CabecalhoDaEntrada,
  CartaoDeEntrada,
  SubtituloDaEntrada,
} from "@/components/auth/CartaoDeEntrada";
import { CascaDaEntrada } from "@/components/auth/CascaDaEntrada";
import { IDIOMA_PADRAO } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";

// Manutenção é justamente o cenário em que o Supabase pode estar fora do ar —
// esta página não pode depender dele para saber em que idioma falar. Sem
// sessão para consultar, fica no idioma padrão da instalação.
const idioma = IDIOMA_PADRAO;
const t = (texto: string) => traduzir(texto, idioma);

export default function ServiceUnavailablePage() {
  return (
    // Direção D · Simples (protótipo de entrada, "erro-503"), SEM o logo: em
    // manutenção o banco pode estar fora, e o logo da instalação mora nele.
    // Melhor uma tela que abre sempre do que uma que espera o banco para pintar
    // a marca.
    <CascaDaEntrada t={t}>
      <CartaoDeEntrada>
        <CabecalhoDaEntrada titulo={t("503 — Em manutenção")}>
          <SubtituloDaEntrada>{t("Voltamos em alguns minutos.")}</SubtituloDaEntrada>
        </CabecalhoDaEntrada>
        <Button asChild className="w-full">
          <Link href="/">{t("Voltar")}</Link>
        </Button>
      </CartaoDeEntrada>
    </CascaDaEntrada>
  );
}
