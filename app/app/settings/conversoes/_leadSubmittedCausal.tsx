"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { definirLeadSubmittedCausal } from "@/app/actions/settings/definirLeadSubmittedCausal";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AjudaDaChave } from "./_ajudaDaChave";
import { traduzir } from "@/lib/i18n/dicionario";
import type { Idioma } from "@/lib/i18n/idiomas";

const ERRO: Record<string, string> = {
  unauthenticated: "Sua sessão expirou. Entre de novo.",
  forbidden_tenant: "Você não está em nenhuma organização ativa.",
  forbidden_role: "Só um administrador da organização pode mudar esta conexão.",
  mfa_required: "Confirme o segundo fator para salvar esta mudança.",
};

export function LeadSubmittedCausal({
  ligado,
  idioma,
  semCartao = false,
}: {
  ligado: boolean;
  idioma: Idioma;
  /** Dentro do cartão "Outros envios à Meta" (protótipo): só a linha, sem moldura. */
  semCartao?: boolean;
}) {
  const t = (texto: string) => traduzir(texto, idioma);
  const router = useRouter();
  const [valor, setValor] = useState(ligado);
  // A chave trava só enquanto a gravação está em voo. A releitura da página
  // (`router.refresh`) fica FORA da trava: numa transição, o `isPending` cobria
  // também a releitura, e a tela de Conversões (com partes em streaming) podia
  // deixar a chave desabilitada muito depois de a gravação terminar.
  const [salvando, setSalvando] = useState(false);

  async function mudar(novo: boolean) {
    setValor(novo);
    setSalvando(true);
    try {
      const r = await definirLeadSubmittedCausal(novo);
      if (r.ok) {
        toast.success(t("Conexão salva."));
        router.refresh();
        return;
      }
      setValor(!novo);
      toast.error(t(ERRO[r.error] ?? "Não consegui salvar agora."));
    } catch {
      setValor(!novo);
      toast.error(t("Não consegui salvar agora."));
    } finally {
      setSalvando(false);
    }
  }

  const Moldura = semCartao ? "div" : Card;
  return (
    <Moldura className={semCartao ? undefined : "p-6"}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="meta_lead_birth">
            {t("Enviar LeadSubmitted por clique CTWA à Meta")}
          </Label>
          <AjudaDaChave recolhida={semCartao} rotulo={t("Saiba mais")}>
            {t(
              "Quando alguém clicar em um anúncio Click-to-WhatsApp e efetivamente enviar uma mensagem, o sistema poderá registrar um LeadSubmitted na Meta. Apenas abrir a conversa não gera conversão.",
            )}
          </AjudaDaChave>
        </div>
        <Switch id="meta_lead_birth" checked={valor} disabled={salvando} onCheckedChange={(novo) => void mudar(novo)} />
      </div>
    </Moldura>
  );
}
