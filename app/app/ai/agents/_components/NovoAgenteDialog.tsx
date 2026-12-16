"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { ABA_INICIAL, enderecoDaAba } from "@/lib/comentarios/agentes/tela";
import { ChatCircle, CircleNotch, Robot } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

type Tipo = "atendimento" | "comentarios";

const TIPOS: ReadonlyArray<{ id: Tipo; rotulo: string; frase: string }> = [
  {
    id: "atendimento",
    rotulo: "Atendimento de conversas",
    frase: "Responde mensagens no WhatsApp e nos canais de conversa.",
  },
  {
    id: "comentarios",
    rotulo: "Comentários",
    frase: "Sugere respostas aos comentários do Instagram e da página do Facebook.",
  },
];

/**
 * O "Novo agente" pergunta o tipo (spec do agente de comentários, seção 9.1):
 * atendimento segue para a tela de criação que já existe; comentários pede só o
 * nome, cria o agente com as instruções iniciais e abre o editor dele. Os dois
 * tipos aparecem em todo plano que tem a tela de agentes (decisão P2).
 */
export function NovoAgenteDialog({
  open,
  onOpenChange,
  tipoInicial = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tipoInicial?: Tipo | null;
}) {
  const t = useT();
  const router = useRouter();
  const [tipo, setTipo] = useState<Tipo | null>(tipoInicial);
  const [nome, setNome] = useState("");
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function fechar(aberto: boolean) {
    if (criando) return;
    if (!aberto) {
      setTipo(tipoInicial);
      setNome("");
      setErro(null);
    }
    onOpenChange(aberto);
  }

  async function continuar() {
    if (tipo === "atendimento") {
      router.push("/app/ai/agents/new");
      return;
    }
    setCriando(true);
    setErro(null);
    try {
      const r = await apiClient.post<{ data: { id: string } }>("/api/v1/ai/agents", {
        channel: "comments",
        name: nome.trim(),
      });
      router.push(enderecoDaAba(r.data.id, ABA_INICIAL));
    } catch (e) {
      setErro(e instanceof ApiError && e.message ? e.message : t("Não foi possível criar o agente. Tente de novo."));
      setCriando(false);
    }
  }

  const podeSeguir = tipo === "atendimento" || (tipo === "comentarios" && nome.trim().length > 0);

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("Novo agente")}</DialogTitle>
          <DialogDescription>{t("Que tipo de agente você quer criar?")}</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label={t("Tipo do agente")} className="grid gap-2">
          {TIPOS.map((op) => (
            <button
              key={op.id}
              type="button"
              role="radio"
              aria-checked={tipo === op.id}
              data-testid={`tipo-${op.id}`}
              disabled={criando}
              onClick={() => setTipo(op.id)}
              className={cn(
                "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                tipo === op.id ? "border-accent bg-accent-soft" : "hover:bg-surface-elevated",
              )}
            >
              {op.id === "atendimento" ? (
                <Robot size={20} aria-hidden className="mt-0.5 shrink-0" />
              ) : (
                <ChatCircle size={20} aria-hidden className="mt-0.5 shrink-0" />
              )}
              <span className="flex flex-col">
                <span className="text-sm font-medium">{t(op.rotulo)}</span>
                <span className="text-xs text-muted-foreground">{t(op.frase)}</span>
              </span>
            </button>
          ))}
        </div>
        {tipo === "comentarios" && (
          <div className="flex flex-col gap-1">
            <Label htmlFor="nome-do-novo-agente">{t("Nome do agente")}</Label>
            <Input
              id="nome-do-novo-agente"
              data-testid="nome-do-novo-agente"
              value={nome}
              maxLength={120}
              disabled={criando}
              autoFocus
              onChange={(e) => setNome(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && podeSeguir && !criando) void continuar();
              }}
            />
          </div>
        )}
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={criando} onClick={() => fechar(false)}>
            {t("Cancelar")}
          </Button>
          <Button data-testid="continuar-novo-agente" disabled={!podeSeguir || criando} onClick={() => void continuar()}>
            {criando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {tipo === "comentarios" ? t("Criar agente") : t("Continuar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
