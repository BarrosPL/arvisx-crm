import { redirect } from "next/navigation";

import { pacotesDisponiveis } from "@/lib/pacotes-de-ramo";
import { atalhoDoPassoModelo } from "@/lib/onboarding/negocio-do-cadastro";
import { createClient } from "@/lib/supabase/server";
import { EscolherModelo, SeguirComoOutro } from "./_form";

export const dynamic = "force-dynamic";

/**
 * "Qual é o seu negócio?" — o primeiro passo dos Primeiros passos (protótipo
 * `docs/arvisx/nichos/prototipo`, tela `telaPrimeirosPassos`). Mostra os
 * modelos prontos e o que vem em cada um; instalar abre o instalador dentro do
 * próprio passo (o CRM ainda não abriu), pular segue o onboarding de sempre.
 *
 * A pergunta é feita UMA vez: quem já respondeu no cadastro
 * (`lib/onboarding/negocio-do-cadastro.ts`) vai direto ao instalador do modelo
 * escolhido, ou, com "Outro", segue como quem escolhe "Outro tipo de negócio"
 * aqui. Quem não respondeu (Google, convite) vê a pergunta.
 */
export default async function ModeloPage({
  searchParams,
}: {
  searchParams?: Promise<{ escolher?: string | string[] }>;
}) {
  const params = (await searchParams) ?? {};
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const atalho = atalhoDoPassoModelo(user?.user_metadata, { escolher: params.escolher !== undefined });
  if (atalho.tipo === "instalar") redirect(atalho.destino);
  if (atalho.tipo === "outro") return <SeguirComoOutro />;
  return <EscolherModelo modelos={pacotesDisponiveis()} />;
}
