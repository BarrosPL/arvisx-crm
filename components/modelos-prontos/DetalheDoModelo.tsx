"use client";
/**
 * O detalhe de um modelo — protótipo `telaDetalhe()`: avisos, "O que vem no
 * modelo" (as 12 partes, abre as 2 primeiras) e, ao lado, "Como instalar" com
 * os três modos e "O que o Vix nunca faz".
 */
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { MODOS, NUNCA_FAZ } from "@/lib/pacotes-de-ramo/rotulos";
import { BASE_DA_TELA } from "./dados";
import { Migalhas } from "./partes";
import { CorpoDaPeca, pecasDoModelo } from "./pecas";
import { useDetalhe } from "./useDetalhe";

function Aviso({ titulo, children, tom = "neutro" }: { titulo?: string; children: React.ReactNode; tom?: "neutro" | "atencao" }) {
  return (
    <div className={`rounded-md border p-3 text-sm ${tom === "atencao" ? "border-transparent bg-warning-bg text-warning-fg" : "border-border bg-surface-elevated"}`}>
      {titulo ? <div className="font-semibold">{titulo}</div> : null}
      {children}
    </div>
  );
}

export function DetalheDoModelo({ ramo }: { ramo: string }) {
  const t = useT();
  const { detalhe } = useDetalhe(ramo);
  const [modo, setModo] = useState<(typeof MODOS)[number]["id"]>("vix_comigo");

  if (!detalhe) {
    return (
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-2 sm:px-6" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-96 w-full" />
      </main>
    );
  }
  const p = detalhe.modelo;
  const instalado = detalhe.previa.instalacao !== null;

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-2 sm:px-6">
      <Migalhas trilha={[{ nome: p.nome }]} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{p.nome}</h1>
        <p className="text-text-muted">{p.resumo}</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-4">
          {p.validadoComClienteReal ? null : (
            <Aviso tom="atencao" titulo={t("Versão {n} em validação").replace("{n}", String(p.versao))}>
              {t("Ainda não foi testada numa empresa real do segmento.")}
              {p.revisaoPendente ? ` ${t("Falta: {o que}.").replace("{o que}", p.revisaoPendente.toLowerCase())}` : null}
            </Aviso>
          )}
          {p.avisos.semPortal ? (
            <Aviso titulo={t("Não inclui portal do cliente nem envio de documentos")}>
              {t("O acompanhamento do processo fica no funil Execução. Documentos continuam pelo canal seguro que a sua equipe já usa.")}
            </Aviso>
          ) : null}
          {p.avisos.publico ? <Aviso titulo={t("Feito para Portugal")}>{p.avisos.publico}</Aviso> : null}
          {p.avisos.jaExiste ? <Aviso>{p.avisos.jaExiste}</Aviso> : null}

          <section className="rounded-lg border border-border bg-surface">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
              <h2 className="text-base font-semibold">{t("O que vem no modelo")}</h2>
              <span className="text-sm text-text-muted">{t("Toque para ver o conteúdo")}</span>
            </div>
            {pecasDoModelo(p, t).map((pc, i) => (
              <details key={pc.k} className="group border-b border-border last:border-b-0" open={i < 2}>
                <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5">
                  <span className="flex-1 font-semibold">{pc.nome}</span>
                  <span className="font-mono text-xs text-text-muted">{pc.qtd}</span>
                  <ChevronDown className="h-4 w-4 transition group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="grid gap-2 px-5 pb-5 text-sm text-text-muted sm:pl-12">
                  <CorpoDaPeca p={p} k={pc.k} t={t} />
                </div>
              </details>
            ))}
          </section>
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-6">
          <section className="grid gap-3 rounded-lg border border-border bg-surface p-5">
            <h2 className="text-base font-semibold">{t("Como instalar")}</h2>
            {MODOS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setModo(m.id)}
                aria-pressed={modo === m.id}
                className={`grid gap-1 rounded-md border p-3 text-left text-sm ${modo === m.id ? "border-accent bg-accent-soft" : "border-border"}`}
              >
                <b>{t(m.nome)}</b>
                <span className="text-text-muted">{t(m.explica)}</span>
              </button>
            ))}
            {instalado ? (
              <Button asChild size="lg" className="w-full">
                <Link href={`${BASE_DA_TELA}/${p.id}/instalado`}>{t("Ver o que foi instalado")}</Link>
              </Button>
            ) : detalhe.pode.instalar ? (
              <Button asChild size="lg" className="w-full">
                <Link href={`${BASE_DA_TELA}/${p.id}/instalar?modo=${modo}`}>{t("Instalar com o Vix")}</Link>
              </Button>
            ) : (
              <p className="text-sm text-text-muted">{t("Só quem administra a empresa instala um modelo.")}</p>
            )}
            <p className="text-sm text-text-muted">{t("Leva cerca de 6 minutos. Nada do que você já tem é apagado ou renomeado.")}</p>
          </section>
          <section className="grid gap-2 rounded-lg border border-border bg-surface p-5">
            <h3 className="text-sm font-semibold">{t("O que o Vix nunca faz")}</h3>
            <ul className="m-0 list-disc pl-5 text-sm text-text-muted">
              {NUNCA_FAZ.map((_, i) => (
                <li key={i}>{t(NUNCA_FAZ[i]!)}</li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
