import Link from "next/link";
import { redirect } from "next/navigation";

import { ConfigurarDaArea } from "@/components/area/ConfigurarDaArea";
import { CONFIGURAR_AGENDA } from "@/components/area/itens-de-configurar";
import { Aviso } from "@/components/ui/aviso";
import { CaretLeft } from "@/lib/ui/icons";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";

import { BarraDaSubtelaDaAgenda } from "../_components/celular/TopoDaAgendaNoCelular";
import { ListaDeEspera } from "./_client";

export const dynamic = "force-dynamic";

/**
 * LISTA DE ESPERA — módulo opcional (ADR-0002, doc 208). Sem o módulo instalado a
 * tela não existe. Quem gerencia escolhe os prazos e liga o recurso aqui; a equipe
 * inscreve quem aceitou ser avisado e registra a resposta à oferta.
 */
export default async function Page() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const ligado = await moduloLigado(createAdminClient(), "lista_de_espera");

  const t = (texto: string) => traduzir(texto, user.idioma);

  // Protótipo #/agenda/lista-de-espera: "‹ Agenda", título, o sub e
  // "Configurar" à direita. O botão "Lista de espera" da Agenda fica sempre à
  // vista; sem o módulo instalado esta tela diz como ligá-lo, em vez de 404.
  return (
    // `narrow` do protótipo (`K.page`): a tela de formulário não estica até a
    // borda; cabeçalho e cartões ficam numa coluna de 880px.
    <div className="flex w-full max-w-[880px] min-h-0 flex-1 flex-col gap-4 lg:gap-6">
      {/* Celular: a barra da sub-tela da casca no lugar do "‹ Agenda" e do título. */}
      <BarraDaSubtelaDaAgenda titulo={t("Lista de espera")} atual="lista-de-espera" />
      <Link
        href="/app/agenda"
        className="inline-flex min-h-9 w-fit items-center gap-1.5 rounded-sm px-2 text-sm font-semibold text-text hover:bg-surface-elevated max-lg:hidden"
      >
        <CaretLeft size={14} weight="bold" aria-hidden />
        {t("Agenda")}
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight max-lg:sr-only lg:text-4xl lg:leading-[1.05]">{t("Lista de espera")}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-base">
            {t("Quando um horário abre, a vaga é oferecida a uma pessoa por vez, na ordem da fila.")}
          </p>
        </div>
        <div className="max-lg:hidden">
          <ConfigurarDaArea itens={CONFIGURAR_AGENDA} area="Agenda" />
        </div>
      </header>
      {ligado ? (
        <ListaDeEspera
          podeConfigurar={ROLE_RANK[org.role] >= ROLE_RANK.manager}
          podeOperar={ROLE_RANK[org.role] >= ROLE_RANK.agent}
        />
      ) : (
        <Aviso tipo="info" titulo={t("A lista de espera não está instalada")} data-testid="lista-de-espera-desligada">
          {t("Ela é um recurso opcional. Quem administra a instalação liga em Módulos da instalação, no painel da instalação; depois, aqui, você escolhe os prazos e liga para esta empresa.")}
        </Aviso>
      )}
    </div>
  );
}
