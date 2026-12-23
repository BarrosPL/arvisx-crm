"use client";
/**
 * A instalação assistida — protótipo `telaInstalar()`: as partes na ordem do
 * motor, o progresso e, ao lado, o Vix com os três modos.
 *
 * Nada é gravado antes do clique em Instalar. Nome repetido SEMPRE pergunta
 * (D3): o botão só libera quando todo conflito tem resposta, e a sugestão é
 * sempre "usar o que já existe".
 */
import { AlertTriangle, Check, Clock } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { PERGUNTAS_GERAIS } from "@/lib/pacotes-de-ramo";
import { EXPLICACAO_DA_DECISAO, MODOS, ROTULO_DA_DECISAO, ROTULO_DA_PECA } from "@/lib/pacotes-de-ramo/rotulos";
import type { Peca } from "@/lib/pacotes-de-ramo/vocabulario";
import type { AjustesDoPedido } from "@/lib/pacotes-de-ramo/motor/ajustes";
import { randomId } from "@/lib/random-id";
import { AjustarAntes } from "./AjustarAntes";
import { BASE_DA_API, BASE_DA_TELA, type ItemDaPrevia } from "./dados";
import { Migalhas, ModalPequeno, Opcao } from "./partes";
import { pecasDoModelo } from "./pecas";
import { useDetalhe } from "./useDetalhe";

type Decisao = keyof typeof ROTULO_DA_DECISAO;
type Modo = (typeof MODOS)[number]["id"];
const DECISOES = Object.keys(ROTULO_DA_DECISAO) as Decisao[];

/** Os conflitos que pedem resposta agora. Campo só conta se o funil dele for reaproveitado. */
function conflitosAbertos(previa: ItemDaPrevia[], decisoes: Record<string, Decisao>): ItemDaPrevia[] {
  return previa.filter((i) => {
    if (i.acao !== "conflito") return false;
    if (i.peca === "campos" && i.conflito?.se_usar_o_funil) {
      const funil = previa.find((f) => f.peca === "funis" && !f.chave.includes(":") && f.nome === i.conflito!.se_usar_o_funil);
      return funil ? decisoes[funil.decisao] === "usar_existente" : false;
    }
    return true;
  });
}

/**
 * `depoisDeInstalar`: quem usa a tela fora de Configurar (o passo "Qual é o seu
 * negócio?" dos Primeiros passos) decide para onde a pessoa vai depois do clique.
 * Ausente = "O que foi instalado", como sempre.
 */
export function InstalarModelo({ ramo, depoisDeInstalar }: { ramo: string; depoisDeInstalar?: () => Promise<void> }) {
  const t = useT();
  const router = useRouter();
  const inicial = useSearchParams().get("modo");
  const { detalhe, recarregar } = useDetalhe(ramo);
  const [modo, setModo] = useState<Modo>(MODOS.some((m) => m.id === inicial) ? (inicial as Modo) : "vix_comigo");
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [decisoes, setDecisoes] = useState<Record<string, Decisao>>({});
  const [resolvendo, setResolvendo] = useState<ItemDaPrevia | null>(null);
  const [escolha, setEscolha] = useState<Decisao>("usar_existente");
  const [instalando, setInstalando] = useState(false);
  const [ajustes, setAjustes] = useState<AjustesDoPedido>({});
  const [ajustando, setAjustando] = useState(false);
  // Conflitos que só aparecem com os ajustes (atalho trocado que coincide com um
  // da empresa): a prévia da tela é a do modelo, então vêm da recusa 409.
  const [doAjuste, setDoAjuste] = useState<ItemDaPrevia[]>([]);
  const [chave] = useState(() => randomId());

  const abertos = useMemo(() => {
    if (!detalhe) return [];
    const extras = new Map(doAjuste.map((c) => [c.decisao, c]));
    return conflitosAbertos([...detalhe.previa.itens.filter((i) => !extras.has(i.decisao)), ...extras.values()], decisoes);
  }, [detalhe, decisoes, doAjuste]);
  const semResposta = abertos.filter((c) => !decisoes[c.decisao]);

  if (!detalhe) {
    return (
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-2 sm:px-6" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-96 w-full" />
      </main>
    );
  }
  const p = detalhe.modelo;
  const pecas = pecasDoModelo(p, t);
  const registro = detalhe.registro;
  const estadoDaPeca = (k: Peca): "feito" | "conflito" | "falhou" | "falta" => {
    if (abertos.some((c) => c.peca === k && !decisoes[c.decisao])) return "conflito";
    const daPeca = registro.filter((r) => r.peca === k);
    if (daPeca.some((r) => r.situacao === "falhou")) return "falhou";
    if (k === "produtos") return detalhe.previa.instalacao ? "feito" : "falta";
    if (daPeca.length > 0) return "feito";
    return "falta";
  };
  const feitos = pecas.filter((x) => estadoDaPeca(x.k) === "feito").length;

  function abrirConflito(c: ItemDaPrevia) {
    setEscolha(decisoes[c.decisao] ?? "usar_existente");
    setResolvendo(c);
  }

  async function instalar() {
    setInstalando(true);
    try {
      await apiClient.post(
        `${BASE_DA_API}/${encodeURIComponent(p.id)}/instalar`,
        { modo, respostas: Object.fromEntries(Object.entries(respostas).filter(([, v]) => v.trim())), decisoes, ajustes },
        { idempotencyKey: chave, timeoutMs: 120_000 },
      );
      if (depoisDeInstalar) await depoisDeInstalar();
      else router.push(`${BASE_DA_TELA}/${p.id}/instalado`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "modelo_conflitos_sem_resposta") {
        const lista: unknown = e.details;
        if (Array.isArray(lista)) setDoAjuste((lista as ItemDaPrevia[]).filter((c) => c.decisao in ajustes));
        recarregar();
      }
      showApiError(e);
    } finally {
      setInstalando(false);
    }
  }

  const perguntas = [
    ...PERGUNTAS_GERAIS.map((q) => ({ id: q.id, pergunta: q.pergunta, entra: q.entra, opcoes: undefined as readonly string[] | undefined })),
    ...p.perguntasDoVix.map((q) => ({ id: q.id, pergunta: q.pergunta, entra: q.entra, opcoes: q.opcoes })),
  ];
  const podeInstalar = detalhe.pode.instalar && semResposta.length === 0 && !instalando;

  const corpoDoVix =
    modo === "vix_leva" ? (
      <div className="grid gap-3">
        <div className="rounded-lg bg-surface-elevated p-3 text-sm">{t("Você instala por esta tela e eu vou acendendo o próximo botão.")}</div>
        <div className="grid gap-1 rounded-lg border border-border p-3 text-sm">
          {semResposta[0] ? (
            <>
              <b>{t("Escolha o que fazer com o que já existe")}</b>
              <span>{t("Abra \"Resolver\" na linha da parte e escolha uma opção.")}</span>
            </>
          ) : (
            <>
              <b>{t("Tudo pronto para instalar")}</b>
              <span>{t("Clique em Instalar.")}</span>
            </>
          )}
        </div>
      </div>
    ) : (
      <div className="grid gap-3">
        <div className="rounded-lg bg-surface-elevated p-3 text-sm">
          {modo === "vix_pra_mim"
            ? t("Montei tudo num cartão só. Nada é gravado antes do seu clique em Instalar. Nome repetido eu sempre pergunto.")
            : t("Vou montar o modelo com você. O que você não souber agora fica para depois.")}
          <div className="mt-2 text-xs text-text-muted">{t("Eu só configuro dentro do CRM. Não falo com os seus clientes.")}</div>
        </div>
        {semResposta.map((c) => (
          <div key={c.decisao} className="grid gap-2 rounded-lg border border-border p-3 text-sm">
            <b>
              {t(ROTULO_DA_PECA[c.peca])}: {t("1 nome já existe")}
            </b>
            <span>
              {t("Você já tem \"{nome}\". Proponho usar o seu: nada muda no que você já tem.").replace("{nome}", c.conflito?.nome_existente ?? c.nome)}
            </span>
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => abrirConflito(c)}>
                {t("Outras opções")}
              </Button>
              <Button size="sm" onClick={() => setDecisoes((d) => ({ ...d, [c.decisao]: "usar_existente" }))}>
                {t("Usar a minha")}
              </Button>
            </div>
          </div>
        ))}
        {modo === "vix_comigo"
          ? perguntas.map((q) => (
              <label key={q.id} className="grid gap-1.5 text-sm">
                <span className="rounded-lg bg-surface-elevated p-3">{q.pergunta}</span>
                {q.opcoes ? (
                  <select
                    className="h-10 rounded-md border border-border-control bg-surface px-2"
                    value={respostas[q.id] ?? ""}
                    onChange={(e) => setRespostas((r) => ({ ...r, [q.id]: e.target.value }))}
                  >
                    <option value="">{t("Deixar para depois")}</option>
                    {q.opcoes.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    value={respostas[q.id] ?? ""}
                    maxLength={2000}
                    onChange={(e) => setRespostas((r) => ({ ...r, [q.id]: e.target.value }))}
                    placeholder={t("Deixar para depois")}
                  />
                )}
                <span className="text-xs text-text-muted">
                  {t("Entra em:")} {q.entra}
                </span>
              </label>
            ))
          : null}
        {modo === "vix_pra_mim" ? (
          <div className="grid gap-1.5 rounded-lg border border-border p-3 text-sm">
            <b>{t("Instalar {nome} (versão {n})").replace("{nome}", p.nome).replace("{n}", String(p.versao))}</b>
            {pecas.map((x) => (
              <span key={x.k} className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> {x.nome}: {x.qtd}
              </span>
            ))}
            <span className="mt-1.5">
              <b>{t("Não toco em:")}</b> {t("os funis, respostas rápidas e tags que você já tem.")}
            </span>
            <span>
              <b>{t("Fica para você:")}</b>{" "}
              {t("os serviços que vocês oferecem, preços, duração de cada atendimento, os nomes da equipe e ligar o número oficial. O modelo não traz nada disso pronto.")}
            </span>
            {Object.keys(ajustes).length > 0 ? (
              <span className="text-xs text-text-muted">
                {t("{n} resposta(s) ajustada(s) por você antes de instalar.").replace("{n}", String(Object.keys(ajustes).length))}
              </span>
            ) : null}
            {p.respostasRapidas.length > 0 && detalhe.pode.instalar ? (
              <div className="mt-1 flex justify-end">
                <Button size="sm" variant="secondary" onClick={() => setAjustando(true)}>
                  {t("Ajustar antes")}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );

  return (
    <div className={`grid w-full ${depoisDeInstalar ? "" : "lg:grid-cols-[minmax(0,1fr)_380px]"}`}>
      <main className={`mx-auto grid w-full max-w-4xl gap-4 pb-10 pt-2 ${depoisDeInstalar ? "" : "px-4 sm:px-6"}`}>
        {/* Nos Primeiros passos o CRM ainda não abriu: as migalhas levariam para fora do passo. */}
        {depoisDeInstalar ? null : <Migalhas trilha={[{ nome: p.nome, href: `${BASE_DA_TELA}/${p.id}` }, { nome: t("Instalação") }]} />}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("Instalando: {nome}").replace("{nome}", p.nome)}</h1>
          <p className="text-text-muted">{t("Cada parte é instalada sozinha. Se uma parar, as outras continuam, e dá para retomar de onde parou.")}</p>
        </div>
        <section className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface p-5">
          <b className="text-2xl font-semibold tabular-nums">{t("{x} de {y}").replace("{x}", String(feitos)).replace("{y}", String(pecas.length))}</b>
          <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded-full bg-surface-elevated" role="progressbar" aria-valuenow={feitos} aria-valuemin={0} aria-valuemax={pecas.length}>
            <span className="block h-full bg-accent" style={{ width: `${Math.round((feitos / pecas.length) * 100)}%` }} />
          </div>
          <span className="text-sm text-text-muted">{feitos ? t("instalado até aqui") : t("nada foi gravado ainda")}</span>
        </section>
        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
            <h2 className="text-base font-semibold">{t("Partes do modelo")}</h2>
            <span className="text-sm text-text-muted">{t("Ordem da instalação")}</span>
          </div>
          {pecas.map((x) => {
            const st = estadoDaPeca(x.k);
            const conflito = abertos.find((c) => c.peca === x.k && !decisoes[c.decisao]);
            return (
              <div key={x.k} className="flex items-start gap-3 border-b border-border px-5 py-3 last:border-b-0">
                <span
                  className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full ${
                    st === "feito" ? "bg-accent-soft text-accent" : st === "conflito" || st === "falhou" ? "bg-warning-bg text-warning-fg" : "bg-surface-elevated text-text-muted"
                  }`}
                  aria-hidden="true"
                >
                  {st === "feito" ? <Check className="h-3.5 w-3.5" /> : st === "conflito" || st === "falhou" ? <AlertTriangle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{x.nome}</div>
                  <div className="text-sm text-text-muted">
                    {conflito
                      ? t("\"{nome}\" já existe com o mesmo nome. Esperando a sua escolha.").replace("{nome}", conflito.conflito?.nome_existente ?? conflito.nome)
                      : st === "falhou"
                        ? t("Esta parte parou. As outras continuaram; clique em Retomar.")
                        : modo === "vix_pra_mim" && st === "falta"
                          ? `${x.qtd} · ${t("espera o seu clique em Instalar")}`
                          : x.qtd}
                  </div>
                </div>
                <div className="whitespace-nowrap text-sm text-text-muted">
                  {conflito ? (
                    <Button size="sm" variant="secondary" onClick={() => abrirConflito(conflito)}>
                      {t("Resolver")}
                    </Button>
                  ) : st === "feito" ? (
                    t("Pronto")
                  ) : st === "falhou" ? (
                    t("Parou")
                  ) : (
                    t("Na fila")
                  )}
                </div>
              </div>
            );
          })}
        </section>
        <div className="rounded-md border border-border bg-surface-elevated p-3 text-sm">
          <div className="font-semibold">{t("Tudo nasce desligado")}</div>
          {t("Os agentes ficam em ensaio, follow-ups e automações desligados, modelos do WhatsApp como rascunho. Você liga cada coisa quando quiser.")}
        </div>
      </main>

      <aside
        className={`grid content-start gap-3 border-t border-border bg-surface p-4 ${depoisDeInstalar ? "rounded-lg border" : "lg:border-l lg:border-t-0"}`}
        aria-label={t("Vix")}
      >
        <div>
          <b>{t("Vix")}</b>
          <div className="text-xs text-text-muted">{t("Instalando o modelo com você")}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MODOS.map((m, i) => (
            <Button key={m.id} size="sm" variant={modo === m.id ? "primary" : "secondary"} onClick={() => setModo(MODOS[i]!.id)} aria-pressed={modo === m.id}>
              {t(MODOS[i]!.curto)}
            </Button>
          ))}
        </div>
        {corpoDoVix}
        {detalhe.pode.instalar ? (
          <Button size="lg" className="w-full" disabled={!podeInstalar} onClick={instalar}>
            {instalando ? t("Instalando…") : registro.some((r) => r.situacao === "falhou") ? t("Retomar") : t("Instalar")}
          </Button>
        ) : (
          <p className="text-sm text-text-muted">{t("Só quem administra a empresa instala um modelo.")}</p>
        )}
        {detalhe.previa.instalacao && !registro.some((r) => r.situacao === "falhou") && !depoisDeInstalar ? (
          <Button asChild variant="secondary">
            <Link href={`${BASE_DA_TELA}/${p.id}/instalado`}>{t("Ver o que foi instalado")}</Link>
          </Button>
        ) : null}
      </aside>

      {ajustando ? (
        <AjustarAntes
          aberto={ajustando}
          aoFechar={() => setAjustando(false)}
          modelo={p}
          ajustes={ajustes}
          aoSalvar={(k, a) => setAjustes((atual) => ({ ...atual, [`respostas:${k}`]: a }))}
        />
      ) : null}

      <ModalPequeno
        aberto={resolvendo !== null}
        aoFechar={() => setResolvendo(null)}
        titulo={t("\"{nome}\" já existe").replace("{nome}", resolvendo?.conflito?.nome_existente ?? resolvendo?.nome ?? "")}
        descricao={t("O que fazemos com o do modelo?")}
        rodape={
          <>
            <Button variant="secondary" onClick={() => setResolvendo(null)}>
              {t("Cancelar")}
            </Button>
            <Button
              onClick={() => {
                if (resolvendo) setDecisoes((d) => ({ ...d, [resolvendo.decisao]: escolha }));
                setResolvendo(null);
              }}
            >
              {t("Continuar")}
            </Button>
          </>
        }
      >
        {DECISOES.map((d, i) => (
          <Opcao
            key={d}
            nome="decisao"
            marcada={escolha === d}
            aoMarcar={() => setEscolha(DECISOES[i]!)}
            titulo={t(ROTULO_DA_DECISAO[DECISOES[i]!])}
            explica={
              DECISOES[i] === "criar_com_sufixo" && resolvendo?.conflito
                ? t("Cria \"{nome}\". O seu continua igual.").replace("{nome}", resolvendo.conflito.nome_com_sufixo)
                : t(EXPLICACAO_DA_DECISAO[DECISOES[i]!])
            }
          />
        ))}
      </ModalPequeno>
    </div>
  );
}
