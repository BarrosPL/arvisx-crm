"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ConfiguracaoDoRelatorioMensal } from "@/lib/relatorio-mensal/configuracao";

export function FormularioDoRelatorioMensal({
  inicial,
  podeEditar,
  temNumeroNoWhatsApp,
}: {
  inicial: ConfiguracaoDoRelatorioMensal;
  podeEditar: boolean;
  temNumeroNoWhatsApp: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [ligado, setLigado] = useState(inicial.ligado);
  const [emails, setEmails] = useState(inicial.emails_extras.join("\n"));
  const [whatsapp, setWhatsapp] = useState(inicial.whatsapp_ligado);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      await apiClient.put("/api/v1/settings/relatorio-mensal", {
        ligado,
        emails_extras: emails
          .split(/[\s,;]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        whatsapp_ligado: whatsapp,
      });
      toast.success(t("Configuração salva."));
      router.refresh();
    } catch (err) {
      showApiError(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Card className="p-6">
      <form onSubmit={salvar} className="space-y-5">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4"
            checked={ligado}
            disabled={!podeEditar}
            onChange={(e) => setLigado(e.target.checked)}
          />
          <span>
            <span className="font-medium">{t("Enviar o relatório mensal")}</span>
            <span className="block text-xs text-text-muted">{t("Por e-mail a todos os administradores da empresa.")}</span>
          </span>
        </label>

        <div className="space-y-1">
          <Label htmlFor="emails-extras">{t("Outros e-mails que recebem (opcional)")}</Label>
          <textarea
            id="emails-extras"
            rows={3}
            value={emails}
            disabled={!podeEditar || !ligado}
            onChange={(e) => setEmails(e.target.value)}
            className="w-full max-w-md rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <p className="text-xs text-text-muted">{t("Um por linha, até 10. Por exemplo, o sócio ou o contador.")}</p>
        </div>

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4"
            checked={whatsapp}
            disabled={!podeEditar || !ligado}
            onChange={(e) => setWhatsapp(e.target.checked)}
          />
          <span>
            <span className="font-medium">{t("Mandar também um resumo curto no WhatsApp")}</span>
            <span className="block text-xs text-text-muted">
              {temNumeroNoWhatsApp
                ? t("Vai para o número cadastrado em Avisos no WhatsApp.")
                : t("Nenhum número cadastrado em Avisos no WhatsApp: o resumo não tem para onde ir.")}{" "}
              <Link href="/app/ai/cases/avisos" className="underline">
                {t("Abrir Avisos no WhatsApp")}
              </Link>
            </span>
          </span>
        </label>

        <div className="flex flex-wrap gap-2">
          {podeEditar ? (
            <Button type="submit" disabled={salvando}>
              {t("Salvar")}
            </Button>
          ) : (
            <p className="text-xs text-text-muted">{t("Só quem administra a empresa muda esta configuração.")}</p>
          )}
          <Link href="/app/relatorio-mensal" className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-sm">
            {t("Ver os relatórios")}
          </Link>
        </div>
      </form>
    </Card>
  );
}
