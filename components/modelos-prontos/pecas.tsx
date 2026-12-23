"use client";
/**
 * As partes de um modelo, na ordem em que o motor instala (protótipo `pecas()`
 * e `corpoDaPeca()`), com a quantidade e o conteúdo de cada uma.
 */
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { ROTULO_DA_PECA } from "@/lib/pacotes-de-ramo/rotulos";
import type { Peca } from "@/lib/pacotes-de-ramo/vocabulario";
import { totalDeEtapas, type PacoteDeRamo } from "./dados";

type T = (texto: string) => string;

export interface PecaDoModelo {
  k: Peca;
  nome: string;
  qtd: string;
}

const n = (traduzido: string, valor: number) => traduzido.replace("{n}", String(valor));

export function pecasDoModelo(p: PacoteDeRamo, t: T): PecaDoModelo[] {
  return [
    { k: "funis", nome: t(ROTULO_DA_PECA.funis), qtd: n(t("{n} funis"), p.funis.length) + " · " + n(t("{n} etapas"), totalDeEtapas(p)) },
    { k: "campos", nome: t(ROTULO_DA_PECA.campos), qtd: n(t("{n} campos"), p.campos.length) },
    { k: "tags", nome: t(ROTULO_DA_PECA.tags), qtd: n(t("{n} tags"), p.tags.length) },
    { k: "respostas", nome: t(ROTULO_DA_PECA.respostas), qtd: n(t("{n} respostas"), p.respostasRapidas.length) },
    { k: "agendamentos", nome: t(ROTULO_DA_PECA.agendamentos), qtd: n(t("{n} tipos"), p.tiposDeAgendamento.length) },
    { k: "produtos", nome: t(ROTULO_DA_PECA.produtos), qtd: t("vazio · o Vix pergunta") },
    { k: "proposta", nome: t(ROTULO_DA_PECA.proposta), qtd: t("1 modelo") },
    { k: "metas", nome: t(ROTULO_DA_PECA.metas), qtd: n(t("{n} indicadores"), p.metas.length) },
    { k: "followups", nome: t(ROTULO_DA_PECA.followups), qtd: n(t("{n} réguas · desligadas"), p.followups.length) },
    { k: "automacoes", nome: t(ROTULO_DA_PECA.automacoes), qtd: n(t("{n} regras · desligadas"), p.automacoes.length) },
    { k: "modelosWhatsapp", nome: t(ROTULO_DA_PECA.modelosWhatsapp), qtd: n(t("{n} rascunhos"), p.modelosWhatsapp.length) },
    { k: "equipe", nome: t(ROTULO_DA_PECA.equipe), qtd: t("4 agentes · em ensaio") },
  ];
}

/** Destaca `[PREENCHER: …]`: é o que a empresa completa. */
export function ComPreencher({ texto }: { texto: string }) {
  const partes = texto.split(/(\[PREENCHER[^\]]*\])/g);
  return (
    <>
      {partes.map((parte, i) =>
        parte.startsWith("[PREENCHER") ? (
          <span key={i} className="rounded-sm bg-warning-bg px-1 text-warning-fg">
            {parte}
          </span>
        ) : (
          <span key={i}>{parte}</span>
        ),
      )}
    </>
  );
}

function Linha({ chave, children }: { chave: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-3">
      <div className="font-medium text-text">{chave}</div>
      <div className="text-text-muted">{children}</div>
    </div>
  );
}

const TIPO_DO_CAMPO: Record<string, string> = {
  texto: "texto",
  numero: "número",
  data: "data",
  escolha: "escolha",
  varias: "várias escolhas",
};

export function CorpoDaPeca({ p, k, t }: { p: PacoteDeRamo; k: Peca; t: T }) {
  const vazio = (texto: string) => <span className="rounded-sm bg-warning-bg px-1 text-warning-fg">{texto}</span>;
  switch (k) {
    case "funis":
      return (
        <div className="grid gap-3">
          {p.funis.map((f) => (
            <div key={f.chave}>
              <b className="text-text">{f.nome}</b>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {f.etapas.map((e, i) => (
                  <span key={e.chave} className="flex items-center gap-1.5">
                    {i > 0 ? <span aria-hidden="true">›</span> : null}
                    <Badge variant="neutral">{e.nome}</Badge>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    case "campos":
      return (
        <div className="grid gap-2">
          {p.campos.map((c) => (
            <Linha key={c.chave} chave={c.rotulo}>
              {t(TIPO_DO_CAMPO[c.tipo]!)}
              {c.opcoes ? `: ${c.opcoes.join(", ")}` : null}
              {c.pede ? <> · {vazio(t("vazio: o Vix pergunta {o que}").replace("{o que}", c.pede))}</> : null}
              {c.alerta ? (
                <>
                  {" "}
                  · <Badge variant="warning">{t("gera alerta")}</Badge>
                </>
              ) : null}
              {c.obs ? ` · ${c.obs}` : null}
            </Linha>
          ))}
        </div>
      );
    case "tags":
      return (
        <div className="flex flex-wrap gap-1.5">
          {p.tags.map((tag) => (
            <Badge key={tag.chave} variant="default">
              {tag.nome}
            </Badge>
          ))}
        </div>
      );
    case "respostas":
      return (
        <div className="grid gap-2">
          {p.respostasRapidas.map((r) => (
            <Linha key={r.chave} chave={<span className="font-mono text-xs">{r.atalho}</span>}>
              <ComPreencher texto={r.texto} />
            </Linha>
          ))}
        </div>
      );
    case "agendamentos":
      return (
        <div className="grid gap-2">
          {p.tiposDeAgendamento.map((a) => (
            <Linha key={a.chave} chave={a.nome}>
              {vazio(t("duração e horário: você define"))}
              {a.obs ? ` · ${a.obs}` : null}
            </Linha>
          ))}
        </div>
      );
    case "produtos":
      return (
        <p className="m-0">
          {vazio(t("Vem vazio."))}{" "}
          {t(
            "O Vix pergunta quais serviços vocês oferecem e cria cada um sem preço. O preço você completa quando quiser; sem preço, a IA diz que a equipe confirma o valor.",
          )}
        </p>
      );
    case "proposta":
      return (
        <div>
          <b className="text-text">{p.modeloDeProposta.nome}</b>
          <ol className="m-0 list-decimal pl-5">
            {p.modeloDeProposta.secoes.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      );
    case "metas":
      return (
        <ul className="m-0 list-disc pl-5">
          {p.metas.map((m) => (
            <li key={m.chave}>{m.nome}</li>
          ))}
        </ul>
      );
    case "followups":
      return (
        <div className="grid gap-2">
          {p.followups.map((f) => (
            <Linha key={f.chave} chave={f.nome}>
              {f.passos}
            </Linha>
          ))}
          <p className="text-sm text-text-muted">{t("Chegam desligados. Você liga cada régua quando a Equipe sair do ensaio.")}</p>
        </div>
      );
    case "automacoes":
      return (
        <div className="grid gap-2">
          {p.automacoes.map((a) => (
            <Linha key={a.chave} chave={a.quando}>
              {a.faz}
            </Linha>
          ))}
          <p className="text-sm text-text-muted">{t("Chegam desligadas. Nenhuma dispara antes de você ligar.")}</p>
        </div>
      );
    case "modelosWhatsapp":
      return (
        <div className="grid gap-2">
          {p.modelosWhatsapp.map((m) => (
            <Linha
              key={m.chave}
              chave={
                <span className="font-mono text-xs">
                  {m.nome}
                  <br />
                  <Badge variant="neutral" className="mt-1">
                    {m.categoria}
                  </Badge>
                </span>
              }
            >
              {m.corpo}
            </Linha>
          ))}
          <p className="text-sm text-text-muted">
            {t("Ficam como rascunho. Só vão para aprovação da Meta quando você conectar o número oficial e clicar em Enviar para aprovação.")}
          </p>
        </div>
      );
    case "equipe":
      return (
        <div className="grid gap-2">
          <Linha chave={t("Perguntas de qualificação")}>
            {p.equipe.perguntasDeQualificacao.map((q) => (
              <div key={q}>{q}</div>
            ))}
          </Linha>
          <Linha chave={t("Quando chamar uma pessoa")}>
            {p.equipe.situacoesDeHumano.map((q) => (
              <div key={q}>{q}</div>
            ))}
          </Linha>
          <Linha chave={t("Regras do segmento")}>
            {p.equipe.regrasDuras.map((q) => (
              <div key={q}>{q}</div>
            ))}
          </Linha>
          <p className="text-sm text-text-muted">
            {t("Os 4 agentes (Atendimento, Agendamento, Propostas, Recuperação) nascem em ensaio: só os telefones de teste falam com eles.")}
          </p>
        </div>
      );
  }
}
