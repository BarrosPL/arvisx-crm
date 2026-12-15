"use client";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import type { OperacaoDoAgente } from "@/lib/comentarios/agentes/servidor";
import { TETO_POR_HORA_MAXIMO, TETO_POR_HORA_MINIMO } from "@/lib/comentarios/agentes/vocabulario";
import { CircleNotch } from "@/lib/ui/icons";

import { useOperacao } from "./useOperacao";

/** Aba Limites (seção 9.1): o teto de decisões por hora, por conexão (seção 6.2). */
export function AbaLimites({
  agentId,
  operacao: inicial,
  somenteLeitura,
}: {
  agentId: string;
  operacao: OperacaoDoAgente;
  somenteLeitura: boolean;
}) {
  const t = useT();
  const { operacao, salvando, salvar } = useOperacao(agentId, inicial);
  const [teto, setTeto] = useState(String(operacao.teto_por_hora));
  const numero = Number(teto);
  const valido = Number.isInteger(numero) && numero >= TETO_POR_HORA_MINIMO && numero <= TETO_POR_HORA_MAXIMO;

  return (
    <Card className="flex max-w-xl flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="teto-por-hora">{t("Respostas por hora em cada conexão")}</Label>
        <Input
          id="teto-por-hora"
          type="number"
          inputMode="numeric"
          min={TETO_POR_HORA_MINIMO}
          max={TETO_POR_HORA_MAXIMO}
          value={teto}
          disabled={somenteLeitura || salvando}
          onChange={(e) => setTeto(e.target.value)}
          className="w-32"
        />
        <p className="text-xs text-muted-foreground">
          {t(
            "Passou desse número na última hora, os próximos comentários ficam com a equipe até a hora virar, e a Central avisa. Use de 1 a 200.",
          )}
        </p>
        {!valido && <p className="text-xs text-destructive">{t("Use um número de 1 a 200.")}</p>}
      </div>
      {!somenteLeitura && (
        <div>
          <Button
            disabled={!valido || salvando || numero === operacao.teto_por_hora}
            onClick={() => void salvar({ teto_por_hora: numero })}
          >
            {salvando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {t("Salvar")}
          </Button>
        </div>
      )}
    </Card>
  );
}
