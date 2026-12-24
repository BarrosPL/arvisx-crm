"use client";

import { useState } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/hooks/i18n/useT";

import { ActivityReportClient } from "./ActivityReportClient";
import { SeletorDePeriodo } from "./SeletorDePeriodo";
import { TagReportClient } from "./TagReportClient";

/**
 * Relatórios (`/app/activities`) em DUAS abas — Atividades e Por etiqueta
 * (#1891).
 *
 * A porta no menu continua sendo a entrada `/app/activities` de
 * `lib/navigation/catalogo.ts` (sidebar do grupo Análise): a aba é navegação
 * interna da tela, como Atendimento em `/app/team` e as de Conexões.
 * `tests/unit/navegacao-completude.test.ts` recusa href com query string no
 * registro ("todo destino do registro aponta para uma tela que existe"), então
 * registrar `/app/activities?aba=etiquetas` reprovaria o gate — quem chega
 * aqui chega pela porta que já existe, e `?aba=` deixa a aba endereçável.
 *
 * O parâmetro só escolhe por onde a tela ABRIR; trocar de aba é estado local,
 * sem mexer no histórico (como em `/app/team`).
 *
 * Painel (protótipo `dashboards/atividades.html`): abas, Período e a contagem
 * moram numa fileira só, acima das duas abas. Por isso o período é UM para as
 * duas (antes cada aba tinha o seu seletor, os dois começando em 7 dias), e a
 * contagem vem da aba aberta, que a informa por `aoContar` — nenhuma consulta
 * nova: é o mesmo `total` que cada aba já recebia.
 */
export function Relatorios({ abaInicial }: { abaInicial: string }) {
  const t = useT();
  const [aba, setAba] = useState(abaInicial);
  const [dias, setDias] = useState<number>(7);
  const [totais, setTotais] = useState<{ atividades: number | null; etiquetas: number | null }>({
    atividades: null,
    etiquetas: null,
  });

  const total = aba === "etiquetas" ? totais.etiquetas : totais.atividades;
  const contagem =
    total === null ? null : aba === "etiquetas" ? (
      <p className="text-sm text-text-subtle tabular-nums" data-testid="total-de-etiquetagens">
        {total} {total === 1 ? t("etiquetagem") : t("etiquetagens")}
      </p>
    ) : (
      <p className="text-sm text-text-subtle tabular-nums" data-testid="total-de-atividades">
        {total} {total === 1 ? t("acontecimento") : t("acontecimentos")}
      </p>
    );

  return (
    <Tabs value={aba} onValueChange={setAba} className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <TabsList>
          <TabsTrigger value="atividades">{t("Atividades")}</TabsTrigger>
          <TabsTrigger value="etiquetas">{t("Por etiqueta")}</TabsTrigger>
        </TabsList>
        <div className="flex flex-wrap items-center gap-2.5">
          <SeletorDePeriodo dias={dias} aoMudar={setDias} />
          {contagem}
        </div>
      </div>
      <TabsContent value="atividades" className="mt-4 flex flex-col gap-4">
        <ActivityReportClient
          dias={dias}
          aoContar={(n) => setTotais((v) => (v.atividades === n ? v : { ...v, atividades: n }))}
        />
      </TabsContent>
      <TabsContent value="etiquetas" className="mt-4 flex flex-col gap-4">
        <TagReportClient
          dias={dias}
          aoContar={(n) => setTotais((v) => (v.etiquetas === n ? v : { ...v, etiquetas: n }))}
        />
      </TabsContent>
    </Tabs>
  );
}
