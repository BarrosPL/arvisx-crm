import { montarAgenda } from "./_montar";

export const dynamic = "force-dynamic";

export default async function AgendaPage() {
  return montarAgenda("agenda");
}
