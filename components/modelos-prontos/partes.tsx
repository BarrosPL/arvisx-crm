"use client";
/**
 * Pedaços repetidos das telas dos Modelos prontos: o ícone do segmento, as
 * migalhas "Configurar › Empresa › Modelos prontos" e a moldura dos modais
 * pequenos (preferência do dono: criar e configurar em modal sobre a tela).
 */
import { Globe, Home, Shield, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { NOME_DA_TELA } from "@/lib/pacotes-de-ramo/rotulos";
import { BASE_DA_TELA } from "./dados";

const ICONES = { globe: Globe, sparkle: Sparkles, home: Home, shield: Shield } as const;

export function IconeDoModelo({ icone }: { icone: string }) {
  const Icone = ICONES[icone as keyof typeof ICONES] ?? Sparkles;
  return (
    <span className="grid h-10 w-10 flex-none place-items-center rounded-md bg-accent-soft text-accent" aria-hidden="true">
      <Icone className="h-5 w-5" />
    </span>
  );
}

export function Migalhas({ trilha = [] }: { trilha?: Array<{ nome: string; href?: string }> }) {
  const t = useT();
  return (
    <nav aria-label={t("Onde você está")} className="flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
      <Link href="/app/settings" className="hover:text-text">
        {t("Configurar")}
      </Link>
      <span aria-hidden="true">›</span>
      <Link href="/app/settings/tenant" className="hover:text-text">
        {t("Empresa")}
      </Link>
      <span aria-hidden="true">›</span>
      <Link href={BASE_DA_TELA} className="hover:text-text">
        {t(NOME_DA_TELA)}
      </Link>
      {trilha.map((p) => (
        <span key={p.nome} className="flex items-center gap-1.5">
          <span aria-hidden="true">›</span>
          {p.href ? (
            <Link href={p.href} className="hover:text-text">
              {p.nome}
            </Link>
          ) : (
            <span className="text-text">{p.nome}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function ModalPequeno({
  aberto,
  aoFechar,
  titulo,
  descricao,
  children,
  rodape,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao: string;
  children: ReactNode;
  rodape: ReactNode;
}) {
  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? aoFechar() : undefined)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-sm">{children}</div>
        <DialogFooter>{rodape}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Uma opção de rádio no estilo do protótipo (`.opcao`). */
export function Opcao({
  nome,
  marcada,
  aoMarcar,
  titulo,
  explica,
}: {
  nome: string;
  marcada: boolean;
  aoMarcar: () => void;
  titulo: string;
  explica: string;
}) {
  return (
    <label
      className={`flex cursor-pointer gap-3 rounded-md border p-3 ${marcada ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
    >
      <input type="radio" name={nome} checked={marcada} onChange={aoMarcar} className="mt-1" />
      <span className="grid gap-0.5">
        <b>{titulo}</b>
        <small className="text-text-muted">{explica}</small>
      </span>
    </label>
  );
}
