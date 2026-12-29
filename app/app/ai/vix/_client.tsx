"use client";

/**
 * As abas da página Vix (protótipo `#/ia/vix`): Conversas anteriores,
 * Implantação e Resumo do dia. Os dados vêm das rotas que o próprio painel do
 * Vix já usa (`/api/v1/assistente/conversas`, `/estado`, `/resumo`); cada
 * ação abre o Vix com o pedido certo (`abrirOVix`). Nada aqui grava.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { TrilhaDaImplantacao } from "@/components/assistente/MissaoDoVix";
import { chaveDoResumoDesligado, gruposDoHistorico, type ConversaDaLista } from "@/components/assistente/PainelDoVix";
import { escreverFoco, escreverNumero, saudacaoDaHora } from "@/components/assistente/ResumoDoDia";
import { abrirOVix } from "@/components/assistente/presenca";
import type { ImplantacaoDoPainel } from "@/components/assistente/contexto";
import { useT } from "@/hooks/i18n/useT";
import {
  CAMPOS_DA_FICHA,
  ROTULO_DO_CAMPO_DA_FICHA,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type FichaGravada,
  type MudancaNoHistorico,
  type OrigemDaFicha,
} from "@/lib/assistente/ficha-campos";
import type { ResumoDoDia } from "@/lib/assistente/resumo-do-dia";
import { HEADER_ORG_DA_ABA, orgDaAba } from "@/lib/auth/org-da-aba";
import { CaretRight, ChatCircleText, CircleNotch, ClockCounterClockwise, Plus, Sparkle } from "@/lib/ui/icons";
import { RodapeDoCelular } from "@/components/area/RodapeDoCelular";
import { cn } from "@/lib/utils";

export type Aba = "conversas" | "missao" | "resumo" | "ficha";

function cabecalhos(): Record<string, string> {
  const aba = orgDaAba();
  return aba?.orgId ? { [HEADER_ORG_DA_ABA]: aba.orgId } : {};
}

async function lerDados<T>(rota: string): Promise<T | null> {
  const r = await fetch(rota, { headers: cabecalhos() }).catch(() => null);
  if (!r?.ok) return null;
  return ((await r.json().catch(() => null)) as { data?: T } | null)?.data ?? null;
}

export function AbrirOVix() {
  const t = useT();
  return (
    // No celular (protótipo mobile-novo `#/vix`) é só o ícone no topo, com o nome no
    // rótulo acessível; no desktop, o botão com o texto de sempre.
    <Button
      type="button"
      onClick={() => abrirOVix()}
      data-testid="vix-pagina-abrir"
      aria-label={t("Abrir o Vix")}
      className="max-lg:size-11 max-lg:border-transparent max-lg:bg-transparent max-lg:p-0 max-lg:text-text max-lg:shadow-none"
    >
      <Sparkle size={16} aria-hidden /> <span className="max-lg:sr-only">{t("Abrir o Vix")}</span>
    </Button>
  );
}

const ABAS: ReadonlyArray<{ aba: Aba; rotulo: string; href: string }> = [
  { aba: "conversas", rotulo: "Conversas anteriores", href: "/app/ai/vix" },
  { aba: "missao", rotulo: "Implantação", href: "/app/ai/vix?aba=missao" },
  { aba: "resumo", rotulo: "Resumo do dia", href: "/app/ai/vix?aba=resumo" },
  { aba: "ficha", rotulo: "Ficha do negócio", href: "/app/ai/vix?aba=ficha" },
];

export function VixClient({ aba, nome }: { aba: Aba; nome: string | null }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-6 max-lg:flex-1 max-lg:gap-3">
      {/* Celular: as abas viram pílulas em grade de 2 colunas (`.fchips--grid.fchips--g2`). */}
      <nav aria-label={t("Vix")} className="flex max-w-full gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] max-lg:grid max-lg:grid-cols-2 max-lg:gap-2 max-lg:overflow-visible max-lg:border-b-0">
        {ABAS.map((a) => (
          <Link
            key={a.aba}
            href={a.href}
            prefetch={false}
            aria-current={a.aba === aba ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-11 items-center px-3 text-sm font-semibold whitespace-nowrap no-underline transition-colors",
              "max-lg:min-h-11 max-lg:justify-center max-lg:rounded-full max-lg:border max-lg:border-border-control max-lg:bg-surface max-lg:text-text max-lg:after:hidden",
              a.aba === aba
                ? "text-text after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-[2px] after:bg-ouro max-lg:border-cta max-lg:bg-cta max-lg:text-cta-foreground"
                : "text-text-subtle hover:text-text",
            )}
          >
            {t(a.rotulo)}
          </Link>
        ))}
      </nav>
      {aba === "conversas" ? (
        <ConversasAnteriores />
      ) : aba === "missao" ? (
        <Implantacao />
      ) : aba === "ficha" ? (
        <FichaDoNegocio />
      ) : (
        <Resumo nome={nome} />
      )}
    </div>
  );
}

function Carregando() {
  const t = useT();
  return <p className="text-sm text-text-subtle">{t("Carregando...")}</p>;
}

function ConversasAnteriores() {
  const t = useT();
  const [conversas, setConversas] = useState<ConversaDaLista[] | null | "erro">(null);
  useEffect(() => {
    let vivo = true;
    void lerDados<{ conversas?: ConversaDaLista[] }>("/api/v1/assistente/conversas").then((d) => {
      if (vivo) setConversas(d ? (d.conversas ?? []) : "erro");
    });
    return () => {
      vivo = false;
    };
  }, []);
  const quando = (iso: string) => {
    const d = new Date(iso);
    const hoje = new Date();
    return d.toDateString() === hoje.toDateString()
      ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString(undefined, { day: "2-digit", month: "2-digit" });
  };
  return (
    // Celular: o título repetiria a aba (regra 638), então some; cada grupo vira um
    // cartão de linhas e os dois botões vão para o rodapé fixo.
    <CartaoDoKit
      titulo={t("Conversas anteriores")}
      data-testid="vix-pagina-conversas"
      className="max-lg:flex max-lg:flex-1 max-lg:flex-col max-lg:gap-3 max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:[&>div:first-child]:hidden"
    >
      {conversas === null ? (
        <Carregando />
      ) : conversas === "erro" ? (
        <p role="alert" className="text-sm text-error-fg">
          {t("Não consegui carregar as conversas. Tente de novo em instantes.")}
        </p>
      ) : conversas.length === 0 ? (
        <p className="text-sm text-text-subtle">{t("Nenhuma conversa com o Vix ainda.")}</p>
      ) : (
        <div className="grid gap-1 max-lg:gap-3">
          {gruposDoHistorico(conversas, t).map((g) => (
            <div key={g.rotulo}>
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-text-subtle max-lg:pb-1.5 max-lg:text-xs max-lg:font-semibold max-lg:tracking-[0.04em]">{g.rotulo}</p>
              <ul className="divide-y divide-border max-lg:overflow-hidden max-lg:rounded-2xl max-lg:border max-lg:border-border max-lg:bg-surface max-lg:py-1">
                {g.conversas.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => abrirOVix({ tipo: "conversa", id: c.id })}
                      className="flex w-full items-center gap-3 py-3 text-left hover:text-accent max-lg:min-h-14 max-lg:px-3 max-lg:py-2 max-lg:hover:text-text max-lg:active:bg-surface-elevated"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-subtle max-lg:hidden" aria-hidden>
                        <Sparkle size={16} />
                      </span>
                      <ClockCounterClockwise size={20} aria-hidden className="shrink-0 text-text-muted lg:hidden" />
                      <span className="min-w-0 max-lg:flex-1">
                        <b className="block truncate text-sm font-semibold max-lg:text-base max-lg:font-normal">{c.titulo?.trim() || t("Conversa sem título")}</b>
                        <span className="block text-[13px] text-text-subtle">{quando(c.updated_at)}</span>
                      </span>
                      <CaretRight size={16} aria-hidden className="shrink-0 text-text-subtle lg:hidden" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2 max-lg:contents">
        {/* Celular: rodapé fixo com "Voltar para a conversa" e, à direita, "Nova conversa" como principal. */}
        <RodapeDoCelular testId="vix-pagina-rodape">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => abrirOVix({ tipo: "nova" })}
            className="max-lg:order-2 max-lg:border-cta max-lg:bg-cta max-lg:text-cta-foreground max-lg:hover:bg-cta-hover"
          >
            <Plus size={14} aria-hidden className="max-lg:hidden" /> {t("Nova conversa")}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => abrirOVix()} className="max-lg:order-1">
            {t("Voltar para a conversa")}
          </Button>
        </RodapeDoCelular>
      </div>
    </CartaoDoKit>
  );
}

function Implantacao() {
  const t = useT();
  const [implantacao, setImplantacao] = useState<ImplantacaoDoPainel | null | "sem">(null);
  useEffect(() => {
    let vivo = true;
    void lerDados<{ ligado?: boolean; implantacao?: ImplantacaoDoPainel | null }>("/api/v1/assistente/estado").then((d) => {
      if (vivo) setImplantacao(d?.implantacao ?? "sem");
    });
    return () => {
      vivo = false;
    };
  }, []);
  return (
    <CartaoDoKit
      titulo={
        <span className="flex items-center gap-3">
          <span aria-hidden className="size-5 rounded-full bg-[radial-gradient(circle_at_35%_30%,var(--color-success),var(--color-cta))]" />
          {t("Andamento da implantação")}
        </span>
      }
      data-testid="vix-pagina-implantacao"
    >
      {implantacao === null ? (
        <Carregando />
      ) : implantacao === "sem" ? (
        <p className="text-sm text-text-subtle">{t("A implantação é conduzida por quem administra a empresa.")}</p>
      ) : implantacao.completa ? (
        <p className="text-sm">{t("Implantação concluída. O seu CRM está pronto.")}</p>
      ) : (
        // No protótipo a trilha fica numa caixa branca com borda, não no vidro do HUD.
        <div className="vix-hud -mx-3 [--vix-vidro:var(--color-surface)]">
          <TrilhaDaImplantacao
            implantacao={implantacao}
            aoIr={(passo) => abrirOVix({ tipo: "passo", passo, modo: "ir" })}
            aoFazerComigo={(passo) => abrirOVix({ tipo: "passo", passo, modo: "comigo" })}
            aoFazerPraMim={(passo, pedido) => abrirOVix({ tipo: "passo", passo, modo: "pra-mim", pedido })}
          />
        </div>
      )}
    </CartaoDoKit>
  );
}

function Resumo({ nome }: { nome: string | null }) {
  const t = useT();
  const router = useRouter();
  const [resumo, setResumo] = useState<ResumoDoDia | null | "sem">(null);
  const [mostrarDeManha, setMostrarDeManha] = useState(true);
  useEffect(() => {
    let vivo = true;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência guardada no navegador, lida uma vez
      setMostrarDeManha(window.localStorage.getItem(chaveDoResumoDesligado(orgDaAba()?.orgId)) !== "1");
    } catch {
      /* sem armazenamento: fica ligado */
    }
    void lerDados<(ResumoDoDia & { ligado: boolean }) | { ligado: false }>("/api/v1/assistente/resumo").then((d) => {
      if (vivo) setResumo(d && d.ligado && "numeros" in d ? d : "sem");
    });
    return () => {
      vivo = false;
    };
  }, []);
  const alternar = (ligar: boolean) => {
    setMostrarDeManha(ligar);
    try {
      const chave = chaveDoResumoDesligado(orgDaAba()?.orgId);
      if (ligar) window.localStorage.removeItem(chave);
      else window.localStorage.setItem(chave, "1");
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
  };
  if (resumo === null) return <CartaoDoKit><Carregando /></CartaoDoKit>;
  if (resumo === "sem") {
    return (
      <CartaoDoKit>
        <p className="text-sm text-text-subtle">{t("Não consegui carregar o resumo agora. Tente de novo em instantes.")}</p>
      </CartaoDoKit>
    );
  }
  const foco = resumo.foco ? escreverFoco(resumo.foco, t) : null;
  const perguntas =
    resumo.papel === "atendente"
      ? [t("O que preciso responder primeiro?"), t("Quais retornos eu marquei para hoje?")]
      : [t("O que aconteceu desde ontem?"), t("Como foi a semana comparada à passada?")];
  const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return (
    <CartaoDoKit titulo={nome ? `${saudacaoDaHora(new Date(), t)}, ${nome}` : saudacaoDaHora(new Date(), t)} data-testid="vix-pagina-resumo">
      <div className="flex flex-wrap gap-4">
        {resumo.numeros.map((n) => {
          const e = escreverNumero(n, t);
          return (
            <Link
              key={n.chave}
              href={n.href}
              className="grid min-w-[167px] gap-1 rounded-md border border-border bg-surface px-4 py-3.5 no-underline hover:border-border-strong"
            >
              <span className="text-xs font-medium text-text-subtle">{maiuscula(e.rotulo)}</span>
              <b className="font-display text-[28px] font-semibold leading-[1.05] tracking-tight tabular-nums">{e.valor}</b>
            </Link>
          );
        })}
      </div>
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-text-subtle">{t("Por onde começar")}</p>
      {foco && resumo.foco ? (
        <ul className="divide-y divide-border border-b border-border">
          <li>
            <button
              type="button"
              onClick={() => resumo.foco && router.push(resumo.foco.href)}
              className="flex w-full items-center gap-3 py-3 text-left hover:text-accent"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-subtle" aria-hidden>
                <ChatCircleText size={16} />
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold">{foco.texto}</span>
              <CaretRight size={16} aria-hidden className="shrink-0 text-text-subtle" />
            </button>
          </li>
        </ul>
      ) : (
        <p className="text-sm text-text-subtle">{t("Nada urgente agora. Bom trabalho!")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {perguntas.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => abrirOVix({ tipo: "pergunta", texto: p })}
            className="inline-flex min-h-8 items-center rounded-full border border-border-control px-3 text-[13px] hover:bg-surface-elevated"
          >
            {p}
          </button>
        ))}
      </div>
      <label className="flex items-center justify-between gap-4 text-sm font-semibold">
        {t("Mostrar o resumo de manhã")}
        <Switch checked={mostrarDeManha} onCheckedChange={alternar} data-testid="vix-pagina-resumo-manha" />
      </label>
    </CartaoDoKit>
  );
}

/**
 * A FICHA DO NEGÓCIO (decisão do dono de 25/12/2026): o que o Vix lê em toda
 * conversa. Qualquer membro vê; só o administrador edita. O Vix também propõe
 * mudanças por cartão (`ficha_atualizar`). Desde o PR-B do "Vix implantador",
 * a ficha também entra no texto dos agentes da Equipe pronta (por versão nova:
 * a equipe fica "desatualizada" até ser atualizada), e o HISTÓRICO mostra cada
 * mudança com o texto de antes, que o administrador pode trazer de volta.
 */
interface DadosDaFicha {
  ficha: FichaGravada;
  historico?: MudancaNoHistorico[];
  pode_editar: boolean;
}

const ORIGEM_DA_MUDANCA: Record<OrigemDaFicha, string> = { tela: "pela tela", vix: "pelo Vix", modelo: "por um modelo pronto" };

function FichaDoNegocio() {
  const t = useT();
  const [dados, setDados] = useState<DadosDaFicha | null | "erro">(null);
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [voltando, setVoltando] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let vivo = true;
    void lerDados<DadosDaFicha>("/api/v1/assistente/ficha").then((d) => {
      if (!vivo) return;
      setDados(d ?? "erro");
      if (d) setRascunho(Object.fromEntries(CAMPOS_DA_FICHA.map(({ campo }) => [campo, d.ficha[campo]])));
    });
    return () => {
      vivo = false;
    };
  }, [versao]);
  if (dados === null) {
    return (
      <CartaoDoKit titulo={t("Ficha do negócio")} data-testid="vix-ficha-carregando">
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </CartaoDoKit>
    );
  }
  if (dados === "erro") {
    return (
      <CartaoDoKit>
        <p className="text-sm text-text-subtle">{t("Não consegui carregar a ficha agora. Tente de novo em instantes.")}</p>
      </CartaoDoKit>
    );
  }
  const mudou = CAMPOS_DA_FICHA.filter(({ campo }) => (rascunho[campo] ?? "").trim() !== dados.ficha[campo].trim());
  const gravar = async (corpo: Record<string, string>): Promise<boolean> => {
    const r = await fetch("/api/v1/assistente/ficha", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...cabecalhos() },
      body: JSON.stringify(corpo),
    }).catch(() => null);
    const lido = r?.ok
      ? (((await r.json().catch(() => null)) as { data?: { ficha: FichaGravada; equipe_desatualizada?: boolean } } | null)?.data ?? null)
      : null;
    if (!lido) {
      toast.error(t("Não foi possível salvar."));
      return false;
    }
    toast.success(
      lido.equipe_desatualizada
        ? t("Ficha salva. A Equipe pronta só usa a ficha nova depois de atualizada: peça ao Vix ou use a tela Equipe pronta.")
        : t("Ficha salva. O Vix usa a ficha nas próximas conversas."),
    );
    setVersao((v) => v + 1);
    return true;
  };
  const salvar = async () => {
    setSalvando(true);
    await gravar(Object.fromEntries(mudou.map(({ campo }) => [campo, rascunho[campo] ?? ""])));
    setSalvando(false);
  };
  const voltar = async (m: MudancaNoHistorico) => {
    setVoltando(m.id);
    await gravar({ [m.campo]: m.antes } as Partial<Record<CampoDaFicha, string>> as Record<string, string>);
    setVoltando(null);
  };
  const historico = dados.historico ?? [];
  return (
    <CartaoDoKit titulo={t("Ficha do negócio")} data-testid="vix-ficha">
      <p className="mb-4 text-sm text-text-subtle">
        {t("O Vix lê esta ficha em toda conversa, para não perguntar de novo o que você já contou. Ele também pode propor mudanças, que só valem quando um administrador confirma.")}{" "}
        {t("Os agentes da Equipe pronta também seguem a ficha, a partir da próxima atualização da equipe.")}
      </p>
      <div className="flex flex-col gap-4">
        {CAMPOS_DA_FICHA.map(({ campo }) => (
          <label key={campo} className="flex flex-col gap-1.5 text-sm font-semibold text-text">
            {t(ROTULO_DO_CAMPO_DA_FICHA[campo])}
            {dados.pode_editar ? (
              <Textarea
                value={rascunho[campo] ?? ""}
                maxLength={TAMANHO_MAXIMO_DO_CAMPO}
                rows={2}
                onChange={(e) => setRascunho((r) => ({ ...r, [campo]: e.target.value }))}
                data-testid={`vix-ficha-${campo}`}
                className="font-normal"
              />
            ) : (
              <span className="font-normal text-text-subtle">{dados.ficha[campo] || "—"}</span>
            )}
          </label>
        ))}
      </div>
      {dados.pode_editar ? (
        <div className="mt-4 flex justify-end">
          <Button type="button" onClick={() => void salvar()} disabled={salvando || mudou.length === 0} data-testid="vix-ficha-salvar">
            {salvando ? <CircleNotch size={16} className="animate-spin" aria-hidden /> : null}
            {t("Salvar ficha")}
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-xs text-text-subtle">{t("Só um administrador edita a ficha.")}</p>
      )}
      {historico.length > 0 ? (
        <section className="mt-6 border-t border-border pt-4" data-testid="vix-ficha-historico">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text">
            <ClockCounterClockwise size={16} aria-hidden />
            {t("O que mudou")}
          </h3>
          <ul className="flex flex-col gap-3">
            {historico.map((m) => (
              <li key={m.id} className="flex flex-col gap-1 text-sm" data-testid="vix-ficha-historico-item">
                <span className="font-semibold text-text">
                  {t(ROTULO_DO_CAMPO_DA_FICHA[m.campo])}
                  <span className="font-normal text-text-subtle">
                    {" · "}
                    {new Date(m.quando).toLocaleString()} {t(ORIGEM_DA_MUDANCA[m.origem])}
                  </span>
                </span>
                <span className="line-clamp-2 break-words text-text-subtle">
                  {t("Antes")}: {m.antes || "—"}
                </span>
                <span className="line-clamp-2 break-words text-text-subtle">
                  {t("Depois")}: {m.depois || "—"}
                </span>
                {dados.pode_editar && dados.ficha[m.campo] !== m.antes ? (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void voltar(m)}
                      disabled={voltando !== null}
                      data-testid="vix-ficha-voltar"
                    >
                      {voltando === m.id ? <CircleNotch size={14} className="animate-spin" aria-hidden /> : null}
                      {t("Voltar ao texto de antes")}
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </CartaoDoKit>
  );
}
