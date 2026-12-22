"use client";
/**
 * Configurar › Empresa › Modelos prontos — protótipo `telaLista()`.
 *
 * O instalado no topo (com "Ver o que foi instalado", "Desfazer" e o aviso de
 * versão nova, só oferecida), depois "Instalar outro modelo" e "Próximos
 * segmentos".
 */
import Link from "next/link";
import { useEffect, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { FRASE_DA_TELA, NOME_DA_TELA } from "@/lib/pacotes-de-ramo/rotulos";
import { BASE_DA_API, BASE_DA_TELA, dataCurta, type Lista, type ModeloListado } from "./dados";
import { IconeDoModelo, Migalhas } from "./partes";

const QUANDO = { segunda: "Segunda leva", sob_procura: "Sob procura" } as const;

function CartaoDoModelo({ m }: { m: ModeloListado }) {
  const t = useT();
  return (
    <Link
      href={`${BASE_DA_TELA}/${m.id}`}
      className="grid gap-3 rounded-lg border border-border bg-surface p-5 text-text no-underline transition hover:border-border-strong hover:shadow-sm"
    >
      <div className="flex items-center gap-3">
        <IconeDoModelo icone={m.icone} />
        <span>
          <span className="text-lg font-semibold leading-tight">{m.nome}</span>
          <br />
          <span className="text-sm text-text-muted">{m.como_se_apresenta}</span>
        </span>
      </div>
      <p className="text-sm text-text-muted">{m.resumo}</p>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="neutral">
          {t("{n} funis").replace("{n}", String(m.numeros.funis))} · {t("{n} etapas").replace("{n}", String(m.numeros.etapas))}
        </Badge>
        <Badge variant="neutral">{t("{n} campos").replace("{n}", String(m.numeros.campos))}</Badge>
        <Badge variant="neutral">{t("{n} respostas rápidas").replace("{n}", String(m.numeros.respostas))}</Badge>
        <Badge variant="default">{t("4 agentes de IA")}</Badge>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-sm text-text-muted">
        <span>{t("Versão {n}").replace("{n}", String(m.versao))}</span>
        {m.validado_com_cliente_real ? null : <Badge variant="warning">{t("Em validação")}</Badge>}
      </div>
    </Link>
  );
}

export function ListaDeModelos() {
  const t = useT();
  const [lista, setLista] = useState<Lista | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<Lista>>(BASE_DA_API, { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setLista(res.data))
      .catch((e: unknown) => !controller.signal.aborted && showApiError(e));
    return () => controller.abort();
  }, []);

  const instalados = lista?.modelos.filter((m) => m.instalacao) ?? [];
  const outros = lista?.modelos.filter((m) => !m.instalacao) ?? [];

  return (
    <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 pb-10 pt-2 sm:px-6">
      <Migalhas />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t(NOME_DA_TELA)}</h1>
        <p className="text-text-muted">{t(FRASE_DA_TELA)}</p>
      </div>

      {!lista ? (
        <div className="grid gap-3" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <>
          {instalados.map((m) => (
            <section key={m.id} className="rounded-lg border border-border bg-surface">
              <div className="flex flex-wrap items-center gap-4 p-5">
                <IconeDoModelo icone={m.icone} />
                <div className="min-w-[240px] flex-1">
                  <div className="text-lg font-semibold">
                    {m.nome}{" "}
                    <Badge variant={m.instalacao!.estado === "parcial" ? "warning" : "success"} className="ml-1.5">
                      {m.instalacao!.estado === "parcial" ? t("Parou no meio") : t("Instalado")}
                    </Badge>
                  </div>
                  <div className="text-sm text-text-muted">
                    {t("Versão {n} · instalado em {data}")
                      .replace("{n}", String(m.instalacao!.versao))
                      .replace("{data}", dataCurta(m.instalacao!.criado_em))}
                  </div>
                </div>
                <Button asChild variant="secondary">
                  <Link href={`${BASE_DA_TELA}/${m.id}/instalado`}>{t("Ver o que foi instalado")}</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href={`${BASE_DA_TELA}/${m.id}/instalado?modal=desfazer-tudo`}>{t("Desfazer")}</Link>
                </Button>
              </div>
              {m.instalacao!.versao_nova ? (
                <div className="mx-5 mb-5 flex flex-wrap items-center gap-3 rounded-md border border-border bg-accent-soft p-3">
                  <div className="flex-1 text-sm">
                    <div className="font-semibold">{t("Versão {n} disponível").replace("{n}", String(m.versao))}</div>
                    {t("Nada muda sem o seu clique, e o que você editou fica como está.")}
                  </div>
                  <Button asChild size="sm" variant="secondary">
                    <Link href={`${BASE_DA_TELA}/${m.id}/instalado?modal=atualizar`}>{t("Ver o que muda")}</Link>
                  </Button>
                </div>
              ) : null}
            </section>
          ))}

          <div className="rounded-md border border-border bg-surface-elevated p-3 text-sm text-text-muted">
            {t("Incluído em todos os planos (Start, Growth e Scale). Instalar um modelo não muda o seu plano nem a sua cobrança.")}
          </div>

          {outros.length > 0 ? (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">
                {instalados.length > 0 ? t("Instalar outro modelo") : t("Escolha o seu segmento")}{" "}
                <small className="text-sm font-normal text-text-muted">{t("dá para ter mais de um; o que já existe não é tocado")}</small>
              </h2>
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
                {outros.map((m) => (
                  <CartaoDoModelo key={m.id} m={m} />
                ))}
              </div>
            </section>
          ) : null}

          <section className="grid gap-3">
            <h2 className="text-lg font-semibold">
              {t("Próximos segmentos")}{" "}
              <small className="text-sm font-normal text-text-muted">{t("ainda sem modelo pronto; o Vix monta pelo que você contar")}</small>
            </h2>
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]">
              {lista.proximos.map((o) => (
                <div
                  key={o.nome}
                  className="flex items-center justify-between gap-2 rounded-md border border-dashed border-border-strong px-3.5 py-2.5 text-sm text-text-muted"
                >
                  <span>{o.nome}</span>
                  <Badge variant="neutral">{t(QUANDO[o.quando])}</Badge>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
