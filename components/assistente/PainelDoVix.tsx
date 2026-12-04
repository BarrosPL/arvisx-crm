"use client";

/**
 * O PAINEL DO VIX — o assistente em todas as telas do CRM.
 *
 * Um botão fixo (e o atalho ⌘J / Ctrl+J; o ⌘K é da paleta de navegação, que
 * também tem uma entrada para abrir o assistente) abre um painel lateral com a
 * conversa. A resposta chega em stream.
 *
 * O painel não decide nada de segurança: quem decide é o servidor. Aqui só se
 * desenha o que a rota devolve — texto, cartões de ação e botões de abrir tela.
 *
 *  - CARTÃO: o assistente propõe; a ação só acontece quando a pessoa clica em
 *    Confirmar. No cartão reforçado, o botão só libera depois de digitar a
 *    palavra. O clique chama `acoes/:id/confirmar`, que confere tudo de novo.
 *  - ABRIR TELA: o endereço vem do servidor (catálogo de navegação), nunca do
 *    texto da resposta. O texto do assistente é desenhado como TEXTO, sem
 *    transformar endereço em link.
 *  - Nenhuma mensagem técnica: erro vira frase simples.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHotkeys } from "react-hotkeys-hook";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import { HEADER_ORG_DA_ABA, orgDaAba } from "@/lib/auth/org-da-aba";
import { ROTULO_CURTO_DO_PASSO } from "@/lib/assistente/passos";
import { FRASES_DE_ANDAMENTO, temFrase, type FerramentaComFrase } from "@/lib/assistente/andamento";
import { DestaqueNaTela, type FimDoDestaque } from "./DestaqueNaTela";
import { estaNaTela, type AlvoDoDestaque } from "./destaque";
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  CaretLeft,
  CheckCircle,
  ClockCounterClockwise,
  Microphone,
  PaperPlaneTilt,
  Plus,
  Brain,
  SpeakerHigh,
  SpeakerSlash,
  Stop,
  ThumbsDown,
  ThumbsUp,
  X,
} from "@/lib/ui/icons";
import { randomId } from "@/lib/random-id";
import { cn } from "@/lib/utils";

import {
  atalhosDoPainel,
  deveAbrirSozinho,
  diaDeHoje,
  lerAberturas,
  modoDaAbertura,
  passoParaRetomar,
  proximoPasso,
  destinoDaTela,
  type Atalho,
  type AvisosDoPainel,
  type ImplantacaoDoPainel,
} from "./contexto";
import { EVENTO_ABRIR_O_VIX, definirVixPresente } from "./presenca";
import { OrbeDoVix } from "./OrbeDoVix";
import { falar, falarComVozNatural, idiomaDaFala, ouvir, pararDeFalar, podeFalar, podeOuvir, type Escuta } from "./voz";

const CHAVE_RESPOSTA_EM_VOZ = "vix:resposta-em-voz";
const CHAVE_PAINEL_LARGO = "vix:painel-largo";
/** Conversa mais nova que isto volta sozinha ao abrir o painel; a mais velha começa do zero. */
const JANELA_PARA_RETOMAR_MS = 12 * 60 * 60 * 1000;
const chaveDasBoasVindas = (orgId: string | undefined) => `vix:boas-vindas:${orgId ?? "-"}`;

/** O que o painel precisa saber da conta para receber quem acabou de chegar. */
interface EstadoDoPainel {
  implantacaoPendente: boolean;
  primeiraVez: boolean;
  implantacao: ImplantacaoDoPainel | null;
  avisos: AvisosDoPainel | null;
  /** O que o administrador contou no cadastro; o Vix não pergunta de novo. */
  oQueFaz: string | null;
}

interface ConversaDaLista {
  id: string;
  titulo: string | null;
  updated_at: string;
}

/** A tecla do atalho: ⌘ no Mac, Ctrl no resto. */
function teclaDoAtalho(): string {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
}

const semAssinatura = () => () => undefined;
const chaveDosAvisos = (orgId: string | undefined) => `vix:avisos-dispensados:${orgId ?? "-"}`;

/**
 * Uma linha discreta quando algo da conta quebrou (canal fora do ar, regra que falhou).
 * Não abre o painel nem interrompe a conversa: fica no alto, a pessoa pergunta ao Vix ou dispensa.
 * Dispensar vale para esta aba; se o problema continuar, volta na próxima visita.
 */
function AvisosDaConta({
  avisos,
  aoPerguntar,
}: {
  avisos: AvisosDoPainel;
  aoPerguntar: (pergunta: string) => void;
}) {
  const t = useT();
  const assinatura = `${avisos.canais_fora}:${avisos.regras_com_falha}`;
  // O armazenamento da aba entra por `useSyncExternalStore`: no servidor (e na hidratação) vale `null`,
  // então o primeiro render do cliente é igual ao HTML; depois o valor real aparece.
  const guardado = useSyncExternalStore(
    semAssinatura,
    () => {
      try {
        return window.sessionStorage.getItem(chaveDosAvisos(orgDaAba()?.orgId));
      } catch {
        return null;
      }
    },
    () => null,
  );
  const [dispensouAgora, setDispensouAgora] = useState(false);
  const dispensado = dispensouAgora || guardado === assinatura;
  if (dispensado || (avisos.canais_fora === 0 && avisos.regras_com_falha === 0)) return null;
  const frases: string[] = [];
  if (avisos.canais_fora === 1) frases.push(t("Um canal de atendimento está desconectado."));
  else if (avisos.canais_fora > 1) frases.push(t("{n} canais de atendimento estão desconectados.").replace("{n}", String(avisos.canais_fora)));
  if (avisos.regras_com_falha === 1) frases.push(t("Uma regra de automação falhou nas últimas 24 horas."));
  else if (avisos.regras_com_falha > 1) {
    frases.push(t("{n} regras de automação falharam nas últimas 24 horas.").replace("{n}", String(avisos.regras_com_falha)));
  }
  const pergunta =
    avisos.canais_fora > 0
      ? t("Meu canal de atendimento está desconectado. Me ajuda a resolver?")
      : t("Uma regra de automação falhou. O que aconteceu e como resolvo?");
  return (
    <div className="flex items-start gap-2 border-b border-border bg-surface-elevated px-4 py-2 text-[12px]" data-testid="vix-avisos">
      <p className="flex-1 text-text">
        {frases.join(" ")}{" "}
        <button type="button" onClick={() => aoPerguntar(pergunta)} className="font-medium underline underline-offset-2">
          {t("Ver com o Vix")}
        </button>
      </p>
      <button
        type="button"
        aria-label={t("Dispensar o aviso")}
        onClick={() => {
          try {
            window.sessionStorage.setItem(chaveDosAvisos(orgDaAba()?.orgId), assinatura);
          } catch {
            /* sem armazenamento: some só até a próxima tela */
          }
          setDispensouAgora(true);
        }}
        className="flex min-h-11 min-w-11 items-center justify-center text-muted-foreground hover:text-text md:min-h-0 md:min-w-0"
      >
        <X size={12} aria-hidden />
      </button>
    </div>
  );
}

/** Barra fina e lista de passos da implantação: some quando a conta está pronta. */
function ProgressoDaImplantacao({ implantacao }: { implantacao: ImplantacaoDoPainel }) {
  const t = useT();
  const [aberta, setAberta] = useState(false);
  const percentual = implantacao.total > 0 ? Math.round((implantacao.feitos / implantacao.total) * 100) : 0;
  const proximo = proximoPasso(implantacao);
  return (
    <div className="border-b border-border px-4 py-2" data-testid="vix-progresso">
      <button
        type="button"
        aria-expanded={aberta}
        onClick={() => setAberta((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-[12px] md:min-h-0"
      >
        <span className="font-medium text-text">
          {t("Implantação {feitos} de {total}")
            .replace("{feitos}", String(implantacao.feitos))
            .replace("{total}", String(implantacao.total))}
        </span>
        <span className="text-muted-foreground">{aberta ? t("Ocultar") : t("Ver passos")}</span>
      </button>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentual}
        aria-label={t("Andamento da implantação")}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-elevated"
      >
        <div className="h-full rounded-full bg-cta transition-all" style={{ width: `${percentual}%` }} />
      </div>
      {aberta && implantacao.passos && (
        <ul className="mt-2 space-y-1.5 text-[12px]" data-testid="vix-passos">
          {implantacao.passos.map((p) => (
            <li key={p.passo} className="flex items-center gap-2">
              {p.situacao === "feito" ? (
                <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0 text-success" />
              ) : (
                <span aria-hidden className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-border-strong" />
              )}
              <span className={p.situacao === "feito" ? "text-muted-foreground" : "text-text"}>
                {t(ROTULO_CURTO_DO_PASSO[p.passo])}
              </span>
              {p.passo === proximo && (
                <span className="ml-auto rounded-full bg-cta-leve px-2 py-0.5 text-[11px] text-text">{t("Próximo")}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** O indicador de que o Vix está pensando ou ouvindo: barras em onda (parado, com movimento reduzido). */
function Onda({ rotulo }: { rotulo: string }) {
  return (
    <span role="status" aria-label={rotulo} className="inline-flex items-center gap-2 text-muted-foreground">
      <span className="vix-onda" aria-hidden>
        <span />
        <span />
        <span />
        <span />
        <span />
      </span>
      <span>{rotulo}</span>
    </span>
  );
}

interface Cartao {
  id: string;
  nivel: "escrever" | "sensivel";
  resumo: string;
  itens: { id: string; rotulo: string }[];
  estado: "proposta" | "executando" | "executada" | "cancelada" | "falhou";
  aviso?: string;
  /** O que a ação fez de verdade, em uma frase (vem do servidor, no idioma da pessoa). */
  frase?: string;
}

const MOTIVOS_DO_POLEGAR = [
  { id: "errou", rotulo: "Errou" },
  { id: "nao_ajudou", rotulo: "Não ajudou" },
  { id: "confuso", rotulo: "Confuso" },
  { id: "demorou", rotulo: "Demorou" },
  { id: "outro", rotulo: "Outro" },
] as const;

/**
 * O polegar sob a resposta do Vix. Para cima registra na hora; para baixo pergunta o que houve,
 * com opções prontas (nunca texto livre). O erro de rede é silencioso: avaliar não pode atrapalhar a conversa.
 */
function AvaliarResposta({ turnId }: { turnId: string }) {
  const t = useT();
  const [nota, setNota] = useState<"boa" | "ruim" | null>(null);
  const [motivoAberto, setMotivoAberto] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const enviar = (n: "boa" | "ruim", motivo?: string) => {
    setNota(n);
    // Polegar para baixo só PERGUNTA o motivo; o registro sai uma vez só, quando ele é escolhido.
    if (n === "ruim" && !motivo) {
      setMotivoAberto(true);
      return;
    }
    setMotivoAberto(false);
    setEnviado(true);
    void fetch("/api/v1/assistente/avaliacoes", {
      method: "POST",
      headers: cabecalhos(),
      body: JSON.stringify({ turn_id: turnId, nota: n, ...(motivo ? { motivo } : {}) }),
    }).catch(() => undefined);
  };

  if (enviado) {
    return (
      <p className="mt-1.5 text-[11px] text-muted-foreground" data-testid="vix-avaliacao-obrigado">
        {t("Obrigado! Isso ajuda o Vix a melhorar.")}
      </p>
    );
  }
  return (
    <div className="mt-1.5" data-testid="vix-avaliacao">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={t("Resposta boa")}
          aria-pressed={nota === "boa"}
          data-testid="vix-polegar-cima"
          onClick={() => enviar("boa")}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-surface hover:text-text md:size-7"
        >
          <ThumbsUp size={14} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t("Resposta ruim")}
          aria-pressed={nota === "ruim"}
          data-testid="vix-polegar-baixo"
          onClick={() => enviar("ruim")}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-surface hover:text-text md:size-7"
        >
          <ThumbsDown size={14} aria-hidden />
        </button>
      </div>
      {motivoAberto && (
        <div className="mt-1 flex flex-wrap gap-1.5" data-testid="vix-avaliacao-motivos">
          {MOTIVOS_DO_POLEGAR.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => enviar("ruim", m.id)}
              className="min-h-11 rounded-md border border-border-strong px-2.5 text-[12px] text-text hover:bg-surface md:min-h-0 md:py-1"
            >
              {t(m.rotulo)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface Item {
  chave: string;
  autor: "usuario" | "assistente";
  texto: string;
  cartoes: Cartao[];
  telas: { nome: string; abrir: string }[];
  /** O turno da resposta: é com ele que o polegar diz a qual resposta se refere. */
  turnId?: string;
  /** Resposta fixa do servidor (bloqueio de segredo, limite, indisponível). */
  aviso?: boolean;
}


function cabecalhos(): Record<string, string> {
  const aba = orgDaAba();
  return { "content-type": "application/json", ...(aba?.orgId ? { [HEADER_ORG_DA_ABA]: aba.orgId } : {}) };
}

const PALAVRA = "confirmar";

function CartaoDeAcao({
  cartao,
  aoMudar,
  aoExecutar,
}: {
  cartao: Cartao;
  aoMudar: (id: string, mudanca: Partial<Cartao>) => void;
  /** O cartão foi executado de verdade: o Vix comenta o desfecho sozinho. */
  aoExecutar: (id: string) => void;
}) {
  const t = useT();
  const [palavra, setPalavra] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const reforcado = cartao.nivel === "sensivel";
  const liberado = !reforcado || palavra.trim().toLowerCase() === PALAVRA;

  const chamar = async (acao: "confirmar" | "cancelar") => {
    setOcupado(true);
    if (acao === "confirmar") aoMudar(cartao.id, { estado: "executando", aviso: undefined });
    try {
      const r = await fetch(`/api/v1/assistente/acoes/${cartao.id}/${acao}`, {
        method: "POST",
        headers: cabecalhos(),
        body: JSON.stringify(acao === "confirmar" && reforcado ? { confirmacao: palavra.trim() } : {}),
      });
      const corpo = (await r.json().catch(() => null)) as {
        data?: { frase?: string };
        error?: { message?: string };
      } | null;
      if (r.ok) {
        // O desfecho vem do servidor: o que a ação devolveu, não o que se esperava dela.
        const frase = acao === "confirmar" && typeof corpo?.data?.frase === "string" ? corpo.data.frase : undefined;
        aoMudar(cartao.id, {
          estado: acao === "confirmar" ? "executada" : "cancelada",
          aviso: undefined,
          ...(frase ? { frase } : {}),
        });
        if (acao === "confirmar") aoExecutar(cartao.id);
        return;
      }
      aoMudar(cartao.id, {
        estado: "falhou",
        aviso: corpo?.error?.message ?? t("Não consegui concluir esta ação. Nada foi alterado."),
      });
    } catch {
      // Sem resposta: a ação pode ter rodado. Não se afirma nem uma coisa nem outra.
      aoMudar(cartao.id, {
        estado: "falhou",
        aviso: t("Perdi a resposta desta ação. Confira na tela correspondente se ela foi feita antes de pedir de novo."),
      });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div
      data-testid="vix-cartao"
      data-estado={cartao.estado}
      className={cn(
        "mt-2 rounded-md border bg-surface p-3 text-[13px]",
        reforcado ? "border-warning" : "border-border-strong",
      )}
    >
      <p className="font-medium text-text">{reforcado ? t("Ação que pede atenção") : t("Ação proposta")}</p>
      <p className="mt-1 text-text">{cartao.resumo}</p>
      {cartao.itens.length > 0 && (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted-foreground">
          {cartao.itens.map((item) => (
            <li key={item.id}>{item.rotulo}</li>
          ))}
        </ul>
      )}

      {cartao.estado === "executando" && (
        <p role="status" className="mt-2 text-muted-foreground">
          {t("Executando… isso pode levar até 30 segundos. Não precisa clicar de novo.")}
        </p>
      )}
      {cartao.estado === "proposta" && (
        <>
          <p className="mt-2 text-muted-foreground">{t("Nada foi alterado ainda. A ação só acontece se você confirmar.")}</p>
          {reforcado && (
            <div className="mt-2">
              <label htmlFor={`vix-palavra-${cartao.id}`} className="text-muted-foreground">
                {t("Para confirmar esta ação, digite a palavra confirmar.")}
              </label>
              <Input
                id={`vix-palavra-${cartao.id}`}
                value={palavra}
                onChange={(e) => setPalavra(e.target.value)}
                autoComplete="off"
                className="mt-1"
              />
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button size="sm" disabled={ocupado || !liberado} onClick={() => void chamar("confirmar")}>
              {t("Confirmar")}
            </Button>
            <Button size="sm" variant="outline" disabled={ocupado} onClick={() => void chamar("cancelar")}>
              {t("Cancelar")}
            </Button>
          </div>
        </>
      )}
      {cartao.estado === "executada" && <p className="mt-2 font-medium text-success">{cartao.frase ?? t("Feito.")}</p>}
      {cartao.estado === "cancelada" && <p className="mt-2 text-muted-foreground">{t("Cancelado. Nada foi alterado.")}</p>}
      {cartao.estado === "falhou" && (
        <p role="alert" className="mt-2 text-error">
          {cartao.aviso ?? t("Não consegui concluir esta ação. Nada foi alterado.")}
        </p>
      )}
    </div>
  );
}

export function PainelDoVix() {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const [estado, setEstado] = useState<EstadoDoPainel | null>(null);
  const [respostaEmVoz, setRespostaEmVoz] = useState(false);
  // A instalação tem a voz natural (servidor) ligada: o painel tenta ela primeiro e cai na do navegador.
  const [vozNatural, setVozNatural] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [falando, setFalando] = useState(false);
  const [erroDeVoz, setErroDeVoz] = useState<string | null>(null);
  const escuta = useRef<Escuta | null>(null);
  // A conversa por voz: depois que o Vix fala, o microfone abre de novo. Os refs deixam o callback
  // (que roda renders depois) chamar a versão ATUAL do microfone e saber se o painel ainda está aberto.
  const microfoneAtual = useRef<() => void>(() => undefined);
  const painelAberto = useRef(false);
  const jaFalouAsBoasVindas = useRef(false);
  const microfoneAbriuSozinho = useRef(false);
  const idiomaDaVoz = idiomaDaFala(typeof document !== "undefined" ? document.documentElement.lang : null);
  const [itens, setItens] = useState<Item[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  // Trava que não depende do ciclo de renderização: o painel por voz e o teclado chamam `enviar`
  // de callbacks guardados, e o estado `enviando` deles pode estar um passo atrás.
  const enviandoAgora = useRef(false);
  // Cartões executados enquanto uma resposta ainda corria: o comentário sai quando ela termina.
  const comentariosPendentes = useRef<string[]>([]);
  // A conversa vista por callbacks de uma renderização antiga (o comentário que espera a resposta acabar).
  const conversaRef = useRef<string | null>(null);
  // A frase do que o Vix está fazendo agora ("Lendo as etapas do funil…"); some quando o turno acaba.
  const [andamento, setAndamento] = useState<FerramentaComFrase | null>(null);
  // O que o anel mostra na tela: a tela apontada, o botão dela e o que já foi mostrado.
  const [guia, setGuia] = useState<{ href: string; nome: string; botao?: string; menuFeito: boolean; botaoFeito: boolean } | null>(null);
  const [conversaId, setConversaId] = useState<string | null>(null);
  useEffect(() => {
    conversaRef.current = conversaId;
  }, [conversaId]);
  const itensRef = useRef(0);
  useEffect(() => {
    itensRef.current = itens.length;
  }, [itens.length]);
  const fim = useRef<HTMLDivElement | null>(null);
  const campo = useRef<HTMLTextAreaElement | null>(null);
  const controleDaResposta = useRef<AbortController | null>(null);
  const pathname = usePathname();
  const destinoAtual = destinoDaTela(pathname);
  const tela = destinoAtual?.label ?? null;
  const tecla = teclaDoAtalho();
  const [largo, setLargo] = useState(false);
  const [vista, setVista] = useState<"conversa" | "historico">("conversa");
  const [historico, setHistorico] = useState<ConversaDaLista[] | null>(null);
  const [erroDoHistorico, setErroDoHistorico] = useState(false);
  const [abrindoConversa, setAbrindoConversa] = useState(false);

  const abrirPainel = useCallback(() => setAberto(true), []);
  // Em tela larga o painel EMPURRA a página (para a pessoa ver a tela enquanto é guiada) em vez de cobri-la.
  // O CSS só age de 1024px para cima; no celular o painel continua por cima.
  useEffect(() => {
    const raiz = document.documentElement;
    if (!aberto) {
      raiz.removeAttribute("data-vix-aberto");
      raiz.style.removeProperty("--vix-largura");
      return;
    }
    raiz.setAttribute("data-vix-aberto", "sim");
    raiz.style.setProperty("--vix-largura", largo ? "640px" : "420px");
    return () => {
      raiz.removeAttribute("data-vix-aberto");
      raiz.style.removeProperty("--vix-largura");
    };
  }, [aberto, largo]);

  useEffect(() => {
    painelAberto.current = aberto;
    if (!aberto) {
      escuta.current?.parar();
      pararDeFalar();
    }
  }, [aberto]);

  useHotkeys("mod+j", () => (aberto ? setAberto(false) : abrirPainel()), { preventDefault: true, enableOnFormTags: true });

  useEffect(() => {
    const abrir = () => abrirPainel();
    window.addEventListener(EVENTO_ABRIR_O_VIX, abrir);
    definirVixPresente(true);
    return () => {
      window.removeEventListener(EVENTO_ABRIR_O_VIX, abrir);
      definirVixPresente(false);
    };
  }, [abrirPainel]);

  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: "end" });
  }, [itens]);

  // O campo cresce com o que a pessoa escreve, até 4 linhas; depois rola por dentro.
  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    // O scrollHeight não conta a borda; sem somá-la, o campo ganha uma barra de rolagem à toa.
    el.style.height = `${Math.min(el.scrollHeight + (el.offsetHeight - el.clientHeight), 112)}px`;
  }, [texto, aberto, vista]);

  // A preferência da pessoa: ler a resposta em voz alta ou só mostrar o texto.
  useEffect(() => {
    try {
      // Quem nunca escolheu recebe o Vix falando (se o aparelho sabe falar); quem desligou, continua desligado.
      const salvo = window.localStorage.getItem(CHAVE_RESPOSTA_EM_VOZ);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê a preferência salva no aparelho (só existe no navegador)
      setRespostaEmVoz(salvo === null ? podeFalar() : salvo === "1");
      setLargo(window.localStorage.getItem(CHAVE_PAINEL_LARGO) === "1");
    } catch {
      /* sem armazenamento: fica em texto */
    }
    return () => {
      escuta.current?.parar();
      pararDeFalar();
    };
  }, []);

  // Quem acabou de criar a conta é recebido: o painel abre sozinho e o Vix começa pelo negócio da pessoa.
  // Se fechar sem montar a equipe, volta no dia seguinte (no máximo 3 dias, por aparelho e empresa).
  // Equipe já criada, conta pronta ou quem não é administrador: fica quieto.
  useEffect(() => {
    let vivo = true;
    void fetch("/api/v1/assistente/estado", { headers: cabecalhos() })
      .then((r) => (r.ok ? r.json() : null))
      .then((corpo: { data?: { ligado?: boolean; primeira_vez?: boolean; voz_natural?: boolean; implantacao?: ImplantacaoDoPainel | null; avisos?: AvisosDoPainel | null; empresa?: { nome?: string | null; o_que_faz?: string | null } | null } } | null) => {
        const d = corpo?.data;
        if (!vivo || !d?.ligado) return;
        setVozNatural(d.voz_natural === true);
        const e = {
          implantacaoPendente: d.implantacao ? !d.implantacao.completa : false,
          primeiraVez: d.primeira_vez === true,
          implantacao: d.implantacao ?? null,
          avisos: d.avisos ?? null,
          oQueFaz: d.empresa?.o_que_faz?.trim() || null,
        };
        setEstado(e);
        const chave = chaveDasBoasVindas(orgDaAba()?.orgId);
        try {
          const abertas = lerAberturas(window.localStorage.getItem(chave));
          const hoje = diaDeHoje();
          if (!deveAbrirSozinho(e.implantacao, abertas, hoje)) return;
          window.localStorage.setItem(chave, JSON.stringify({ dias: [...abertas.dias, hoje] }));
        } catch {
          return; // sem armazenamento não dá para lembrar: não abre sozinho a cada tela
        }
        setAberto(true);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const escolherResposta = (emVoz: boolean) => {
    setRespostaEmVoz(emVoz);
    if (!emVoz) {
      pararDeFalar();
      setFalando(false);
    }
    try {
      window.localStorage.setItem(CHAVE_RESPOSTA_EM_VOZ, emVoz ? "1" : "0");
    } catch {
      /* a escolha vale só nesta sessão */
    }
  };

  const alternarLargura = () => {
    const proximo = !largo;
    setLargo(proximo);
    try {
      window.localStorage.setItem(CHAVE_PAINEL_LARGO, proximo ? "1" : "0");
    } catch {
      /* a escolha vale só nesta sessão */
    }
  };

  const pararFala = () => {
    pararDeFalar();
    setFalando(false);
  };

  const falarMicrofone = (sozinho = false) => {
    microfoneAbriuSozinho.current = sozinho;
    if (ouvindo) {
      escuta.current?.parar();
      return;
    }
    pararFala();
    setErroDeVoz(null);
    const e = ouvir(idiomaDaVoz, {
      aoParcial: (parcial) => setTexto(parcial),
      aoFinal: (final) => {
        setTexto("");
        void enviar(final, "voz_transcrita");
      },
      aoFalhar: (motivo) =>
        setErroDeVoz(
          motivo === "not-allowed" || motivo === "service-not-allowed"
            ? t("O microfone está bloqueado. Libere o acesso ao microfone no navegador para falar com o Vix.")
            : motivo === "no-speech"
              ? microfoneAbriuSozinho.current
                ? null // o microfone abriu sozinho e a pessoa não falou: sem aviso, ela só continua
                : t("Não ouvi nada. Tente de novo.")
              : t("Não consegui ouvir agora. Você pode digitar."),
        ),
      aoFim: () => {
        setOuvindo(false);
        escuta.current = null;
      },
    });
    if (!e) {
      setErroDeVoz(t("Este navegador não permite falar com o Vix. Você pode digitar."));
      return;
    }
    escuta.current = e;
    setOuvindo(true);
  };

  const mudarCartao = (id: string, mudanca: Partial<Cartao>) =>
    setItens((atuais) =>
      atuais.map((item) => ({ ...item, cartoes: item.cartoes.map((c) => (c.id === id ? { ...c, ...mudanca } : c)) })),
    );

  // `acaoId`: o aviso de cartão concluído. Não há fala da pessoa; o turno leva o id do cartão
  // (um comentário só por cartão) e qualquer falha some em silêncio: o cartão já mostra o desfecho.
  const enviar = async (falado?: string, origem: "texto" | "voz_transcrita" = "texto", acaoId?: string) => {
    const pergunta = acaoId ? "" : (falado ?? texto).trim();
    if (!acaoId && pergunta === "") return;
    const conversaAtual = conversaRef.current ?? conversaId;
    if (acaoId && !conversaAtual) return;
    if (enviandoAgora.current) {
      if (acaoId) comentariosPendentes.current.push(acaoId);
      return;
    }
    enviandoAgora.current = true;
    pararFala();
    setErroDeVoz(null);
    let respostaCompleta = "";
    const turno = acaoId ?? randomId();
    const chaveDaResposta = `${turno}:assistente`;
    if (!acaoId) setTexto("");
    setEnviando(true);
    setItens((atuais) => [
      ...atuais,
      ...(acaoId ? [] : [{ chave: `${turno}:usuario`, autor: "usuario" as const, texto: pergunta, cartoes: [], telas: [] }]),
      { chave: chaveDaResposta, autor: "assistente", texto: "", cartoes: [], telas: [], turnId: turno },
    ]);
    const naResposta = (mudar: (item: Item) => Item) =>
      setItens((atuais) => atuais.map((item) => (item.chave === chaveDaResposta ? mudar(item) : item)));
    const sumir = () => setItens((atuais) => atuais.filter((item) => item.chave !== chaveDaResposta));
    const falhar = (frase: string) => (acaoId ? sumir() : naResposta((item) => ({ ...item, texto: frase, aviso: true })));
    const controle = new AbortController();
    controleDaResposta.current = controle;

    try {
      const r = await fetch("/api/v1/assistente/mensagens", {
        method: "POST",
        headers: cabecalhos(),
        signal: controle.signal,
        body: JSON.stringify({
          turn_id: turno,
          ...(acaoId ? { acao_id: acaoId } : { texto: pergunta }),
          origem_da_entrada: origem,
          ...(respostaEmVoz && podeFalar() ? { resposta_em_voz: true } : {}),
          ...(conversaAtual ? { conversa_id: conversaAtual } : {}),
          ...(typeof window !== "undefined" && window.location.pathname.startsWith("/app")
            ? { tela_atual: window.location.pathname.slice(0, 200) }
            : {}),
        }),
      });

      const tipo = r.headers.get("content-type") ?? "";
      if (!tipo.includes("text/event-stream")) {
        const corpo = (await r.json().catch(() => null)) as {
          data?: { mensagem?: string; abrir?: string; conversa_id?: string };
          error?: { message?: string };
        } | null;
        if (acaoId) {
          sumir();
          return;
        }
        if (corpo?.data?.conversa_id) setConversaId(corpo.data.conversa_id);
        const frase = corpo?.data?.mensagem ?? corpo?.error?.message ?? t("Não consegui concluir a resposta agora. Tente de novo em instantes.");
        naResposta((item) => ({
          ...item,
          texto: frase,
          aviso: true,
          telas: corpo?.data?.abrir ? [{ nome: t("Credenciais de IA"), abrir: corpo.data.abrir }] : [],
        }));
        return;
      }

      const leitor = r.body?.getReader();
      if (!leitor) {
        falhar(t("Não consegui concluir a resposta agora. Tente de novo em instantes."));
        return;
      }
      const decodificador = new TextDecoder();
      let resto = "";
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        resto += decodificador.decode(value, { stream: true });
        const blocos = resto.split("\n\n");
        resto = blocos.pop() ?? "";
        for (const bloco of blocos) {
          if (!bloco.startsWith("data: ")) continue;
          let evento: Record<string, unknown>;
          try {
            evento = JSON.parse(bloco.slice(6)) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (evento.tipo === "inicio" && typeof evento.conversa_id === "string") setConversaId(evento.conversa_id);
          if (evento.tipo === "texto" && typeof evento.texto === "string") {
            const pedaco = evento.texto;
            respostaCompleta += pedaco;
            naResposta((item) => ({ ...item, texto: item.texto + pedaco }));
          }
          if (evento.tipo === "cartao" && evento.cartao && typeof evento.cartao === "object") {
            const c = evento.cartao as Omit<Cartao, "estado">;
            naResposta((item) => ({ ...item, cartoes: [...item.cartoes, { ...c, estado: "proposta" }] }));
          }
          if (evento.tipo === "andamento" && typeof evento.ferramenta === "string" && temFrase(evento.ferramenta)) setAndamento(evento.ferramenta);
          if (evento.tipo === "tela" && typeof evento.abrir === "string" && typeof evento.nome === "string") {
            const tela = { nome: evento.nome, abrir: evento.abrir };
            setGuia({
              href: evento.abrir,
              nome: evento.nome,
              ...(typeof evento.botao === "string" ? { botao: evento.botao } : {}),
              menuFeito: false,
              botaoFeito: false,
            });
            naResposta((item) =>
              item.telas.some((x) => x.abrir === tela.abrir) ? item : { ...item, telas: [...item.telas, tela] },
            );
          }
          if (evento.tipo === "indisponivel" && typeof evento.mensagem === "string") {
            const frase = evento.mensagem;
            naResposta((item) => ({ ...item, texto: item.texto === "" ? frase : `${item.texto}\n\n${frase}`, aviso: true }));
          }
        }
      }
    } catch {
      if (controle.signal.aborted) {
        // A pessoa mandou parar: o que já chegou fica; se nada chegou, uma frase simples.
        if (acaoId) sumir();
        else naResposta((item) => (item.texto === "" && item.cartoes.length === 0 ? { ...item, texto: t("Parei por aqui."), aviso: true } : item));
      } else {
        falhar(t("Não consegui concluir a resposta agora. Tente de novo em instantes."));
      }
    } finally {
      if (acaoId && respostaCompleta.trim() === "") sumir();
      enviandoAgora.current = false;
      setEnviando(false);
      setAndamento(null);
      if (controleDaResposta.current === controle) controleDaResposta.current = null;
      const proximo = comentariosPendentes.current.shift();
      if (proximo) setTimeout(() => void enviar(undefined, "texto", proximo), 0);
    }
    // Quem escolheu ouvir: a resposta é lida ao fim, na voz mais natural que o aparelho tiver.
    if (!controle.signal.aborted && respostaEmVoz && (podeFalar() || vozNatural) && respostaCompleta.trim() !== "") {
      setFalando(true);
      const aoTerminar = () => {
        setFalando(false);
        // Quem falou, é respondido falando e continua falando; quem digitou, não ganha microfone.
        if (origem === "voz_transcrita" && painelAberto.current) microfoneAtual.current();
      };
      const dizerNoNavegador = () => falar(respostaCompleta, idiomaDaVoz, aoTerminar);
      if (vozNatural) {
        void falarComVozNatural({ turn_id: turno }, cabecalhos(), aoTerminar, () => (podeFalar() ? dizerNoNavegador() : aoTerminar()));
      } else {
        dizerNoNavegador();
      }
    }
  };

  const novaConversa = () => {
    pararFala();
    setItens([]);
    setConversaId(null);
    setVista("conversa");
  };

  const pararResposta = () => controleDaResposta.current?.abort();

  const mostrarHistorico = () => {
    if (vista === "historico") {
      setVista("conversa");
      return;
    }
    setVista("historico");
    setErroDoHistorico(false);
    void fetch("/api/v1/assistente/conversas", { headers: cabecalhos() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("falhou"))))
      .then((corpo: { data?: { conversas?: ConversaDaLista[] } }) => setHistorico(corpo.data?.conversas ?? []))
      .catch(() => setErroDoHistorico(true));
  };

  const retomarConversa = async (id: string) => {
    setAbrindoConversa(true);
    setErroDoHistorico(false);
    try {
      const r = await fetch(`/api/v1/assistente/conversas/${id}`, { headers: cabecalhos() });
      if (!r.ok) throw new Error("falhou");
      const corpo = (await r.json()) as {
        data?: {
          mensagens?: { id: string; turn_id?: string; autor: "usuario" | "assistente"; corpo: string }[];
          cartoes?: { id: string; nivel: Cartao["nivel"]; resumo: string; itens: Cartao["itens"]; estado: string; expira_em: string; frase?: string }[];
        };
      };
      const agora = Date.now();
      const cartoes: Cartao[] = (corpo.data?.cartoes ?? []).map((c) => ({
        id: c.id,
        nivel: c.nivel,
        resumo: c.resumo,
        itens: Array.isArray(c.itens) ? c.itens : [],
        estado:
          c.estado === "proposta" && new Date(c.expira_em).getTime() > agora
            ? "proposta"
            : c.estado === "executada"
              ? "executada"
              : c.estado === "confirmada"
                ? "executando"
                : c.estado === "falhou"
                  ? "falhou"
                  : "cancelada",
        ...(c.frase ? { frase: c.frase } : {}),
      }));
      const recebidos: Item[] = (corpo.data?.mensagens ?? []).map((m) => ({
        chave: m.id,
        autor: m.autor,
        texto: m.corpo,
        cartoes: [],
        telas: [],
        ...(m.autor === "assistente" && m.turn_id ? { turnId: m.turn_id } : {}),
      }));
      // Os cartões ficam na última resposta: o histórico não guarda em qual turno cada um nasceu.
      for (let i = recebidos.length - 1; i >= 0 && cartoes.length > 0; i--) {
        if (recebidos[i]?.autor === "assistente") {
          recebidos[i] = { ...recebidos[i]!, cartoes };
          break;
        }
      }
      pararFala();
      setItens(recebidos);
      setConversaId(id);
      setVista("conversa");
    } catch {
      setErroDoHistorico(true);
    } finally {
      setAbrindoConversa(false);
    }
  };

  // Recarregou a página, abriu o painel de novo ou voltou do e-mail: a conversa de pouco tempo atrás
  // (e o cartão que ainda esperava o clique) volta sozinha, em vez de uma conversa em branco.
  // "Nova conversa" continua no cabeçalho. Só roda na primeira abertura, e só se a pessoa ainda não escreveu nada.
  const jaProcurouConversa = useRef(false);
  const [procurouConversa, setProcurouConversa] = useState(false);
  useEffect(() => {
    if (!aberto || jaProcurouConversa.current) return;
    jaProcurouConversa.current = true;
    let vivo = true;
    void fetch("/api/v1/assistente/conversas", { headers: cabecalhos() })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (corpo: { data?: { conversas?: ConversaDaLista[] } } | null) => {
        const ultima = corpo?.data?.conversas?.[0];
        const recente = ultima ? Date.now() - new Date(ultima.updated_at).getTime() < JANELA_PARA_RETOMAR_MS : false;
        if (vivo && ultima && recente && itensRef.current === 0 && conversaRef.current === null) await retomarConversa(ultima.id);
      })
      .catch(() => undefined)
      .finally(() => {
        if (vivo) setProcurouConversa(true);
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roda uma vez, na primeira abertura
  }, [aberto]);

  const usarAtalho = (a: Atalho) => {
    if (a.acao === "fechar") {
      escuta.current?.parar();
      pararFala();
      setAberto(false);
      return;
    }
    if (a.acao === "escrever") {
      campo.current?.focus();
      return;
    }
    if (a.mensagem) void enviar(t(a.mensagem).replace("{tela}", destinoAtual ? t(destinoAtual.label) : ""));
  };

  microfoneAtual.current = () => {
    if (!podeOuvir() || escuta.current) return;
    falarMicrofone(true);
  };

  const modo = modoDaAbertura(estado?.implantacao ?? null, estado?.primeiraVez === true);
  const atalhos = atalhosDoPainel(modo, tela, estado?.oQueFaz != null);
  const proximo = passoParaRetomar(estado?.implantacao ?? null);

  // As boas-vindas de quem acabou de chegar são FALADAS (uma vez por abertura), e em seguida o microfone abre.
  // O navegador só deixa falar depois de a pessoa ter clicado ou digitado em algo nesta página: sem isso
  // (ex.: logo após o link do e-mail) não tentamos, e a primeira resposta do Vix já sai falada.
  const falaAsBoasVindas = aberto && procurouConversa && vista === "conversa" && itens.length === 0 && modo === "comeco" && respostaEmVoz;
  useEffect(() => {
    if (!falaAsBoasVindas || jaFalouAsBoasVindas.current || !(podeFalar() || vozNatural)) return;
    const ativacao = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ativacao && !ativacao.hasBeenActive) return;
    jaFalouAsBoasVindas.current = true;
    const frase = [
      t("Oi! Eu sou o Vix e vou te ajudar a deixar o seu CRM pronto, do zero até atender os seus clientes."),
      estado?.oQueFaz ? t("Quer que eu monte agora a sua equipe de atendimento?") : t("Para começar: o que a sua empresa vende?"),
    ].join(" ");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- começa uma fala (efeito externo ao React) e marca que o Vix está falando
    setFalando(true);
    const aoTerminar = () => {
      setFalando(false);
      if (painelAberto.current) microfoneAtual.current();
    };
    const dizerNoNavegador = () => falar(frase, idiomaDaVoz, aoTerminar);
    if (vozNatural) {
      void falarComVozNatural({ saudacao: true }, cabecalhos(), aoTerminar, () => (podeFalar() ? dizerNoNavegador() : aoTerminar()));
    } else {
      dizerNoNavegador();
    }
  }, [falaAsBoasVindas, idiomaDaVoz, estado?.oQueFaz, t, vozNatural]);

  const alvoDoAnel: AlvoDoDestaque | null = !guia
    ? null
    : estaNaTela(pathname, guia.href)
      ? guia.botao && !guia.botaoFeito
        ? { tipo: "botao", texto: t(guia.botao), href: guia.href }
        : null
      : !guia.menuFeito
        ? { tipo: "menu", href: guia.href, nome: guia.nome }
        : null;
  const aoTerminarOAnel = (motivo: FimDoDestaque) => {
    setGuia((g) => {
      if (!g) return g;
      return estaNaTela(pathname, g.href) ? { ...g, botaoFeito: true } : { ...g, menuFeito: true };
    });
    void motivo;
  };

  const botaoDoCabecalho =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-elevated hover:text-text md:h-9 md:w-9";

  return (
    <>
      <button
        type="button"
        data-testid="vix-botao"
        aria-label={t("Abrir o assistente")}
        title={t("Assistente ({tecla}+J)").replace("{tecla}", tecla)}
        onClick={abrirPainel}
        className={cn(
          "fixed bottom-20 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-cta text-cta-foreground shadow-lg",
          "transition-transform hover:scale-105 focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-cta-leve md:bottom-6 md:right-6",
          aberto && "hidden",
        )}
      >
        <Brain size={22} aria-hidden />
      </button>

      <DestaqueNaTela
        alvo={alvoDoAnel}
        rotulo={alvoDoAnel?.tipo === "botao" ? alvoDoAnel.texto : t(guia?.nome ?? "")}
        aoTerminar={aoTerminarOAnel}
      />

      {aberto && (
        <aside
          data-testid="vix-painel"
          data-largo={largo ? "sim" : "nao"}
          role="dialog"
          aria-label={t("Assistente")}
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border-strong bg-surface shadow-xl",
            largo ? "max-w-[640px]" : "max-w-[420px]",
          )}
        >
          <header className="flex items-center gap-1 border-b border-border py-2 pl-4 pr-2">
            <span className="vix-marca shrink-0 text-cta" data-testid="vix-marca" aria-hidden>
              <OrbeDoVix
                estado={ouvindo ? "ouvindo" : falando ? "falando" : enviando ? "pensando" : "parado"}
                tamanho={40}
                variante="marca"
              />
            </span>
            <div className="ml-1 min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-text">Vix</p>
              <p className="truncate text-[12px] text-muted-foreground">{t("Assistente do CRM")}</p>
            </div>
            {podeFalar() && (
              <button
                type="button"
                data-testid="vix-resposta-em-voz"
                aria-pressed={respostaEmVoz}
                aria-label={respostaEmVoz ? t("Desligar as respostas em voz") : t("Ligar as respostas em voz")}
                title={respostaEmVoz ? t("O Vix responde em voz. Clique para só texto.") : t("O Vix responde em texto. Clique para ouvir.")}
                onClick={() => escolherResposta(!respostaEmVoz)}
                className={cn(botaoDoCabecalho, respostaEmVoz && "text-cta")}
              >
                {respostaEmVoz ? <SpeakerHigh size={16} aria-hidden /> : <SpeakerSlash size={16} aria-hidden />}
              </button>
            )}
            <button
              type="button"
              data-testid="vix-historico"
              aria-pressed={vista === "historico"}
              aria-label={t("Conversas anteriores")}
              title={t("Conversas anteriores")}
              onClick={mostrarHistorico}
              disabled={enviando}
              className={cn(botaoDoCabecalho, vista === "historico" && "text-cta")}
            >
              <ClockCounterClockwise size={16} aria-hidden />
            </button>
            <button
              type="button"
              data-testid="vix-nova-conversa"
              aria-label={t("Nova conversa")}
              title={t("Nova conversa")}
              onClick={novaConversa}
              disabled={enviando || (itens.length === 0 && vista === "conversa")}
              className={cn(botaoDoCabecalho, "disabled:opacity-40")}
            >
              <Plus size={16} aria-hidden />
            </button>
            <button
              type="button"
              data-testid="vix-largura"
              aria-pressed={largo}
              aria-label={largo ? t("Reduzir o painel") : t("Ampliar o painel")}
              title={largo ? t("Reduzir o painel") : t("Ampliar o painel")}
              onClick={alternarLargura}
              className={cn(botaoDoCabecalho, "hidden md:flex")}
            >
              {largo ? <ArrowsInSimple size={16} aria-hidden /> : <ArrowsOutSimple size={16} aria-hidden />}
            </button>
            <button
              type="button"
              aria-label={t("Fechar o assistente")}
              onClick={() => {
                escuta.current?.parar();
                pararFala();
                setAberto(false);
              }}
              className={botaoDoCabecalho}
            >
              <X size={16} aria-hidden />
            </button>
          </header>

          {estado?.implantacao && !estado.implantacao.completa && <ProgressoDaImplantacao implantacao={estado.implantacao} />}

          {estado?.avisos && (
            <AvisosDaConta
              avisos={estado.avisos}
              aoPerguntar={(pergunta) => {
                setVista("conversa");
                void enviar(pergunta);
              }}
            />
          )}

          {destinoAtual && (
            <p className="border-b border-border px-4 py-1.5 text-[12px] text-muted-foreground" data-testid="vix-tela-atual">
              {t("Você está em:")} <span className="font-medium text-text">{destinoAtual ? t(destinoAtual.label) : ""}</span>
            </p>
          )}

          {vista === "historico" ? (
            <div className="flex-1 overflow-y-auto px-4 py-4" data-testid="vix-lista-de-conversas">
              <button
                type="button"
                onClick={() => setVista("conversa")}
                className="mb-3 flex min-h-11 items-center gap-1 text-[13px] text-muted-foreground hover:text-text md:min-h-0"
              >
                <CaretLeft size={14} aria-hidden /> {t("Voltar para a conversa")}
              </button>
              {erroDoHistorico && (
                <p role="alert" className="text-[13px] text-muted-foreground">
                  {t("Não consegui abrir as conversas agora. Tente de novo em instantes.")}
                </p>
              )}
              {!erroDoHistorico && historico === null && <Onda rotulo={t("Pensando...")} />}
              {!erroDoHistorico && historico !== null && historico.length === 0 && (
                <p className="text-[13px] text-muted-foreground">{t("Você ainda não tem conversas anteriores.")}</p>
              )}
              <ul className="space-y-1.5">
                {(historico ?? []).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      disabled={abrindoConversa}
                      onClick={() => void retomarConversa(c.id)}
                      className="flex min-h-11 w-full flex-col items-start rounded-md border border-border px-3 py-2 text-left hover:bg-surface-elevated"
                    >
                      <span className="line-clamp-2 text-[13px] text-text">{c.titulo?.trim() || t("Conversa sem título")}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(c.updated_at).toLocaleString(typeof document !== "undefined" ? document.documentElement.lang || undefined : undefined, {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" data-testid="vix-conversa">
              {itens.length === 0 && procurouConversa && (
                <div className="text-[13px] text-muted-foreground" data-testid="vix-boas-vindas" data-modo={modo}>
                  {modo === "comeco" && (
                    <>
                      <p className="text-text">
                        {t("Oi! Eu sou o Vix e vou te ajudar a deixar o seu CRM pronto, do zero até atender os seus clientes.")}
                      </p>
                      {estado?.oQueFaz ? (
                        <>
                          <p className="mt-2">{t("Pelo que você contou no cadastro, o seu negócio é: {faz}.").replace("{faz}", estado.oQueFaz)}</p>
                          <p className="mt-2 text-text">{t("Quer que eu monte agora a sua equipe de atendimento?")}</p>
                        </>
                      ) : (
                        <p className="mt-2 text-text">{t("Para começar: o que a sua empresa vende?")}</p>
                      )}
                    </>
                  )}
                  {modo === "retomada" && estado?.implantacao && (
                    <>
                      <p className="text-text">
                        {t("Oi de novo! Já temos {feitos} de {total} passos prontos.")
                          .replace("{feitos}", String(estado.implantacao.feitos))
                          .replace("{total}", String(estado.implantacao.total))}
                      </p>
                      {proximo && (
                        <p className="mt-2 text-text">
                          {t("Agora falta: {passo}. Quer continuar daí?").replace("{passo}", t(ROTULO_CURTO_DO_PASSO[proximo]).toLowerCase())}
                        </p>
                      )}
                    </>
                  )}
                  {modo === "comum" && (
                    <>
                      <p className="text-text">
                        {t("Oi! Sou o Vix. Pergunte como usar o sistema, peça para eu olhar os dados da sua conta ou me diga o que você quer melhorar.")}
                      </p>
                      <p className="mt-2">{t("Nunca cole chave, senha ou código aqui: isso é feito pela tela de Credenciais.")}</p>
                    </>
                  )}
                  <p className="mt-2">{podeOuvir() ? t("Você pode escrever ou clicar no microfone e falar.") : t("Você pode escrever aqui embaixo.")}</p>
                  <div className="mt-3 flex flex-wrap gap-2" data-testid="vix-atalhos">
                    {atalhos.map((a) => (
                      <button
                        key={a.rotulo}
                        type="button"
                        data-testid="vix-atalho"
                        disabled={enviando}
                        onClick={() => usarAtalho(a)}
                        className="min-h-11 rounded-full border border-border-strong px-3 py-1.5 text-[13px] text-text hover:bg-surface-elevated md:min-h-9"
                      >
                        {t(a.rotulo)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 hidden text-[11px] md:block" data-testid="vix-dica-atalho">
                    {t("Dica: {tecla}+J abre e fecha o Vix em qualquer tela.").replace("{tecla}", tecla)}
                  </p>
                </div>
              )}
              {itens.map((item) => (
                <div key={item.chave} className={cn("flex", item.autor === "usuario" ? "justify-end" : "justify-start")}>
                  <div
                    data-testid={item.autor === "usuario" ? "vix-pergunta" : "vix-resposta"}
                    className={cn(
                      "max-w-[92%] rounded-lg px-3 py-2 text-[13px] leading-relaxed",
                      item.autor === "usuario" ? "bg-cta-leve text-text" : "bg-surface-elevated text-text",
                      item.aviso && "border border-border-strong",
                    )}
                  >
                    {item.texto === "" && item.cartoes.length === 0 ? (
                      <Onda rotulo={andamento ? t(FRASES_DE_ANDAMENTO[andamento]) : t("Pensando...")} />
                    ) : (
                      <p className="whitespace-pre-wrap break-words">{item.texto}</p>
                    )}
                    {item.telas.map((tela) => (
                      <Link
                        key={tela.abrir}
                        href={tela.abrir}
                        data-testid="vix-abrir-tela"
                        className="mt-2 inline-flex items-center rounded-md border border-border-strong px-2.5 py-1 text-[12px] font-medium text-text hover:bg-surface"
                      >
                        {t("Abrir a tela")} {tela.nome}
                      </Link>
                    ))}
                    {item.cartoes.map((cartao) => (
                      <CartaoDeAcao
                        key={cartao.id}
                        cartao={cartao}
                        aoMudar={mudarCartao}
                        aoExecutar={(id) => void enviar(undefined, "texto", id)}
                      />
                    ))}
                    {item.autor === "assistente" && item.turnId && item.texto !== "" && !item.aviso && !enviando && (
                      <AvaliarResposta key={item.turnId} turnId={item.turnId} />
                    )}
                  </div>
                </div>
              ))}
              <div ref={fim} />
            </div>
          )}

          <footer className="border-t border-border px-4 py-3">
            {(ouvindo || falando || erroDeVoz) && (
              <div className="mb-2 flex items-center justify-between gap-2 text-[12px]" data-testid="vix-voz-estado">
                {ouvindo ? (
                  <Onda rotulo={t("Ouvindo... pode falar")} />
                ) : falando ? (
                  <>
                    <Onda rotulo={t("Falando...")} />
                    <Button size="sm" variant="ghost" onClick={pararFala} aria-label={t("Parar de falar")}>
                      <Stop size={14} aria-hidden />
                    </Button>
                  </>
                ) : (
                  <p role="alert" className="text-muted-foreground">
                    {erroDeVoz}
                  </p>
                )}
              </div>
            )}
            <div className="flex items-end gap-2">
              <Textarea
                ref={campo}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void enviar();
                  }
                }}
                placeholder={t("Pergunte ou peça algo...")}
                aria-label={t("Mensagem para o assistente")}
                maxLength={4000}
                rows={1}
                className="max-h-28 min-h-[44px] flex-1 resize-none"
              />
              {podeOuvir() && (
                <Button
                  size="sm"
                  variant={ouvindo ? "default" : "outline"}
                  data-testid="vix-microfone"
                  aria-pressed={ouvindo}
                  onClick={() => falarMicrofone()}
                  disabled={enviando}
                  className="h-11 w-11 shrink-0 p-0 lg:h-11"
                  aria-label={ouvindo ? t("Parar de ouvir") : t("Ditar mensagem")}
                  title={ouvindo ? t("Parar de ouvir") : t("Ditar mensagem")}
                >
                  <Microphone size={16} aria-hidden />
                </Button>
              )}
              {enviando ? (
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="vix-parar"
                  onClick={pararResposta}
                  className="h-11 shrink-0 gap-1.5 px-3 lg:h-11"
                  aria-label={t("Parar a resposta")}
                >
                  <Stop size={14} aria-hidden /> {t("Parar")}
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => void enviar()}
                  disabled={texto.trim() === ""}
                  className="h-11 w-11 shrink-0 p-0 lg:h-11"
                  aria-label={t("Enviar")}
                >
                  <PaperPlaneTilt size={16} aria-hidden />
                </Button>
              )}
            </div>
          </footer>
        </aside>
      )}
    </>
  );
}
