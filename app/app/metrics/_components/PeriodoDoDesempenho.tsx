"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import {
  janelaDoDesempenho,
  type DiasDoPeriodo,
  type JanelaIso,
} from "@/lib/metrics/periodo-do-desempenho";
import { cidadeDoFuso } from "@/lib/tempo/fusos";

type Erro = Extract<ReturnType<typeof janelaDoDesempenho>, { erro: string }>["erro"];

const VAZIO = { de: "", ate: "" };

const MENSAGENS: Record<Erro, string> = {
  incompleto: "Preencha a data inicial e a data final.",
  data: "Informe datas válidas.",
  ordem: "A data inicial deve ser anterior ou igual à data final.",
  limite: "Escolha um período de até 90 dias.",
  fuso: "Este período não pode ser usado no fuso da organização. Escolha outras datas.",
};

interface Props {
  fuso: string;
  aplicado: DiasDoPeriodo | null;
  onApply: (periodo: DiasDoPeriodo, janela: JanelaIso) => void;
  onClear: () => void;
  /**
   * Os outros filtros da tela (Atendente, Exportar vendas), na MESMA fileira
   * do período, como no protótipo dos painéis. Ficam fora do `<form>`: o
   * Aplicar só aplica as datas.
   */
  children?: ReactNode;
}

export function PeriodoDoDesempenho({ fuso, aplicado, onApply, onClear, children }: Props) {
  const t = useT();
  const idioma = useTagDeIdioma();
  const [rascunho, setRascunho] = useState<DiasDoPeriodo>(VAZIO);
  const [erro, setErro] = useState<Erro | null>(null);
  const formatar = (data: string) =>
    new Date(`${data}T00:00:00Z`).toLocaleDateString(idioma, { timeZone: "UTC" });

  function aplicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const resultado = janelaDoDesempenho(rascunho, fuso);
    if ("erro" in resultado) {
      setErro(resultado.erro);
      return;
    }
    setErro(null);
    onApply(rascunho, resultado.janela);
  }

  function limpar() {
    setRascunho(VAZIO);
    setErro(null);
    onClear();
  }

  function editar(campo: keyof DiasDoPeriodo, valor: string) {
    setRascunho((anterior) => ({ ...anterior, [campo]: valor }));
    setErro(null);
  }

  // Desenho do protótipo dos painéis (`dashboards/desempenho`): Data inicial e
  // Data final, Aplicar, Limpar (fantasma) e os outros filtros na mesma
  // fileira; o "Período exibido" na linha de baixo. O fuso vai na dica. No
  // celular as duas datas dividem a linha e o resto ocupa a linha inteira.
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 items-end gap-2 lg:flex lg:flex-wrap">
        <form
          aria-label={t("Período do desempenho")}
          className="contents"
          onSubmit={aplicar}
        >
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-text-muted">
            {t("Data inicial")}
            <Input
              type="date"
              className="w-full font-normal text-text lg:w-[170px]"
              value={rascunho.de}
              onChange={(evento) => editar("de", evento.target.value)}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-text-muted">
            {t("Data final")}
            <Input
              type="date"
              className="w-full font-normal text-text lg:w-[170px]"
              value={rascunho.ate}
              onChange={(evento) => editar("ate", evento.target.value)}
            />
          </label>
          <Button type="submit" className="lg:h-10">{t("Aplicar")}</Button>
          <Button type="button" variant="ghost" className="text-text lg:h-10" onClick={limpar}>
            {t("Limpar")}
          </Button>
        </form>
        {children ? (
          <div className="col-span-2 flex flex-col gap-2 lg:contents">{children}</div>
        ) : null}
      </div>
      {erro && <p role="alert" className="text-sm text-destructive">{t(MENSAGENS[erro])}</p>}
      <p role="status" className="text-sm text-text-muted" title={cidadeDoFuso(fuso)}>
        <span className="font-semibold text-text">{t("Período exibido")} </span>
        {aplicado ? `${formatar(aplicado.de)} – ${formatar(aplicado.ate)}` : t("Últimos 30 dias")}
      </p>
    </div>
  );
}
