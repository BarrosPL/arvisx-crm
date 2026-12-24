"use client";

import { Check, MoreHorizontal, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { pularModelo } from "@/app/actions/onboarding/modelo";
import { IconeDoModelo } from "@/components/modelos-prontos/partes";
import { CorpoDaPeca, pecasDoModelo } from "@/components/modelos-prontos/pecas";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import type { PacoteDeRamo } from "@/lib/pacotes-de-ramo/esquema";

const OUTRO = "outro";

/**
 * Quem respondeu "Outro" no cadastro: o passo segue como quando se escolhe
 * "Outro tipo de negócio" aqui (fica resolvido sem modelo e o onboarding
 * continua), sem fazer a pergunta de novo. Um envio só, mesmo com efeito duplo.
 */
export function SeguirComoOutro() {
  const t = useT();
  const enviado = useRef(false);
  useEffect(() => {
    if (enviado.current) return;
    enviado.current = true;
    void pularModelo("outro");
  }, []);
  return (
    <div className="space-y-3" role="status" aria-live="polite" data-testid="passo-modelo-seguindo">
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-24 rounded-lg" />
      <p className="text-sm text-text-muted">{t("Preparando os próximos passos…")}</p>
    </div>
  );
}

export function EscolherModelo({ modelos }: { modelos: PacoteDeRamo[] }) {
  const t = useT();
  const router = useRouter();
  const [escolhido, setEscolhido] = useState<string>(modelos[0]?.id ?? OUTRO);
  const [verTudo, setVerTudo] = useState(false);
  const [pendente, iniciar] = useTransition();
  const modelo = modelos.find((m) => m.id === escolhido) ?? null;

  const opcao = (id: string, conteudo: React.ReactNode) => (
    <label
      key={id}
      className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${escolhido === id ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
    >
      <input
        type="radio"
        name="segmento"
        className="sr-only"
        checked={escolhido === id}
        onChange={() => {
          setEscolhido(id);
          setVerTudo(false);
        }}
      />
      {conteudo}
    </label>
  );

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">{t("Qual é o seu negócio?")}</h2>
        <p className="text-[13px] text-muted-foreground">
          {t("Comece com tudo configurado para o seu tipo de negócio. Você vê o que vem antes de instalar e pode desfazer depois.")}
        </p>
      </header>

      <section className="grid gap-2 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2" role="radiogroup" aria-label={t("Qual é o seu negócio?")}>
        {modelos.map((m) =>
          opcao(
            m.id,
            <>
              <IconeDoModelo icone={m.icone} />
              <span className="grid gap-0.5 text-sm">
                <b>{m.nome}</b>
                <small className="text-text-muted">{m.comoSeApresenta}</small>
              </span>
            </>,
          ),
        )}
        {opcao(
          OUTRO,
          <>
            <span className="grid h-10 w-10 flex-none place-items-center rounded-md bg-accent-soft text-accent" aria-hidden="true">
              <MoreHorizontal className="h-5 w-5" />
            </span>
            <span className="grid gap-0.5 text-sm">
              <b>{t("Outro tipo de negócio")}</b>
              <small className="text-text-muted">{t("Sem modelo pronto: o Vix monta pelo que você contar")}</small>
            </span>
          </>,
        )}
      </section>

      {modelo ? (
        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h3 className="font-semibold">{t("O que vem no modelo {nome}").replace("{nome}", modelo.nome)}</h3>
            <Button size="sm" variant="ghost" onClick={() => setVerTudo((v) => !v)} aria-expanded={verTudo}>
              {t("Ver tudo")}
            </Button>
          </div>
          <div className="grid gap-3 p-4 text-sm">
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {pecasDoModelo(modelo, t).map((x) => (
                <li key={x.k} className="flex items-start gap-1.5">
                  <Check className="mt-0.5 h-3.5 w-3.5 flex-none text-accent" aria-hidden="true" />
                  <span>
                    <b>{x.nome}</b> · {x.qtd}
                  </span>
                </li>
              ))}
            </ul>
            {verTudo ? (
              <div className="grid gap-4 border-t border-border pt-3">
                {pecasDoModelo(modelo, t).map((x) => (
                  <div key={x.k} className="grid gap-1.5">
                    <b>{x.nome}</b>
                    <CorpoDaPeca p={modelo} k={x.k} t={t} />
                  </div>
                ))}
              </div>
            ) : null}
            <p className="text-text-muted">
              {t("Tudo nasce desligado: os agentes em ensaio, follow-ups e automações parados. Nada fala com o seu cliente até você publicar.")}
            </p>
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={pendente} onClick={() => iniciar(() => pularModelo("pular"))}>
          {t("Pular, monto do zero")}
        </Button>
        {modelo ? (
          <Button disabled={pendente} onClick={() => router.push(`/onboarding/modelo/${encodeURIComponent(modelo.id)}?modo=vix_comigo`)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t("Instalar com o Vix")}
          </Button>
        ) : (
          <Button disabled={pendente} onClick={() => iniciar(() => pularModelo("outro"))}>
            {t("Continuar")}
          </Button>
        )}
      </div>
    </div>
  );
}
