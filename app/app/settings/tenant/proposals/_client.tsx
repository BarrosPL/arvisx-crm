"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { CONFIGURAR_PROPOSTAS } from "@/components/area/ConfigurarDaArea";
import { CabecalhoDeConfigurar } from "@/components/shell/CabecalhoDeConfigurar";
import type { ApiSuccess } from "@/lib/api/wrappers";

interface Config { enabled: boolean; default_valid_days: number; default_conditions: string | null; avisar_no_whatsapp?: boolean }

export function ProposalsSettingsClient() {
  const t = useT();
  const router = useRouter();
  const [cfg, setCfg] = useState<Config | null>(null);
  // O link "Modelos de proposta" segue o valor SALVO, não o do switch ainda não
  // salvo: `onCheckedChange` muta `cfg`, e um switch virado sem salvar levaria
  // a uma tela que a rota responde 404 (issue #1889).
  const [enabledSalvo, setEnabledSalvo] = useState(false);
  const [erroLeitura, setErroLeitura] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [salvando, setSalvando] = useState(false);
  // O que está gravado: "Descartar" volta a ele.
  const [salvoCfg, setSalvoCfg] = useState<Config | null>(null);

  useEffect(() => {
    let ativa = true;
    apiClient.get<ApiSuccess<Config>>("/api/v1/settings/proposals").then((res) => {
      if (!ativa) return;
      setCfg(res.data);
      setSalvoCfg(res.data);
      setEnabledSalvo(res.data.enabled);
    }).catch(() => {
      if (ativa) setErroLeitura(true);
    });
    return () => { ativa = false; };
  }, [tentativa]);

  async function salvar() {
    if (!cfg) return;
    setSalvando(true);
    try {
      await apiClient.patch("/api/v1/settings/proposals", cfg);
      setEnabledSalvo(cfg.enabled);
      setSalvoCfg(cfg);
      // Sem isto o botão só voltava de "Salvando…" para "Salvar", e quem salvava
      // não tinha como saber se a mudança tinha sido gravada.
      toast.success(t("Configurações de propostas salvas."));
      // O menu (sidebar, ⌘K) vem do layout de `/app`, que não re-renderiza numa
      // navegação comum: sem isto, ligar não mostra a porta e desligar deixa um
      // link que leva a 404 até o F5.
      router.refresh();
    } catch (e) {
      showApiError(e);
    } finally {
      setSalvando(false);
    }
  }

  if (erroLeitura) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert">{t("Não consegui ler esta configuração agora.")}</p>
        <Button type="button" variant="outline" onClick={() => {
          setErroLeitura(false);
          setTentativa((valor) => valor + 1);
        }}>
          {t("Tentar novamente")}
        </Button>
      </div>
    );
  }
  if (!cfg) return <div className="p-6">{t("Carregando…")}</div>;

  const sujo = salvoCfg !== null && JSON.stringify(salvoCfg) !== JSON.stringify(cfg);

  // Protótipo #/propostas/configurar/propostas: o topo do "Configurar" da área,
  // a seção "Propostas" num cartão com rodapé Descartar / Salvar alterações e,
  // embaixo, o atalho largo para os Modelos de proposta.
  return (
    <div className="w-full space-y-4">
      <CabecalhoDeConfigurar
        titulo={t("Propostas")}
        area={t("Propostas")}
        voltarHref="/app/proposals"
        itens={CONFIGURAR_PROPOSTAS}
        atual="/app/settings/tenant/proposals"
      />
      <h2 className="pt-5 font-display text-lg font-semibold">{t("Propostas")}</h2>
      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="space-y-5 p-5">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="proposals_enabled" className="font-semibold">
              {t("Ligar propostas comerciais para esta organização")}
            </Label>
            <Switch id="proposals_enabled" checked={cfg.enabled} onCheckedChange={(v) => setCfg({ ...cfg, enabled: v })} />
          </div>
          <div className="space-y-1.5 lg:max-w-[50%]">
            <Label htmlFor="proposals_valid_days" className="text-[13px] font-semibold">{t("Validade padrão (dias)")}</Label>
            <Input
              id="proposals_valid_days"
              type="number"
              min={1}
              value={cfg.default_valid_days}
              onChange={(e) => setCfg({ ...cfg, default_valid_days: Number(e.target.value) })}
              aria-describedby="proposals_valid_days_ajuda"
            />
            {/* Vale para as duas portas: a tela Nova proposta já abre com esta
                validade (`novo/page.tsx`) e o rascunho da IA também a usa. */}
            <p id="proposals_valid_days_ajuda" className="text-[13px] text-muted-foreground">
              {t("Vale para toda proposta nova, feita pela equipe ou pela IA. Dá para mudar a data em cada proposta.")}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="proposals_conditions" className="text-[13px] font-semibold">{t("Condições padrão")}</Label>
            <Textarea
              id="proposals_conditions"
              rows={4}
              value={cfg.default_conditions ?? ""}
              onChange={(e) => setCfg({ ...cfg, default_conditions: e.target.value || null })}
              aria-describedby="proposals_conditions_ajuda"
            />
            <p id="proposals_conditions_ajuda" className="text-[13px] text-muted-foreground">
              {t("Entra em toda proposta nova em que o campo de condições ficar em branco.")}
            </p>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label htmlFor="proposals_avisar_whatsapp" className="font-semibold">
                {t("Avisar no WhatsApp da equipe quando a IA rascunhar uma proposta")}
              </Label>
              <p className="text-[13px] text-muted-foreground">
                {t("Usa o número configurado em Aviso no WhatsApp. Sem ele configurado e ligado, nada é enviado.")}
              </p>
            </div>
            <Switch
              id="proposals_avisar_whatsapp"
              checked={cfg.avisar_no_whatsapp !== false}
              onCheckedChange={(v) => setCfg({ ...cfg, avisar_no_whatsapp: v })}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3 max-lg:grid max-lg:grid-cols-2 max-lg:px-4 max-lg:[&>*]:w-full max-lg:[&>*]:min-w-0">
          <Button variant="outline" disabled={!sujo || salvando} onClick={() => salvoCfg && setCfg(salvoCfg)}>
            {t("Descartar")}
          </Button>
          <Button onClick={salvar} disabled={salvando}>
            {salvando ? t("Salvando…") : t("Salvar alterações")}
          </Button>
        </div>
      </section>
      {/* O link segue o valor SALVO (issue #1889): ver o comentário de `enabledSalvo`. */}
      {enabledSalvo ? (
        <Button asChild variant="outline" className="w-full">
          <Link href="/app/settings/tenant/proposals/modelos">{t("Modelos de proposta")}</Link>
        </Button>
      ) : null}
    </div>
  );
}
