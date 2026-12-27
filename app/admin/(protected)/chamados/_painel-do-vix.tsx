"use client";

/**
 * O PAINEL DE USO DO VIX, para a administração da plataforma (Fase 1, decisão
 * do dono de 25/12/2026): quanto custa, o que ele faz e se as pessoas aceitam
 * os cartões. Só números e nomes de ferramenta; nenhum texto de conversa.
 */
import { useEffect, useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

const PERIODOS = [1, 7, 30, 90] as const;
type Periodo = (typeof PERIODOS)[number];

interface Organizacao {
  organization_id: string;
  mensagens: number;
  pessoas: number;
  conversas: number;
  falhas: number;
  tokens_de_entrada: number;
  tokens_de_saida: number;
  tokens_cache_leitura: number;
  custo_usd_cents: number;
  sem_custo: number;
  chamadas_de_ferramenta: number;
  cartoes_propostos: number;
  modelos: string[];
  empresa: { nome: string; slug: string } | null;
}

interface Painel {
  periodo: { dias: Periodo; desde: string };
  em_vigor: { pagador: string; modelo: string; esforco: string; teto_diario_usd_cents: number };
  resumo: {
    mensagens: number;
    empresas: number;
    pessoas: number;
    custo_usd_cents: number;
    custo_medio_por_mensagem_usd_cents: number;
    fracao_do_cache: number;
    falhas: number;
    cartoes_propostos: number;
    cartoes_executados: number;
    taxa_de_aceite: number | null;
  };
  organizacoes: Organizacao[];
  ferramentas: { ferramenta: string; chamadas: number; organizacoes: number }[];
  cartoes: { capacidade: string; propostos: number; executados: number; recusados: number; falharam: number; expirados: number }[];
}

/** Centavos de dólar em "US$ 1,23" (ou "US$ 0,004" quando é fração de centavo). */
function dolares(centavos: number): string {
  const usd = centavos / 100;
  const casas = usd > 0 && usd < 0.01 ? 4 : 2;
  return `US$ ${usd.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;
}

const porcento = (f: number) => `${Math.round(f * 100)}%`;
const inteiro = (n: number) => n.toLocaleString("pt-BR");

function Numero({ rotulo, valor, testid }: { rotulo: string; valor: string; testid: string }) {
  return (
    <div className="rounded-lg border p-3" data-testid={testid}>
      <div className="text-xs text-muted-foreground">{rotulo}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{valor}</div>
    </div>
  );
}

export function PainelDoVix() {
  const t = useT();
  const [dias, setDias] = useState<Periodo>(7);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/v1/admin/assistente/painel?dias=${dias}`, { cache: "no-store" })
      .then(async (r) => {
        const corpo = (await r.json().catch(() => null)) as { data?: Painel } | null;
        if (!vivo) return;
        if (r.ok && corpo?.data) setPainel(corpo.data);
        else setFalhou(true);
      })
      .catch(() => {
        if (vivo) setFalhou(true);
      });
    return () => {
      vivo = false;
    };
  }, [dias]);

  return (
    <section className="space-y-4" data-testid="painel-do-vix">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{t("Painel de uso do Vix")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Quanto o Vix custa, o que ele consulta e se as pessoas aceitam os cartões. O custo é estimado pela tabela de preços do modelo.")}
          </p>
        </div>
        <div role="group" aria-label={t("Período")} className="flex gap-1">
          {PERIODOS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                if (p === dias) return;
                // Limpa aqui, no clique, e não no efeito: o efeito só busca.
                setPainel(null);
                setFalhou(false);
                setDias(p);
              }}
              aria-pressed={dias === p}
              className={cn(
                "rounded-full border px-3 py-1 text-xs",
                dias === p ? "border-transparent bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {p === 1 ? t("Hoje") : t("{n} dias").replace("{n}", String(p))}
            </button>
          ))}
        </div>
      </div>

      {falhou ? (
        <p role="alert" className="text-sm text-destructive">
          {t("Não foi possível carregar o uso do assistente.")}
        </p>
      ) : painel === null ? (
        <p className="text-sm text-muted-foreground">{t("Carregando...")}</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground" data-testid="painel-do-vix-em-vigor">
            {t("Em vigor")}: {painel.em_vigor.modelo} · {t("esforço")} {painel.em_vigor.esforco} · {t("teto por empresa por dia")}{" "}
            {dolares(painel.em_vigor.teto_diario_usd_cents)} · {t("pagador")} {painel.em_vigor.pagador}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Numero testid="vix-mensagens" rotulo={t("Mensagens")} valor={inteiro(painel.resumo.mensagens)} />
            <Numero testid="vix-empresas" rotulo={t("Empresas")} valor={inteiro(painel.resumo.empresas)} />
            <Numero testid="vix-custo" rotulo={t("Custo estimado")} valor={dolares(painel.resumo.custo_usd_cents)} />
            <Numero
              testid="vix-custo-medio"
              rotulo={t("Custo médio por mensagem")}
              valor={dolares(painel.resumo.custo_medio_por_mensagem_usd_cents)}
            />
            <Numero testid="vix-cache" rotulo={t("Entrada vinda do cache")} valor={porcento(painel.resumo.fracao_do_cache)} />
            <Numero
              testid="vix-aceite"
              rotulo={t("Cartões aceitos")}
              valor={
                painel.resumo.taxa_de_aceite === null
                  ? "—"
                  : `${inteiro(painel.resumo.cartoes_executados)} (${porcento(painel.resumo.taxa_de_aceite)})`
              }
            />
          </div>

          {painel.organizacoes.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="painel-do-vix-vazio">
              {t("Nenhuma empresa usou o assistente neste período.")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("Empresa")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Mensagens")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Pessoas")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Custo estimado")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Consultas")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Cartões")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Falhas")}</th>
                    <th className="px-3 py-2 font-medium">{t("Modelo")}</th>
                  </tr>
                </thead>
                <tbody>
                  {painel.organizacoes.map((o) => (
                    <tr key={o.organization_id} className="border-t" data-testid="painel-do-vix-empresa">
                      <td className="px-3 py-2">{o.empresa?.nome ?? o.organization_id}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{inteiro(o.mensagens)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{inteiro(o.pessoas)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {dolares(o.custo_usd_cents)}
                        {o.sem_custo > 0 ? <span className="text-muted-foreground"> *</span> : null}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{inteiro(o.chamadas_de_ferramenta)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{inteiro(o.cartoes_propostos)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{inteiro(o.falhas)}</td>
                      <td className="px-3 py-2 text-xs">{o.modelos.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {painel.organizacoes.some((o) => o.sem_custo > 0) ? (
                <p className="border-t px-3 py-2 text-xs text-muted-foreground">
                  {t("* Parte das mensagens não tem custo gravado (anteriores à medição).")}
                </p>
              ) : null}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm" data-testid="painel-do-vix-ferramentas">
                <thead className="bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("Ferramenta")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Chamadas")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Empresas")}</th>
                  </tr>
                </thead>
                <tbody>
                  {painel.ferramentas.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-2 text-muted-foreground">
                        {t("Nenhuma consulta no período.")}
                      </td>
                    </tr>
                  ) : (
                    painel.ferramentas.map((f) => (
                      <tr key={f.ferramenta} className="border-t">
                        <td className="px-3 py-2 font-mono text-xs">{f.ferramenta}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(f.chamadas)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(f.organizacoes)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm" data-testid="painel-do-vix-cartoes">
                <thead className="bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("Cartão")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Propostos")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Aceitos")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Recusados")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Expirados")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("Falharam")}</th>
                  </tr>
                </thead>
                <tbody>
                  {painel.cartoes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-2 text-muted-foreground">
                        {t("Nenhum cartão no período.")}
                      </td>
                    </tr>
                  ) : (
                    painel.cartoes.map((c) => (
                      <tr key={c.capacidade} className="border-t">
                        <td className="px-3 py-2 font-mono text-xs">{c.capacidade}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(c.propostos)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(c.executados)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(c.recusados)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(c.expirados)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{inteiro(c.falharam)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
