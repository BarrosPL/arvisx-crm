import { ChamadosDoAssistente } from "./_client";
import { PainelDoVix } from "./_painel-do-vix";
import { UsoDoAssistente } from "./_uso";

export const metadata = { title: "Assistente — Admin Plataforma" };

export default function AdminChamadosPage() {
  return (
    <div className="space-y-10">
      <ChamadosDoAssistente />
      <PainelDoVix />
      <UsoDoAssistente />
    </div>
  );
}
