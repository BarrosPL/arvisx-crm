"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Aviso } from "@/components/ui/aviso";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useT } from "@/hooks/i18n/useT";
import { AuditoriaDoSite } from "@/components/prospecting/AuditoriaDoSite";
import { descreverProblema, type ClasseDeSite } from "@/lib/prospecting/site-classify";
import { siteEfetivo } from "@/lib/prospecting/site-efetivo";
import {
  pontuarCandidato,
  rotuloDaClasse,
  type EstrategiaDoLead,
  type OfertaDaCampanha,
  type Pontuacao,
} from "@/lib/prospecting/estrategia-site";
import { safePublicLink, type CampaignConfig, type Prospect } from "@/lib/prospecting/schema";
import { previaAprovadaDoAgente, previaValida } from "@/lib/prospecting/previa";

/** Classes que `vereditoPuro` resolve sem rede: não há verificação a datar. */
const SEM_REDE: ReadonlySet<ClasseDeSite> = new Set(["sem-site", "agregador"]);

export interface PreviaDaAbordagem {
  mensagem: string;
  /** `null` quando a campanha usa o prompt do agente e o site ainda não tem veredito. */
  estrategia: EstrategiaDoLead | null;
  score: Pontuacao | null;
}

/**
 * Célula de auditoria da fila de prospecção, como o protótipo (`#/prospeccao`):
 * o botão "Score N" abre a gaveta "Detalhes da empresa" (`prosp-auditoria`).
 * A gaveta junta a ficha da empresa (que antes ocupava as colunas da tabela),
 * a auditoria (`AuditoriaDoSite`, compartilhada com o inbox) e os botões que
 * falam com a rota: Reanalisar site, Prévia da abordagem e Aprovar prévia.
 */
export function AuditoriaDoCandidato({
  candidateId,
  data,
  ofertas,
  nicho,
  status,
  disabled,
  temAgente,
  sobrescritaVocabulario,
  onReanalisar,
  onPrevia,
  onAprovar,
  config,
  podeAprovar,
  fonte = "estrategia",
}: {
  candidateId: string;
  data: Prospect;
  ofertas: OfertaDaCampanha[];
  nicho: string;
  status: string;
  disabled: boolean;
  /** Campanha já tem agente escolhido: sem ele a prévia não tem com que gerar. */
  temAgente: boolean;
  sobrescritaVocabulario?: Record<string, string> | null;
  onReanalisar: (candidateId: string) => Promise<void>;
  onPrevia: (candidateId: string) => Promise<PreviaDaAbordagem | null>;
  onAprovar: (candidateId: string, config: CampaignConfig) => Promise<boolean>;
  config: CampaignConfig;
  podeAprovar: boolean;
  /** A fonte da abordagem da campanha: pelo prompt do agente a auditoria não entra na mensagem. */
  fonte?: "estrategia" | "agente";
}) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const [previa, setPrevia] = useState<PreviaDaAbordagem | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erroDaPrevia, setErroDaPrevia] = useState<string | null>(null);
  const [aprovando, setAprovando] = useState(false);
  const [aprovadaAgora, setAprovadaAgora] = useState(false);
  const previaAtual = previaValida(data, fonte);
  const jaAprovada = !!previaAprovadaDoAgente(data, config.agent_id, config.briefing_editado_em, fonte);
  const previaRef = useRef<HTMLDivElement | null>(null);
  // O veredito da LEITURA (morada única em `site-efetivo.ts`): o gravado ou o
  // `sem-site` derivado do `website` vazio. Só depende de rede quem tem site
  // na web e ainda não foi auditado — por isso a linha sem site nunca fica
  // presa em "A verificar".
  const site = siteEfetivo(data, new Date().toISOString());
  // A1: quando a prévia chega, ela rola para a área visível da janela — o texto
  // caía fora do que o modal mostrava (medido: posição 777 numa janela de 726).
  useEffect(() => {
    if (previa) previaRef.current?.scrollIntoView({ block: "nearest" });
  }, [previa]);
  const peloAgente = fonte === "agente";
  function abrir() {
    // A prévia já gravada abre pronta: é ela que a pessoa aprova.
    setPrevia(previaAtual ? { mensagem: previaAtual.texto, estrategia: null, score: null } : null);
    setErroDaPrevia(null);
    setAprovadaAgora(false);
    setAberto(true);
  }
  const temInstagram = /instagram/i.test((data.socials ?? []).join(","));
  const score = site
    ? pontuarCandidato(data.rating, data.reviews, site.classe, ofertas[0] ?? "site", site.provisorio ?? false, t)
    : null;
  // Veredito de UMA linha: classe + até 2 problemas. O motivo do score acompanha
  // só quando diz algo além do veredito (senão "sem site próprio" repete).
  const rotulo = site ? rotuloDaClasse(site.classe, t) : "";
  const veredito = site
    ? [rotulo, ...site.problemas.slice(0, 2).map((p) => descreverProblema(p, t))].join(" · ")
    : "";
  const mostraMotivo =
    !!score && score.motivo !== rotulo && score.motivo.toLowerCase() !== rotulo.toLowerCase();
  // Sem veredito do site a prévia só sai pelo prompt do agente: pela estratégia
  // do site ela depende da auditoria.
  const temPrevia = !!site || peloAgente;
  const aprovada = jaAprovada || aprovadaAgora;
  const linkDoSite = safePublicLink(data.website);
  const ficha: Array<[string, ReactNode]> = [
    [t("Categoria"), data.category],
    [t("Telefone"), data.phone ?? t("Sem telefone")],
    [
      t("WhatsApp"),
      data.phone && data.whatsapp?.existe === true
        ? t("Tem WhatsApp")
        : data.phone && data.whatsapp?.existe === false
          ? t("Sem WhatsApp")
          : null,
    ],
    [t("Endereço"), data.address],
    [
      t("Site"),
      linkDoSite ? (
        <a className="underline" href={linkDoSite} target="_blank" rel="noreferrer">
          {t("Site da empresa")}
        </a>
      ) : null,
    ],
    [t("Avaliações"), `${data.rating ?? "—"} ★ · ${data.reviews ?? 0} ${t("avaliações")}`],
    [t("E-mails"), data.emails.length ? data.emails.join(", ") : null],
  ];
  const auditoria = site ? (
    <AuditoriaDoSite
      // Só tem data o veredito que veio da REDE. O derivado (sem site) leva o
      // instante da leitura, e o gravado de sem-site/agregador é `vereditoPuro`
      // (site-classify.ts), que nunca abre conexão — "Verificado em <data>"
      // afirmaria uma verificação que não houve.
      site={data.site && !SEM_REDE.has(site.classe) ? site : { ...site, verificado_em: undefined }}
      nota={data.rating}
      numAvaliacoes={data.reviews}
      temInstagram={temInstagram}
      ofertas={ofertas}
      nicho={nicho}
      status={status}
      sobrescritaVocabulario={sobrescritaVocabulario}
      fontes={{ website: data.website, mapsUrl: data.maps_url, finalUrl: site.final_url }}
    />
  ) : null;
  function gerarPrevia() {
    setGerando(true);
    setErroDaPrevia(null);
    void onPrevia(candidateId)
      .then(setPrevia)
      .catch((erro: unknown) =>
        // A2: o erro da prévia mora AQUI, na própria gaveta — subir para o aviso
        // geral da página tirava do operador o contexto (de qual empresa falhou)
        // e deixava o aviso preso ao trocar de campanha.
        setErroDaPrevia(erro instanceof Error ? erro.message : t("Não foi possível gerar a prévia.")),
      )
      .finally(() => setGerando(false));
  }
  function aprovar() {
    setAprovando(true);
    void onAprovar(candidateId, config)
      .then((ok) => setAprovadaAgora(ok))
      .catch((erro: unknown) =>
        setErroDaPrevia(erro instanceof Error ? erro.message : t("Não foi possível aprovar a prévia.")),
      )
      .finally(() => setAprovando(false));
  }
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={abrir} title={veredito || undefined}>
        {score ? `${t("Score")} ${score.valor}` : t("A verificar")}
      </Button>
      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{t("Detalhes da empresa")}</SheetTitle>
            <SheetDescription>{data.name}</SheetDescription>
          </SheetHeader>
          <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-2 text-[13px]">
            {ficha
              .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "")
              .map(([nome, valor]) => (
                <div key={nome} className="contents">
                  <dt className="text-muted-foreground">{nome}</dt>
                  <dd className="break-words">{valor}</dd>
                </div>
              ))}
          </dl>
          {site ? (
            <div data-testid="resumo-da-auditoria" className="space-y-1 text-[13px]">
              {score ? (
                <Badge variant="neutral">
                  {t("Prioridade")} {score.valor}
                </Badge>
              ) : null}
              {mostraMotivo && <p className="text-muted-foreground">{score?.motivo}</p>}
              <p>{veredito}</p>
            </div>
          ) : (
            <Badge variant="neutral">{t("A verificar")}</Badge>
          )}
          {auditoria ? (
            // Aberta pela estratégia do site (é dela que sai o ângulo); recolhida
            // quando a campanha escreve pelo prompt do agente.
            <details open={!peloAgente} className="rounded-md border border-border p-3">
              <summary className="cursor-pointer text-[13px] font-semibold">
                {t("Auditoria do site")}
              </summary>
              <div className="mt-3 space-y-4 text-sm leading-relaxed">{auditoria}</div>
            </details>
          ) : null}
          {temPrevia ? (
            <section aria-label={t("Prévia da abordagem")} className="grid gap-3">
              <Aviso tipo="info">
                {peloAgente
                  ? t("Esta campanha escreve pelo prompt do agente: a auditoria do site não entra na mensagem.")
                  : t("Esta campanha escreve pela estratégia do site: o ângulo vem da auditoria abaixo.")}
              </Aviso>
              <div className="flex flex-wrap gap-2">
                {site ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    onClick={() => void onReanalisar(candidateId)}
                  >
                    {t("Reanalisar site")}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || gerando || !temAgente}
                  onClick={gerarPrevia}
                >
                  {gerando ? t("Gerando prévia…") : t("Prévia da abordagem")}
                </Button>
                {previa && podeAprovar && !aprovada ? (
                  <Button type="button" size="sm" disabled={disabled || aprovando} onClick={aprovar}>
                    {aprovando ? t("Aprovando…") : t("Aprovar prévia")}
                  </Button>
                ) : null}
              </div>
              {!temAgente && (
                <p className="text-[13px] text-muted-foreground">
                  {t("Escolha o agente na etapa 2 para ver a prévia.")}
                </p>
              )}
              {erroDaPrevia && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  {erroDaPrevia}
                </p>
              )}
              {previa && (
                <div ref={previaRef} className="rounded-md border p-3 text-xs leading-relaxed">
                  <p className="whitespace-pre-wrap">{previa.mensagem}</p>
                  {aprovada ? (
                    <Badge variant="success" className="mt-3">
                      {t("Prévia aprovada por uma pessoa")}
                    </Badge>
                  ) : null}
                </div>
              )}
            </section>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
