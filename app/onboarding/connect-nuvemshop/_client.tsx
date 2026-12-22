"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { useT } from "@/hooks/i18n/useT";
import { irAoDesafioDeMfa } from "@/lib/auth/ir-ao-desafio-de-mfa";

import { Button } from "@/components/ui/button";
import { connectNuvemshop } from "@/app/actions/integrations/connectNuvemshop";
import {
  skipNuvemshop,
  markNuvemshopConfigured,
} from "@/app/actions/onboarding/skipWhatsapp";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { BotaoVoltar } from "../_components/Voltar";

export function ConnectNuvemshopClient() {
  const t = useT();
  const [pending, startTransition] = useTransition();
  // Por PROP do servidor, nunca `branding()`: no navegador aquela função lê
  // `window.__PUBLIC_ENV__` (a marca do BANCO) e no SSR lê `process.env` (só o
  // `.env`). Renderizar o nome a partir dela faz o texto do servidor divergir do
  // hidratado — hydration mismatch. Ver `lib/branding/contexto.tsx`.
  const marca = useMarcaDaInstalacao();

  return (
    <div className="grid gap-4 [&>*]:min-w-0">
    <section className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
      <p className="text-[13px]">
        {t("Ao clicar em")} <strong>{t("Conectar")}</strong> {t("você será redirecionado para autorizar o")}{" "}
        {marca.name} {t("na sua conta Nuvemshop.")}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await connectNuvemshop();
              if (res && !res.ok) {
                if (res.error === "mfa_required") {
                  irAoDesafioDeMfa();
                } else if (res.error === "not_configured") {
                  toast.message(t("Nuvemshop ainda não configurado neste ambiente."), {
                    description: t("Pule por enquanto e configure depois em Integrações."),
                  });
                } else {
                  toast.error(`${t("Erro:")} ${res.error}`);
                }
              }
            })
          }
        >
          {t("Conectar")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={() => startTransition(() => void markNuvemshopConfigured())}
        >
          {t("Já conectei")}
        </Button>
      </div>
    </section>
    {/* Linha de navegação do protótipo. "Continuar" segue sem marcar a loja
        como conectada (é o mesmo efeito de pular: a conexão de verdade é
        marcada pelo "Já conectei" ou pela volta da autorização). */}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <BotaoVoltar atual="connect-nuvemshop" />
      <span className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={() => startTransition(() => void skipNuvemshop())}
        >
          {t("Pular por enquanto")}
        </Button>
        <Button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => void skipNuvemshop())}
        >
          {t("Continuar")}
        </Button>
      </span>
    </div>
    </div>
  );
}
