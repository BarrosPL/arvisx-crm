import { pacotesDisponiveis } from "@/lib/pacotes-de-ramo";
import { EscolherModelo } from "./_form";

export const dynamic = "force-dynamic";

/**
 * "Qual é o seu negócio?" — o primeiro passo dos Primeiros passos (protótipo
 * `docs/arvisx/nichos/prototipo`, tela `telaPrimeirosPassos`). Mostra os
 * modelos prontos e o que vem em cada um; instalar abre o instalador dentro do
 * próprio passo (o CRM ainda não abriu), pular segue o onboarding de sempre.
 */
export default function ModeloPage() {
  return <EscolherModelo modelos={pacotesDisponiveis()} />;
}
