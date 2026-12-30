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
import { usePathname, useRouter } from "next/navigation";
import { useHotkeys } from "react-hotkeys-hook";

import { useT } from "@/hooks/i18n/useT";
import { HEADER_ORG_DA_ABA, orgDaAba } from "@/lib/auth/org-da-aba";
import { PASSOS_DA_IMPLANTACAO, ROTULO_CURTO_DO_PASSO, passoEhOpcional, type PassoDaImplantacao } from "@/lib/assistente/passos";

import { FRASES_DE_ANDAMENTO, temFrase, type FerramentaComFrase } from "@/lib/assistente/andamento";
import { etapasDoCartao, itensForaDasEtapas, partesDoResumo } from "@/lib/assistente/cartao-do-funil";
import { DestaqueNaTela, type FimDoDestaque, type Quadro } from "./DestaqueNaTela";
import { CartaoDeGuia, ProntoDaImplantacao, TrilhaDaImplantacao } from "./MissaoDoVix";
import { missaoDoPasso } from "./missao";
import { PainelDoResumo, escreverNumero, saudacaoDaHora } from "./ResumoDoDia";
import type { ResumoDoDia } from "@/lib/assistente/resumo-do-dia";
import { estaNaTela, type AlvoDoDestaque } from "./destaque";
import {
  ArrowUp,
  ArrowsInSimple,
  ArrowsOutSimple,
  CaretLeft,
  CaretRight,
  CheckCircle,
  ClockCounterClockwise,
  SunHorizon,
  Lightning,
  Lock,
  MapPin,
  ShieldCheck,
  Microphone,
  Plus,
  SpeakerHigh,
  SpeakerSlash,
  Stop,
  ThumbsDown,
  ThumbsUp,
  X,
  BookOpen,
  ImageIcon,
  Stethoscope,
} from "@/lib/ui/icons";
import { ehImagem, prepararPrint, type PrintDoVix } from "./print";
import { randomId } from "@/lib/random-id";
import { cn } from "@/lib/utils";

import {
  atalhosDoPainel,
  deveAbrirSozinho,
  deveConvidar,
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
import { EVENTO_ABRIR_O_VIX, definirVixPresente, type PedidoAoVix } from "./presenca";
import { AvisosDoVix, type BalaoDoVix } from "./AvisosDoVix";
import { OrbeDoVix } from "./OrbeDoVix";
import { OrbeDeParticulas } from "./OrbeDeParticulas";
import { CartaoAgentes, CartaoOQuePossoPedir, CartaoSaude, CartaoSeuTeste, CartaoUltimosPedidos } from "./CartoesDoHud";
import type { PainelDoHud } from "@/lib/assistente/painel-do-hud";
import { falar, falarComVozNatural, idiomaDaFala, ouvir, pararDeFalar, podeFalar, podeOuvir, type Escuta } from "./voz";

const CHAVE_RESPOSTA_EM_VOZ = "vix:resposta-em-voz";
const passoValido = (p: string): p is PassoDaImplantacao => (PASSOS_DA_IMPLANTACAO as readonly string[]).includes(p);
const CHAVE_PAINEL_LARGO = "vix:painel-largo";
/** Conversa mais nova que isto volta sozinha ao abrir o painel; a mais velha começa do zero. */
const JANELA_PARA_RETOMAR_MS = 12 * 60 * 60 * 1000;
/** O rótulo do passo dentro de uma frase: só a primeira letra desce ("Conectar o WhatsApp" vira "conectar o WhatsApp"). */
const noMeioDaFrase = (rotulo: string) => rotulo.charAt(0).toLowerCase() + rotulo.slice(1);
const chaveDasBoasVindas = (orgId: string | undefined) => `vix:boas-vindas:${orgId ?? "-"}`;
/** O dia em que a pessoa respondeu "Depois" ao convite do próximo passo. */
const chaveDoConvite = (orgId: string | undefined) => `vix:convite-dispensado:${orgId ?? "-"}`;
/** O aviso da conta que já virou balão nesta aba (uma vez por sessão). */
const chaveDoBalaoDeAviso = (orgId: string | undefined) => `vix:aviso-balao:${orgId ?? "-"}`;
/** A implantação já foi vista incompleta neste navegador: o fechamento ("pronto") tem razão de aparecer. */
const chaveDaImplantacaoVista = (orgId: string | undefined) => `vix:implantacao-vista:${orgId ?? "-"}`;
/** O fechamento já foi mostrado (uma vez só, por conta e navegador). */
const chaveDoProntoMostrado = (orgId: string | undefined) => `vix:pronto-mostrado:${orgId ?? "-"}`;
/** O resumo do dia já foi visto (ou dispensado) hoje: guarda o dia local da empresa. */
const chaveDoResumoVisto = (orgId: string | undefined) => `vix:resumo-visto:${orgId ?? "-"}`;
/** "Mais tarde": não volta nesta aba; na próxima entrada, volta. */
const chaveDoResumoAdiado = (orgId: string | undefined) => `vix:resumo-adiado:${orgId ?? "-"}`;
/** A pessoa desligou o balão da manhã (o resumo continua no botão do cabeçalho). */
export const chaveDoResumoDesligado = (orgId: string | undefined) => `vix:resumo-desligado:${orgId ?? "-"}`;
/** Com a missão em curso e o painel fechado, a implantação é relida neste intervalo (o QR conecta sem trocar de tela). */
const RELEITURA_NA_MISSAO_MS = 5000;
/** Quanto tempo a faixa de "passo concluído" fica no alto da tela. */
const FAIXA_MS = 5000;

/** O que o painel precisa saber da conta para receber quem acabou de chegar. */
interface EstadoDoPainel {
  implantacaoPendente: boolean;
  primeiraVez: boolean;
  implantacao: ImplantacaoDoPainel | null;
  avisos: AvisosDoPainel | null;
  /** O que o administrador contou no cadastro; o Vix não pergunta de novo. */
  oQueFaz: string | null;
  /** O nome da empresa, para o fechamento da implantação. */
  empresa: string | null;
}

export interface ConversaDaLista {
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
    <div
      className="vix-hud-corte-p mx-3 mt-3 flex items-start gap-2 border border-[color-mix(in_srgb,var(--vix-ambar)_45%,transparent)] bg-[color-mix(in_srgb,var(--vix-ambar)_10%,transparent)] px-3 py-2 text-[12.5px]"
      data-testid="vix-avisos"
    >
      <p className="flex-1 text-[var(--vix-texto)]">
        {frases.join(" ")}{" "}
        <button type="button" onClick={() => aoPerguntar(pergunta)} className="font-semibold text-[var(--vix-ambar)] underline underline-offset-2">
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
        className="flex min-h-11 min-w-11 items-center justify-center text-[var(--vix-apagado)] hover:text-[var(--vix-texto)] md:min-h-0 md:min-w-0"
      >
        <X size={12} aria-hidden />
      </button>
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
      <p className="vix-hud-apagado mt-1.5 text-[11px]" data-testid="vix-avaliacao-obrigado">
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
          className="vix-hud-icone inline-flex size-11 items-center justify-center md:size-7"
        >
          <ThumbsUp size={14} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t("Resposta ruim")}
          aria-pressed={nota === "ruim"}
          data-testid="vix-polegar-baixo"
          onClick={() => enviar("ruim")}
          className="vix-hud-icone inline-flex size-11 items-center justify-center md:size-7"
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
              className="vix-hud-opcao vix-hud-corte-p min-h-11 px-2.5 text-[12px] md:min-h-0 md:py-1"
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
  // O funil proposto vem com as etapas em itens: vira lista, e o resumo perde as linhas repetidas.
  const etapas = etapasDoCartao(cartao.itens);
  const partes = etapas ? partesDoResumo(cartao.resumo) : null;
  const outrosItens = etapas ? itensForaDasEtapas(cartao.itens) : cartao.itens;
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
      data-nivel={cartao.nivel}
      className="vix-hud-cartao vix-hud-corte mt-3 overflow-hidden text-[13px]"
    >
      <p className="vix-hud-cartao-topo vix-hud-mono flex items-center gap-2 px-3.5 py-2 text-[11px] uppercase tracking-[0.06em]">
        {cartao.estado === "executada" ? (
          <CheckCircle size={14} weight="fill" aria-hidden />
        ) : reforcado ? (
          <Lock size={14} aria-hidden />
        ) : (
          <Lightning size={14} aria-hidden />
        )}
        {cartao.estado === "executada"
          ? t("Ação feita")
          : cartao.estado === "cancelada"
            ? t("Ação cancelada")
            : reforcado
              ? t("Ação que pede atenção")
              : t("Ação proposta")}
      </p>
      <div className="px-3.5 py-3">
        <p className="font-semibold leading-snug text-[var(--vix-forte)]">{partes ? partes.titulo : cartao.resumo}</p>
        {etapas && (
          <ol className="vix-etapas mt-2" data-testid="vix-cartao-etapas">
            {etapas.map((e, i) => (
              <li key={`${i}-${e.nome}`}>
                <span className="vix-hud-mono vix-hud-apagado w-4 text-[10.5px]">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{e.nome}</span>
                {e.fim && (
                  <span className="vix-etapa-fim" data-fim={e.fim}>
                    {e.fim === "ganho" ? t("Ganho") : t("Perdido")}
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        {partes?.notas.map((n) => (
          <p key={n} className="vix-hud-apagado mt-2 text-[12px]">
            {n}
          </p>
        ))}
        {etapas && cartao.estado === "proposta" && (
          <p className="vix-hud-apagado mt-2 text-[12px]">
            {t("Quer mudar alguma etapa? Escreva aqui embaixo e eu refaço a proposta.")}
          </p>
        )}
        {outrosItens.length > 0 && !etapas && (
          <ul className="mt-2 space-y-1">
            {outrosItens.map((item) => (
              <li key={item.id} className="flex gap-2 text-[var(--vix-texto)]">
                <CaretRight size={12} aria-hidden className="mt-1 shrink-0 text-[var(--vix-h)]" />
                {item.rotulo}
              </li>
            ))}
          </ul>
        )}

        {cartao.estado === "executando" && (
          <p role="status" className="vix-hud-apagado mt-2.5">
            {t("Executando… isso pode levar até 30 segundos. Não precisa clicar de novo.")}
          </p>
        )}
        {cartao.estado === "proposta" && (
          <>
            <p className="vix-hud-apagado mt-2.5 flex items-start gap-1.5 text-[12px]">
              <ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0" />
              {t("Nada foi alterado ainda. A ação só acontece se você confirmar.")}
            </p>
            {reforcado && (
              <div className="mt-2.5">
                <label htmlFor={`vix-palavra-${cartao.id}`} className="vix-hud-apagado text-[12.5px]">
                  {t("Para confirmar esta ação, digite a palavra confirmar.")}
                </label>
                <input
                  id={`vix-palavra-${cartao.id}`}
                  value={palavra}
                  onChange={(e) => setPalavra(e.target.value)}
                  autoComplete="off"
                  className="vix-hud-campo vix-hud-mono mt-1.5 block w-full rounded-sm px-2.5 py-2 text-[13px] text-[var(--vix-h)]"
                />
              </div>
            )}
          </>
        )}
        {cartao.estado === "executada" && <p className="mt-2.5 font-semibold text-[var(--vix-ok)]">{cartao.frase ?? t("Feito.")}</p>}
        {cartao.estado === "cancelada" && <p className="vix-hud-apagado mt-2.5">{t("Cancelado. Nada foi alterado.")}</p>}
        {cartao.estado === "falhou" && (
          <p role="alert" className="mt-2.5 text-[var(--vix-erro)]">
            {cartao.aviso ?? t("Não consegui concluir esta ação. Nada foi alterado.")}
          </p>
        )}
      </div>
      {cartao.estado === "proposta" && (
        <div className="flex gap-2 px-3.5 pb-3.5">
          <button
            type="button"
            disabled={ocupado || !liberado}
            onClick={() => void chamar("confirmar")}
            className="vix-hud-primario min-h-9 rounded-full px-4 text-[13px] font-semibold"
          >
            {t("Confirmar")}
          </button>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void chamar("cancelar")}
            className="vix-hud-secundario min-h-9 rounded-full px-4 text-[13px] font-semibold disabled:opacity-50"
          >
            {t("Cancelar")}
          </button>
        </div>
      )}
    </div>
  );
}

export function PainelDoVix() {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  // Os cartões do HUD (teste, saúde, agentes, últimos pedidos): lidos a cada abertura.
  const [painelDoHud, setPainelDoHud] = useState<PainelDoHud | null>(null);
  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    void fetch("/api/v1/assistente/painel", { headers: cabecalhos() })
      .then((r) => (r.ok ? r.json() : null))
      .then((corpo: { data?: PainelDoHud } | null) => {
        if (vivo && corpo?.data) setPainelDoHud(corpo.data);
      })
      .catch(() => {
        /* sem os cartões: o HUD segue com a conversa */
      });
    return () => {
      vivo = false;
    };
  }, [aberto]);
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
  // "Mandar um print": a imagem que vai junto da próxima pergunta (só neste turno).
  const [print, setPrint] = useState<PrintDoVix | null>(null);
  const [erroDoPrint, setErroDoPrint] = useState(false);
  const seletorDoPrint = useRef<HTMLInputElement | null>(null);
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
  const painel = useRef<HTMLElement | null>(null);
  const controleDaResposta = useRef<AbortController | null>(null);
  const pathname = usePathname();
  const destinoAtual = destinoDaTela(pathname);
  const tela = destinoAtual?.label ?? null;
  const tecla = teclaDoAtalho();
  const [largo, setLargo] = useState(false);
  const [vista, setVista] = useState<"conversa" | "historico" | "resumo">("conversa");
  // O RESUMO DO DIA: carregado depois da implantação (ou para quem não monta a conta).
  const [resumo, setResumo] = useState<ResumoDoDia | null>(null);
  const [balaoDoResumo, setBalaoDoResumo] = useState(false);
  const [resumoDesligado, setResumoDesligado] = useState(false);
  const [historico, setHistorico] = useState<ConversaDaLista[] | null>(null);
  const [erroDoHistorico, setErroDoHistorico] = useState(false);
  const [abrindoConversa, setAbrindoConversa] = useState(false);

  const [convite, setConvite] = useState(false);
  const [balaoDeAviso, setBalaoDeAviso] = useState(false);
  const [faixa, setFaixa] = useState<string | null>(null);
  // A MISSÃO: "Me leva até lá" recolhe o painel num cartão de guia do passo. `feito` é o passo que
  // acabou de ficar pronto (o cartão comemora e oferece o próximo).
  const [missao, setMissao] = useState<{ passo: PassoDaImplantacao; feito: PassoDaImplantacao | null } | null>(null);
  // Onde está o botão aceso: o balão do guia fica ao lado dele (holofote da missão).
  const [quadroDoAlvo, setQuadroDoAlvo] = useState<Quadro | null>(null);
  const missaoRef = useRef(missao);
  useEffect(() => {
    missaoRef.current = missao;
  }, [missao]);
  // O fechamento da implantação, mostrado uma vez no lugar das boas-vindas.
  const [pronto, setPronto] = useState(false);
  const router = useRouter();
  const abrirPainel = useCallback(() => {
    setAberto(true);
    setConvite(false);
    setBalaoDeAviso(false);
  }, []);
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

  // O pedido que veio com o evento (página Vix): quem o atende é `atenderPedido`, definido mais
  // abaixo; a ref guarda a versão do render atual.
  const atenderPedidoRef = useRef<(p: PedidoAoVix) => void>(() => undefined);
  useEffect(() => {
    const abrir = (e: Event) => {
      abrirPainel();
      const pedido = (e as CustomEvent<PedidoAoVix | undefined>).detail;
      if (pedido) atenderPedidoRef.current(pedido);
    };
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
      // Começa em TEXTO: o Vix não fala sozinho no escritório de ninguém (até 07/12/2026 quem nunca
      // escolheu recebia o Vix falando). Voz é escolha da pessoa, no botão do alto, e fica lembrada.
      const salvo = window.localStorage.getItem(CHAVE_RESPOSTA_EM_VOZ);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê a preferência salva no aparelho (só existe no navegador)
      setRespostaEmVoz(salvo === "1" && podeFalar());
      setLargo(window.localStorage.getItem(CHAVE_PAINEL_LARGO) === "1");
    } catch {
      /* sem armazenamento: fica em texto */
    }
    return () => {
      escuta.current?.parar();
      pararDeFalar();
    };
  }, []);

  // O estado da conta (ligado, implantação, avisos). Lido ao carregar a página e RELIDO quando um cartão
  // é executado, quando a pessoa muda de tela e quando abre o painel: o passo que ficou pronto aparece
  // na hora (faixa no alto + anel do botão), sem recarregar. Até 07/12/2026 era lido uma vez só.
  const estadoRef = useRef<EstadoDoPainel | null>(null);
  // `t` muda de identidade entre renderizações: lido por ref, para a leitura não virar um laço.
  const tRef = useRef(t);
  tRef.current = t;
  const carregarEstado = useCallback(async (primeira: boolean) => {
    const t = tRef.current;
    const r = await fetch("/api/v1/assistente/estado", { headers: cabecalhos() }).catch(() => null);
    const corpo = (r?.ok ? await r.json().catch(() => null) : null) as {
      data?: {
        ligado?: boolean;
        primeira_vez?: boolean;
        voz_natural?: boolean;
        implantacao?: ImplantacaoDoPainel | null;
        avisos?: AvisosDoPainel | null;
        empresa?: { nome?: string | null; o_que_faz?: string | null } | null;
      };
    } | null;
    const d = corpo?.data;
    if (!d?.ligado) return null;
    setVozNatural(d.voz_natural === true);
    const e: EstadoDoPainel = {
      implantacaoPendente: d.implantacao ? !d.implantacao.completa : false,
      primeiraVez: d.primeira_vez === true,
      implantacao: d.implantacao ?? null,
      avisos: d.avisos ?? null,
      oQueFaz: d.empresa?.o_que_faz?.trim() || null,
      empresa: d.empresa?.nome?.trim() || null,
    };
    const antes = estadoRef.current?.implantacao?.passos;
    if (!primeira && antes && e.implantacao?.passos) {
      const novo = e.implantacao.passos.find(
        (p) => p.situacao === "feito" && antes.find((x) => x.passo === p.passo)?.situacao === "pendente",
      );
      if (novo && missaoRef.current) {
        // A missão segue sozinha: o cartão comemora e engata o próximo obrigatório; pronto, fecha.
        const seguinte = e.implantacao.completa ? null : proximoPasso(e.implantacao);
        setMissao(seguinte && !passoEhOpcional(seguinte) ? { passo: seguinte, feito: novo.passo as PassoDaImplantacao } : null);
      }
      if (novo) {
        setFaixa(
          e.implantacao.completa
            ? t("Implantação concluída. O seu CRM está pronto.")
            : `${t(ROTULO_CURTO_DO_PASSO[novo.passo as PassoDaImplantacao])} · ${t("Implantação {feitos} de {total}")
                .replace("{feitos}", String(e.implantacao.feitos))
                .replace("{total}", String(e.implantacao.total))}`,
        );
      }
    }
    // O FECHAMENTO, uma vez: só para quem viu a implantação incompleta neste navegador (conta antiga,
    // montada antes do Vix, não recebe um "pronto" que não acompanhou).
    try {
      const orgId = orgDaAba()?.orgId;
      if (e.implantacao && !e.implantacao.completa) {
        window.localStorage.setItem(chaveDaImplantacaoVista(orgId), "1");
      } else if (
        e.implantacao?.completa &&
        window.localStorage.getItem(chaveDaImplantacaoVista(orgId)) === "1" &&
        !window.localStorage.getItem(chaveDoProntoMostrado(orgId))
      ) {
        window.localStorage.setItem(chaveDoProntoMostrado(orgId), diaDeHoje());
        setMissao(null);
        // O fechamento toma o lugar da conversa em branco: a que estava na tela segue no histórico.
        setItens([]);
        setConversaId(null);
        setVista("conversa");
        setPronto(true);
        setAberto(true);
      }
    } catch {
      /* sem armazenamento não dá para garantir "uma vez": o fechamento não aparece */
    }
    estadoRef.current = e;
    setEstado(e);
    return e;
  }, []);

  useEffect(() => {
    if (!faixa) return;
    const id = setTimeout(() => setFaixa(null), FAIXA_MS);
    return () => clearTimeout(id);
  }, [faixa]);

  const carregarResumo = useCallback(async (): Promise<ResumoDoDia | null> => {
    const r = await fetch("/api/v1/assistente/resumo", { headers: cabecalhos() }).catch(() => null);
    if (!r?.ok) return null;
    const d = ((await r.json().catch(() => null)) as { data?: (ResumoDoDia & { ligado: boolean }) | { ligado: false } } | null)?.data;
    if (!d || !d.ligado || !("numeros" in d)) return null;
    setResumo(d);
    return d;
  }, []);

  // Quem acabou de criar a conta é recebido: o painel abre sozinho UMA vez e o Vix começa pelo negócio
  // da pessoa. Nos dias seguintes, enquanto faltar passo, quem lembra é o convite (balão no botão).
  // Conta pronta ou quem não é administrador: fica quieto. Aviso da conta: balão uma vez por aba.
  useEffect(() => {
    let vivo = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o estado vem do servidor; o set acontece depois do fetch
    void carregarEstado(true)
      .then((e) => {
        if (!vivo || !e) return;
        const orgId = orgDaAba()?.orgId;
        try {
          const assinatura = e.avisos ? `${e.avisos.canais_fora}:${e.avisos.regras_com_falha}` : "0:0";
          if (assinatura !== "0:0" && window.sessionStorage.getItem(chaveDoBalaoDeAviso(orgId)) !== assinatura) {
            window.sessionStorage.setItem(chaveDoBalaoDeAviso(orgId), assinatura);
            setBalaoDeAviso(true);
          }
        } catch {
          /* sem armazenamento: o ponto âmbar no botão continua avisando */
        }
        try {
          const chave = chaveDasBoasVindas(orgId);
          const abertas = lerAberturas(window.localStorage.getItem(chave));
          const hoje = diaDeHoje();
          if (deveAbrirSozinho(e.implantacao, abertas, hoje)) {
            window.localStorage.setItem(chave, JSON.stringify({ dias: [...abertas.dias, hoje] }));
            setAberto(true);
            return;
          }
          if (deveConvidar(e.implantacao, window.localStorage.getItem(chaveDoConvite(orgId)), abertas, hoje)) setConvite(true);
        } catch {
          /* sem armazenamento não dá para lembrar: não abre sozinho nem convida a cada tela */
        }
        // O resumo do dia é de quem já está operando: depois da implantação, ou quem não monta a conta.
        if (e.implantacao && !e.implantacao.completa) return;
        void carregarResumo().then((r) => {
          if (!vivo || !r) return;
          try {
            const desligado = window.localStorage.getItem(chaveDoResumoDesligado(orgId)) === "1";
            setResumoDesligado(desligado);
            if (desligado) return;
            if (window.localStorage.getItem(chaveDoResumoVisto(orgId)) === r.dia) return;
            if (window.sessionStorage.getItem(chaveDoResumoAdiado(orgId)) === r.dia) return;
            setBalaoDoResumo(true);
          } catch {
            /* sem armazenamento não dá para garantir "uma vez por dia": sem balão (o resumo segue no cabeçalho) */
          }
        });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [carregarEstado, carregarResumo]);

  /** Grava, sem lançar, uma marca do resumo. */
  const marcarResumo = (chave: string, valor: string | null, sessao = false) => {
    try {
      const armazenamento = sessao ? window.sessionStorage : window.localStorage;
      if (valor === null) armazenamento.removeItem(chave);
      else armazenamento.setItem(chave, valor);
    } catch {
      /* sem armazenamento: vale só nesta tela */
    }
  };
  const abrirOResumo = () => {
    const orgId = orgDaAba()?.orgId;
    if (resumo) marcarResumo(chaveDoResumoVisto(orgId), resumo.dia);
    setBalaoDoResumo(false);
    setPronto(false);
    abrirPainel();
    setVista("resumo");
    if (!resumo) void carregarResumo();
  };
  const alternarResumoDaManha = () => {
    const orgId = orgDaAba()?.orgId;
    marcarResumo(chaveDoResumoDesligado(orgId), resumoDesligado ? null : "1");
    setResumoDesligado(!resumoDesligado);
  };

  // Mudou de tela ou abriu o painel durante a implantação: relê, para o passo feito pela tela aparecer.
  const telaAnterior = useRef(pathname);
  useEffect(() => {
    const mudouDeTela = telaAnterior.current !== pathname;
    telaAnterior.current = pathname;
    if (!estadoRef.current?.implantacaoPendente) return;
    if (!mudouDeTela && !aberto) return;
    void carregarEstado(false).catch(() => undefined);
  }, [pathname, aberto, carregarEstado]);

  // Missão em curso com o painel fechado: relê de tempos em tempos (com a aba à vista), porque o passo
  // pode ficar pronto sem a pessoa trocar de tela (o WhatsApp conecta dentro da janela do QR).
  useEffect(() => {
    if (!missao || aberto) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void carregarEstado(false).catch(() => undefined);
    }, RELEITURA_NA_MISSAO_MS);
    return () => window.clearInterval(id);
  }, [missao, aberto, carregarEstado]);

  /** "Me leva até lá": abre a tela do passo, recolhe o painel no cartão de guia e acende o botão. */
  const irParaOPasso = (passo: PassoDaImplantacao) => {
    const m = missaoDoPasso(passo, { equipePronta: estadoRef.current?.implantacao?.equipe_pronta ?? null });
    setPronto(false);
    setConvite(false);
    setMissao({ passo, feito: null });
    setGuia({
      href: m.tela,
      nome: destinoDaTela(m.tela)?.label ?? ROTULO_CURTO_DO_PASSO[passo],
      ...(m.botao ? { botao: m.botao } : {}),
      menuFeito: true,
      botaoFeito: false,
    });
    setAberto(false);
    if (!estaNaTela(pathname, m.tela)) router.push(m.tela);
  };

  /** "Faz comigo" e "Travei aqui": a conversa já sabe onde a pessoa está. */
  const fazerComigo = (passo: PassoDaImplantacao) => {
    setVista("conversa");
    void enviar(t("Faz comigo este passo: {passo}.").replace("{passo}", t(ROTULO_CURTO_DO_PASSO[passo])));
  };
  /**
   * "Faz pra mim": o pedido livre vai para a conversa, com o passo junto para o Vix saber o
   * que montar. Ele responde com o cartão de ação de sempre: nada é criado sem o Confirmar.
   */
  const fazerPraMim = (passo: PassoDaImplantacao, pedido: string) => {
    setVista("conversa");
    void enviar(
      t("Faz pra mim o passo {passo}: {pedido}")
        .replace("{passo}", t(ROTULO_CURTO_DO_PASSO[passo]))
        .replace("{pedido}", pedido),
    );
  };
  /** `parte` já vem traduzida do cartão (o sub-passo que a pessoa está vendo). */
  const travei = (passo: PassoDaImplantacao, parte: string) => {
    abrirPainel();
    setVista("conversa");
    void enviar(
      t("Travei no passo {passo}, nesta parte: {parte}. Me ajuda?")
        .replace("{passo}", t(ROTULO_CURTO_DO_PASSO[passo]))
        .replace("{parte}", parte),
    );
  };

  const dispensarConvite = () => {
    setConvite(false);
    try {
      window.localStorage.setItem(chaveDoConvite(orgDaAba()?.orgId), diaDeHoje());
    } catch {
      /* vale só até a próxima tela */
    }
  };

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
    const printDoTurno = acaoId || falado !== undefined ? null : print;
    const digitado = acaoId ? "" : (falado ?? texto).trim();
    // Só o print, sem texto: a pergunta padrão diz ao Vix o que fazer com ele.
    const pergunta = digitado === "" && printDoTurno ? t("Olha este print da minha tela. O que está acontecendo aqui?") : digitado;
    if (!acaoId && pergunta === "") return;
    // Perguntou com o resumo aberto: a resposta aparece na conversa.
    setVista((v) => (v === "resumo" ? "conversa" : v));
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
    if (printDoTurno) setPrint(null);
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
          ...(printDoTurno ? { imagem: { tipo: printDoTurno.tipo, base64: printDoTurno.base64 } } : {}),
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
          // A trava do servidor corrigiu a fala (afirmava ação sem cartão executado): o texto
          // já mostrado é trocado, e a voz lê o corrigido.
          if (evento.tipo === "correcao" && typeof evento.texto === "string") {
            const corrigido = evento.texto;
            respostaCompleta = corrigido;
            naResposta((item) => ({ ...item, texto: corrigido }));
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

  const receberPrint = (arquivo: File | null | undefined) => {
    if (!arquivo) return;
    if (!ehImagem(arquivo)) {
      setErroDoPrint(true);
      return;
    }
    setErroDoPrint(false);
    void prepararPrint(arquivo)
      .then((p) => {
        setPrint(p);
        campo.current?.focus();
      })
      .catch(() => setErroDoPrint(true));
  };

  atenderPedidoRef.current = (p: PedidoAoVix) => {
    if (p.tipo === "conversa") void retomarConversa(p.id);
    else if (p.tipo === "nova") novaConversa();
    else if (p.tipo === "pergunta") {
      setVista("conversa");
      void enviar(p.texto);
    } else if (p.tipo === "resumo") abrirOResumo();
    else if (p.tipo === "passo" && passoValido(p.passo)) {
      if (p.modo === "ir") irParaOPasso(p.passo);
      else if (p.modo === "comigo") fazerComigo(p.passo);
      else if (p.pedido) fazerPraMim(p.passo, p.pedido);
    }
  };

  /** "Diagnóstico completo": o Vix confere a conta com as leituras que já tem (canais, agentes, avisos). */
  const pedirDiagnostico = () => {
    setVista("conversa");
    void enviar(t("Faça um diagnóstico completo da minha conta: canais, agentes, agenda e o que estiver travando."));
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
    // O painel abriu para o fechamento da implantação: ele aparece no lugar da conversa em branco,
    // então a conversa recente NÃO volta sozinha (o histórico segue no cabeçalho).
    const abriuParaOPronto = pronto;
    void fetch("/api/v1/assistente/conversas", { headers: cabecalhos() })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (corpo: { data?: { conversas?: ConversaDaLista[] } } | null) => {
        const ultima = corpo?.data?.conversas?.[0];
        const recente = ultima ? Date.now() - new Date(ultima.updated_at).getTime() < JANELA_PARA_RETOMAR_MS : false;
        if (vivo && !abriuParaOPronto && ultima && recente && itensRef.current === 0 && conversaRef.current === null) {
          await retomarConversa(ultima.id);
        }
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

  const botaoDoCabecalho = "vix-hud-icone flex h-11 w-11 shrink-0 items-center justify-center md:h-9 md:w-9";
  const fecharOPainel = () => {
    escuta.current?.parar();
    pararFala();
    setAberto(false);
  };
  const estadoDoOrbe = ouvindo ? "ouvindo" : falando ? "falando" : enviando ? "pensando" : "parado";
  const statusDoVix = ouvindo
    ? t("Ouvindo...")
    : falando
      ? t("Falando...")
      : enviando
        ? t("Pensando...")
        : vista === "historico"
          ? t("Conversas anteriores")
          : vista === "resumo"
            ? t("Resumo do dia")
            : t("Pronto para ajudar");

  // O que o botão fechado mostra: aviso da conta primeiro (é problema agora), depois o convite do passo.
  const proximoDoConvite = proximoPasso(estado?.implantacao ?? null);
  const pergunteDoAviso =
    estado?.avisos && estado.avisos.canais_fora > 0
      ? t("Meu canal de atendimento está desconectado. Me ajuda a resolver?")
      : t("Uma regra de automação falhou. O que aconteceu e como resolvo?");
  const temAviso = Boolean(estado?.avisos && (estado.avisos.canais_fora > 0 || estado.avisos.regras_com_falha > 0));
  const balao: BalaoDoVix | null =
    balaoDeAviso && temAviso && estado?.avisos
      ? {
          tom: "aviso",
          titulo: t("Atenção"),
          texto:
            estado.avisos.canais_fora === 1
              ? t("Um canal de atendimento está desconectado.")
              : estado.avisos.canais_fora > 1
                ? t("{n} canais de atendimento estão desconectados.").replace("{n}", String(estado.avisos.canais_fora))
                : estado.avisos.regras_com_falha === 1
                  ? t("Uma regra de automação falhou nas últimas 24 horas.")
                  : t("{n} regras de automação falharam nas últimas 24 horas.").replace("{n}", String(estado.avisos.regras_com_falha)),
          acao: t("Ver com o Vix"),
          aoAceitar: () => {
            abrirPainel();
            setVista("conversa");
            void enviar(pergunteDoAviso);
          },
          aoDispensar: () => setBalaoDeAviso(false),
        }
      : convite && proximoDoConvite && !missao
        ? {
            tom: "convite",
            titulo: t("Próximo passo"),
            texto: t("Falta pouco para o seu CRM ficar pronto. Agora: {passo}. Te levo até lá?").replace(
              "{passo}",
              noMeioDaFrase(t(ROTULO_CURTO_DO_PASSO[proximoDoConvite])),
            ),
            acao: t("Me leva até lá"),
            aoAceitar: () => {
              setConvite(false);
              irParaOPasso(proximoDoConvite);
            },
            dispensar: t("Depois"),
            aoDispensar: dispensarConvite,
          }
        : balaoDoResumo && resumo && !missao && !pronto
          ? {
              tom: "resumo",
              titulo: `${saudacaoDaHora(new Date(), t)} · ${t("Resumo do dia")}`,
              texto: "",
              numeros: resumo.numeros.slice(0, 3).map((n) => {
                const e = escreverNumero(n, t);
                return { chave: n.chave, valor: e.valor, rotulo: e.rotulo };
              }),
              acao: t("Ver o resumo"),
              aoAceitar: abrirOResumo,
              dispensar: t("Mais tarde"),
              aoDispensar: () => {
                // "Mais tarde" adia para a próxima entrada; o X também (só "Ver o resumo" conta como visto).
                marcarResumo(chaveDoResumoAdiado(orgDaAba()?.orgId), resumo.dia, true);
                setBalaoDoResumo(false);
              },
            }
          : null;
  const implantacaoEmCurso = estado?.implantacao && !estado.implantacao.completa ? estado.implantacao : null;

  return (
    <>
      {/* Sem lançador flutuante (decisão do dono, 21/12/2026): o Vix abre pelo
          "Perguntar ao Vix" do menu (no celular, dentro do "Mais"), pela paleta
          e pelo atalho. Os balões e a faixa de passo feito continuam. */}
      <AvisosDoVix escondido={aberto} balao={balao} faixa={faixa} />

      <DestaqueNaTela
        alvo={alvoDoAnel}
        rotulo={alvoDoAnel?.tipo === "botao" ? alvoDoAnel.texto : t(guia?.nome ?? "")}
        aoTerminar={aoTerminarOAnel}
        semPrazo={Boolean(missao)}
        holofote={Boolean(missao) && !aberto && alvoDoAnel?.tipo === "botao"}
        aoMover={setQuadroDoAlvo}
      />

      {missao && !aberto && estado?.implantacao && (
        <CartaoDeGuia
          implantacao={estado.implantacao}
          passo={missao.passo}
          feito={missao.feito}
          perto={alvoDoAnel?.tipo === "botao" ? quadroDoAlvo : null}
          aoIr={irParaOPasso}
          aoTravar={travei}
          aoSair={() => {
            setMissao(null);
            setGuia(null);
          }}
        />
      )}

      {aberto && (
        <aside
          ref={painel}
          data-testid="vix-painel"
          data-largo={largo ? "sim" : "nao"}
          data-tela-cheia="sim"
          role="dialog"
          aria-modal="true"
          aria-label={t("Assistente")}
          onKeyDown={(e) => {
            // Tela cheia (desenho "opção A"): Esc volta ao CRM e o Tab não sai do Vix.
            if (e.key === "Escape") {
              e.stopPropagation();
              fecharOPainel();
              return;
            }
            if (e.key !== "Tab" || !painel.current) return;
            const focaveis = Array.from(
              painel.current.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
              ),
            ).filter((el) => el.offsetParent !== null || el === document.activeElement);
            if (focaveis.length === 0) return;
            const primeiro = focaveis[0]!;
            const ultimo = focaveis[focaveis.length - 1]!;
            if (e.shiftKey && document.activeElement === primeiro) {
              e.preventDefault();
              ultimo.focus();
            } else if (!e.shiftKey && document.activeElement === ultimo) {
              e.preventDefault();
              primeiro.focus();
            }
          }}
          className="vix-hud vix-hud-painel vix-tela-cheia fixed inset-0 z-50 flex w-full flex-col overflow-hidden bg-background"
        >
          <header className="vix-hud-linha flex items-center gap-1 border-b py-3 pl-4 pr-2">
            <span className="vix-marca vix-hud-cor shrink-0" data-testid="vix-marca" aria-hidden>
              <OrbeDoVix estado={estadoDoOrbe} tamanho={40} variante="marca" corDoArco="var(--vix-marca)" classeDaCor="vix-hud-cor" />
            </span>
            <div className="ml-2 min-w-0 flex-1">
              <p className="vix-hud-nome text-[14px] font-semibold">Vix</p>
              <p className="vix-hud-mono vix-hud-apagado flex items-center gap-1.5 truncate text-[11px]" data-testid="vix-status" aria-live="polite">
                {!enviando && !falando && !ouvindo && <span aria-hidden className="vix-hud-ponto inline-block shrink-0" />}
                <span className="truncate">{statusDoVix}</span>
              </p>
            </div>
            {podeFalar() && (
              <button
                type="button"
                data-testid="vix-resposta-em-voz"
                aria-pressed={respostaEmVoz}
                aria-label={respostaEmVoz ? t("Desligar as respostas em voz") : t("Ligar as respostas em voz")}
                title={respostaEmVoz ? t("O Vix responde em voz. Clique para só texto.") : t("O Vix responde em texto. Clique para ouvir.")}
                onClick={() => escolherResposta(!respostaEmVoz)}
                className={botaoDoCabecalho}
              >
                {respostaEmVoz ? <SpeakerHigh size={17} aria-hidden /> : <SpeakerSlash size={17} aria-hidden />}
              </button>
            )}
            {resumo && !implantacaoEmCurso && (
              <button
                type="button"
                data-testid="vix-abrir-resumo"
                aria-pressed={vista === "resumo"}
                aria-label={t("Resumo do dia")}
                title={t("Resumo do dia")}
                onClick={() => (vista === "resumo" ? setVista("conversa") : abrirOResumo())}
                disabled={enviando}
                className={cn(botaoDoCabecalho, "disabled:opacity-40")}
              >
                <SunHorizon size={17} aria-hidden />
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
              className={cn(botaoDoCabecalho, "disabled:opacity-40")}
            >
              <ClockCounterClockwise size={17} aria-hidden />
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
              <Plus size={17} aria-hidden />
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
              {largo ? <ArrowsInSimple size={17} aria-hidden /> : <ArrowsOutSimple size={17} aria-hidden />}
            </button>
            <button
              type="button"
              aria-label={t("Fechar o assistente")}
              title={t("Voltar ao CRM (Esc)")}
              onClick={fecharOPainel}
              className={cn(botaoDoCabecalho, "lg:ml-2 lg:w-auto lg:gap-2 lg:rounded-md lg:bg-text lg:px-3.5 lg:text-[12.5px] lg:font-semibold lg:text-background")}
            >
              <X size={17} aria-hidden />
              <span aria-hidden className="hidden lg:inline">{t("Voltar ao CRM")}</span>
            </button>
          </header>

          {/* Palco do HUD: cartões da conta à esquerda, o orbe e a conversa no centro, os avisos
              à direita. No celular empilha: cartões em cima e a conversa embaixo, junto do campo. */}
          <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[292px_minmax(0,1fr)_292px] lg:gap-6 lg:px-6 lg:pt-5">
            <div className="flex max-h-[38vh] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto lg:order-1 lg:max-h-none lg:pb-4 lg:[&>*]:rounded-lg lg:[&>*]:border lg:[&>*]:border-border lg:[&>*]:bg-card lg:[&>*]:shadow-sm" data-testid="vix-coluna-conta" aria-label={t("Sua conta")} role="region">

          {painelDoHud?.teste && <CartaoSeuTeste teste={painelDoHud.teste} />}
          {implantacaoEmCurso && vista === "conversa" && (
            <TrilhaDaImplantacao
              implantacao={implantacaoEmCurso}
              aoIr={irParaOPasso}
              aoFazerComigo={fazerComigo}
              aoFazerPraMim={fazerPraMim}
            />
          )}
          <div className="hidden lg:block">
            <CartaoOQuePossoPedir
              aoPedir={(pedido) => {
                setVista("conversa");
                void enviar(pedido);
              }}
            />
          </div>

            </div>
            <div className="flex max-h-[38vh] min-h-0 shrink-0 flex-col gap-3 overflow-y-auto lg:order-3 lg:max-h-none lg:pb-4 lg:[&>*]:rounded-lg lg:[&>*]:border lg:[&>*]:border-border lg:[&>*]:bg-card lg:[&>*]:shadow-sm" data-testid="vix-coluna-avisos" aria-label={t("Avisos")} role="region">
          {painelDoHud?.saude && <CartaoSaude saude={painelDoHud.saude} />}
          {painelDoHud?.agentes && <CartaoAgentes agentes={painelDoHud.agentes} />}
          {estado?.avisos && (
            <AvisosDaConta
              avisos={estado.avisos}
              aoPerguntar={(pergunta) => {
                setVista("conversa");
                void enviar(pergunta);
              }}
            />
          )}
          {painelDoHud?.pedidos && painelDoHud.pedidos.length > 0 && (
            <CartaoUltimosPedidos pedidos={painelDoHud.pedidos} aoAbrir={(id) => void retomarConversa(id)} />
          )}
            </div>

            <section className="flex min-h-0 flex-1 flex-col items-center lg:order-2" aria-label="Vix">
              <div className={cn("flex shrink-0 flex-col items-center", itens.length > 0 || vista !== "conversa" ? "pt-2" : "pt-4 lg:pt-6")}>
                <OrbeDeParticulas
                  estado={estadoDoOrbe}
                  className={cn(
                    "vix-hud-cor block aspect-square",
                    itens.length > 0 || vista !== "conversa"
                      ? "w-16 lg:w-24"
                      : "w-[min(220px,56vw)] lg:w-[clamp(200px,min(36vh,30vw),380px)]",
                  )}
                />
                <p aria-hidden className="vix-hud-mono mt-1 text-[11.5px] font-semibold uppercase tracking-[0.4em] text-[var(--vix-h)]">
                  {statusDoVix}
                </p>
              </div>
              <div className={cn("flex min-h-0 w-full flex-1 flex-col", largo ? "max-w-[860px]" : "max-w-[640px]")}>

          {vista === "resumo" && resumo ? (
            <PainelDoResumo
              resumo={resumo}
              desligado={resumoDesligado}
              aoIr={(href) => {
                setAberto(false);
                setVista("conversa");
                router.push(href);
              }}
              aoPerguntar={(pergunta) => {
                setVista("conversa");
                void enviar(pergunta);
              }}
              aoVoltar={() => setVista("conversa")}
              aoAlternar={alternarResumoDaManha}
            />
          ) : vista === "historico" ? (
            <div className="flex-1 overflow-y-auto px-4 py-4" data-testid="vix-lista-de-conversas">
              <button
                type="button"
                onClick={() => setVista("conversa")}
                className="vix-hud-apagado mb-3 flex min-h-11 items-center gap-1 text-[13px] hover:text-[var(--vix-h)] md:min-h-0"
              >
                <CaretLeft size={14} aria-hidden /> {t("Voltar para a conversa")}
              </button>
              {erroDoHistorico && (
                <p role="alert" className="vix-hud-apagado text-[13px]">
                  {t("Não consegui abrir as conversas agora. Tente de novo em instantes.")}
                </p>
              )}
              {!erroDoHistorico && historico === null && <Onda rotulo={t("Pensando...")} />}
              {!erroDoHistorico && historico !== null && historico.length === 0 && (
                <p className="vix-hud-apagado text-[13px]">{t("Você ainda não tem conversas anteriores.")}</p>
              )}
              <ul className="space-y-1">
                {gruposDoHistorico(historico ?? [], t).map((grupo) => (
                  <li key={grupo.rotulo}>
                    <p className="vix-hud-mono mb-1 mt-3 text-[10.5px] uppercase tracking-[0.1em] text-[var(--vix-h)]">{grupo.rotulo}</p>
                    <ul className="space-y-1">
                      {grupo.conversas.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            disabled={abrindoConversa}
                            onClick={() => void retomarConversa(c.id)}
                            className="flex min-h-11 w-full flex-col items-start border-l border-[var(--vix-linha)] px-3 py-2 text-left hover:border-[var(--vix-h)] hover:bg-[color-mix(in_srgb,var(--vix-h)_8%,transparent)]"
                          >
                            <span className="line-clamp-2 text-[13px] text-[var(--vix-texto)]">{c.titulo?.trim() || t("Conversa sem título")}</span>
                            <span className="vix-hud-apagado text-[11px]">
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
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" data-testid="vix-conversa">
              {itens.length === 0 && pronto && estado?.implantacao?.completa && (
                <ProntoDaImplantacao
                  implantacao={estado.implantacao}
                  empresa={estado.empresa}
                  tecla={tecla}
                  aoVerOFunil={() => {
                    setPronto(false);
                    setAberto(false);
                    router.push("/app/kanban");
                  }}
                  aoIr={irParaOPasso}
                />
              )}
              {itens.length === 0 && procurouConversa && !(pronto && estado?.implantacao?.completa) && (
                <div className="flex flex-col gap-2.5 text-[13.5px]" data-testid="vix-boas-vindas" data-modo={modo}>
                  {modo === "comeco" && (
                    <>
                      <p className="text-center text-[16px] font-medium leading-snug text-[var(--vix-forte)]">
                        {t("Oi! Eu sou o Vix e vou te ajudar a deixar o seu CRM pronto, do zero até atender os seus clientes.")}
                      </p>
                      {estado?.oQueFaz ? (
                        <>
                          <p className="vix-hud-corte-p border border-l-2 border-[var(--vix-linha)] border-l-[var(--vix-h)] bg-[color-mix(in_srgb,var(--vix-h)_6%,transparent)] px-3 py-2 text-[var(--vix-texto)]">
                            {t("Pelo que você contou no cadastro, o seu negócio é: {faz}.").replace("{faz}", estado.oQueFaz)}
                          </p>
                          <p className="text-center font-medium text-[var(--vix-texto)]">{t("Quer que eu monte agora a sua equipe de atendimento?")}</p>
                        </>
                      ) : (
                        <p className="text-center font-medium text-[var(--vix-texto)]">{t("Para começar: o que a sua empresa vende?")}</p>
                      )}
                    </>
                  )}
                  {modo === "retomada" && estado?.implantacao && (
                    <>
                      <p className="text-center text-[16px] font-medium leading-snug text-[var(--vix-forte)]">
                        {t("Oi de novo! Já temos {feitos} de {total} passos prontos.")
                          .replace("{feitos}", String(estado.implantacao.feitos))
                          .replace("{total}", String(estado.implantacao.total))}
                      </p>
                      {proximo && (
                        <p className="text-center text-[var(--vix-texto)]">
                          {t("Agora falta: {passo}. Quer continuar daí?").replace("{passo}", noMeioDaFrase(t(ROTULO_CURTO_DO_PASSO[proximo])))}
                        </p>
                      )}
                    </>
                  )}
                  {modo === "comum" && (
                    <>
                      <p className="text-center text-[15px] font-medium leading-snug text-[var(--vix-forte)]">
                        {t("Oi! Sou o Vix. Pergunte como usar o sistema, peça para eu olhar os dados da sua conta ou me diga o que você quer melhorar.")}
                      </p>
                      <p className="vix-hud-apagado text-center text-[12.5px]">{t("Nunca cole chave, senha ou código aqui: isso é feito pela tela de Credenciais.")}</p>
                    </>
                  )}
                  <div className="mt-1 flex flex-col gap-2" data-testid="vix-atalhos">
                    {atalhos.map((a, i) => (
                      <button
                        key={a.rotulo}
                        type="button"
                        data-testid="vix-atalho"
                        data-principal={i === 0 && modo !== "comum" && a.mensagem ? "sim" : "nao"}
                        disabled={enviando}
                        onClick={() => usarAtalho(a)}
                        className="vix-hud-opcao vix-hud-corte-p flex min-h-11 items-center gap-2 px-3 py-2 text-left text-[13.5px]"
                      >
                        <span className="flex-1">{t(a.rotulo)}</span>
                        <CaretRight size={14} aria-hidden className="shrink-0 opacity-60" />
                      </button>
                    ))}
                  </div>
                  <p className="vix-hud-apagado text-center text-[12.5px]">
                    {podeOuvir() ? t("Você pode escrever ou clicar no microfone e falar.") : t("Você pode escrever aqui embaixo.")}
                  </p>
                  <p className="vix-hud-apagado hidden text-center text-[11.5px] md:block" data-testid="vix-dica-atalho">
                    {t("Dica: {tecla}+J abre e fecha o Vix em qualquer tela.").replace("{tecla}", tecla)}
                  </p>
                </div>
              )}
              {itens.map((item) =>
                item.autor === "usuario" ? (
                  <div key={item.chave} className="flex justify-end">
                    <div data-testid="vix-pergunta" className="vix-hud-fala-pessoa max-w-[88%] px-3.5 py-2 text-[13.5px] leading-relaxed">
                      <p className="whitespace-pre-wrap break-words">{item.texto}</p>
                    </div>
                  </div>
                ) : (
                  <div key={item.chave} className="flex items-start gap-2.5">
                    <span
                      aria-hidden
                      className="mt-1 h-5 w-5 shrink-0 rounded-full"
                      style={{
                        background:
                          "radial-gradient(circle, var(--vix-h) 0 22%, transparent 26%), radial-gradient(circle, transparent 0 46%, color-mix(in srgb, var(--vix-h) 90%, transparent) 48% 54%, transparent 56%)",
                      }}
                    />
                    <div
                      data-testid="vix-resposta"
                      className={cn(
                        "min-w-0 flex-1 border-l border-[var(--vix-linha)] pl-3 text-[13.5px] leading-relaxed text-[var(--vix-texto)]",
                        item.aviso && "border-l-[var(--vix-ambar)]",
                      )}
                    >
                      {item.texto === "" && item.cartoes.length === 0 ? (
                        <span className="vix-hud-mono text-[12px] text-[var(--vix-h)]">
                          <Onda rotulo={andamento ? t(FRASES_DE_ANDAMENTO[andamento]) : t("Pensando...")} />
                        </span>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{item.texto}</p>
                      )}
                      {item.telas.map((tela) => (
                        <Link
                          key={tela.abrir}
                          href={tela.abrir}
                          data-testid="vix-abrir-tela"
                          className="vix-hud-secundario mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold text-[var(--vix-h)]"
                        >
                          {t("Abrir a tela")} {tela.nome}
                          <CaretRight size={12} aria-hidden />
                        </Link>
                      ))}
                      {item.cartoes.map((cartao) => (
                        <CartaoDeAcao
                          key={cartao.id}
                          cartao={cartao}
                          aoMudar={mudarCartao}
                          aoExecutar={(id) => {
                            void enviar(undefined, "texto", id);
                            if (estadoRef.current?.implantacaoPendente) void carregarEstado(false).catch(() => undefined);
                          }}
                        />
                      ))}
                      {item.turnId && item.texto !== "" && !item.aviso && !enviando && <AvaliarResposta key={item.turnId} turnId={item.turnId} />}
                    </div>
                  </div>
                ),
              )}
              <div ref={fim} />
            </div>
          )}

              </div>
            </section>
          </div>

          <footer className="vix-hud-linha border-t bg-[var(--vix-topo)] px-3 pb-3 pt-2.5 lg:border-t-0 lg:bg-transparent lg:pb-5">
            <div className="mx-auto w-full max-w-[680px]">
            {(ouvindo || falando || erroDeVoz) && (
              <div
                className="vix-hud-corte-p mb-2 flex items-center justify-between gap-2 border border-[var(--vix-linha)] bg-[color-mix(in_srgb,var(--vix-h)_8%,transparent)] px-3 py-1.5 text-[12px] text-[var(--vix-h)]"
                data-testid="vix-voz-estado"
              >
                {ouvindo ? (
                  <Onda rotulo={t("Ouvindo... pode falar")} />
                ) : falando ? (
                  <>
                    <Onda rotulo={t("Falando...")} />
                    <button
                      type="button"
                      onClick={pararFala}
                      aria-label={t("Parar de falar")}
                      className="vix-hud-secundario inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-[var(--vix-h)]"
                    >
                      <Stop size={12} weight="fill" aria-hidden /> {t("Parar")}
                    </button>
                  </>
                ) : (
                  <p role="alert" className="text-[var(--vix-texto)]">
                    {erroDeVoz}
                  </p>
                )}
              </div>
            )}
            <div className="vix-hud-campo rounded-sm px-3 pb-2 pt-2.5">
              {(print || erroDoPrint) && (
                <div className="mb-2 flex items-center gap-2" data-testid="vix-print">
                  {print ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- miniatura local (data:), não passa pelo otimizador */}
                      <img src={print.previa} alt={t("Print anexado")} className="h-10 w-auto max-w-[72px] rounded-sm border border-[var(--vix-linha)] object-cover" />
                      <span className="vix-hud-apagado flex-1 text-[12px]">{t("O print vai junto da próxima pergunta.")}</span>
                      <button
                        type="button"
                        onClick={() => setPrint(null)}
                        className="vix-hud-apagado inline-flex min-h-8 items-center gap-1 text-[12px] hover:text-[var(--vix-texto)]"
                        aria-label={t("Tirar o print")}
                      >
                        <X size={13} aria-hidden /> {t("Tirar")}
                      </button>
                    </>
                  ) : (
                    <p role="alert" className="flex-1 text-[12px] text-[var(--vix-erro)]">
                      {t("Não consegui ler essa imagem. Mande um print em PNG ou JPG.")}
                    </p>
                  )}
                </div>
              )}
              <textarea
                ref={campo}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onPaste={(e) => {
                  // Colou um print (Ctrl+V depois do PrtSc): vira o print da pergunta.
                  const arquivo = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
                  if (arquivo) {
                    e.preventDefault();
                    receberPrint(arquivo);
                  }
                }}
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
                className="block max-h-28 min-h-[22px] w-full resize-none bg-transparent text-[14px] text-[var(--vix-texto)] outline-hidden"
              />
              <div className="mt-1.5 flex items-center gap-1.5">
                {destinoAtual ? (
                  <p
                    className="vix-hud-mono inline-flex min-w-0 items-center gap-1 rounded-sm bg-[color-mix(in_srgb,var(--vix-h)_8%,transparent)] px-2 py-0.5 text-[10.5px] text-[var(--vix-apagado)]"
                    data-testid="vix-tela-atual"
                  >
                    <MapPin size={11} aria-hidden className="shrink-0" />
                    <span className="truncate">
                      {t("Você está em:")} <span className="font-semibold text-[var(--vix-h)]">{t(destinoAtual.label)}</span>
                    </span>
                  </p>
                ) : null}
                <span className="flex-1" />
                {podeOuvir() && (
                  <button
                    type="button"
                    data-testid="vix-microfone"
                    aria-pressed={ouvindo}
                    onClick={() => falarMicrofone()}
                    disabled={enviando}
                    className={cn(botaoDoCabecalho, "rounded-full md:h-9 md:w-9", "disabled:opacity-40")}
                    aria-label={ouvindo ? t("Parar de ouvir") : t("Ditar mensagem")}
                    title={ouvindo ? t("Parar de ouvir") : t("Ditar mensagem")}
                  >
                    <Microphone size={17} aria-hidden />
                  </button>
                )}
                {enviando ? (
                  <button
                    type="button"
                    data-testid="vix-parar"
                    onClick={pararResposta}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--vix-erro)] px-3 text-[12.5px] font-semibold text-[var(--vix-fundo)] md:h-9"
                    aria-label={t("Parar a resposta")}
                  >
                    <Stop size={13} weight="fill" aria-hidden /> {t("Parar")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void enviar()}
                    disabled={texto.trim() === "" && !print}
                    className="vix-hud-primario flex h-11 w-11 shrink-0 items-center justify-center rounded-full md:h-9 md:w-9"
                    aria-label={t("Enviar")}
                  >
                    <ArrowUp size={17} weight="bold" aria-hidden />
                  </button>
                )}
              </div>
            </div>
            {/* Celular (protótipo mobile-novo, folha 8): a frase que diz o limite do Vix, embaixo do campo.
                No desktop o limite já está nos cartões do HUD; aqui não muda nada lá. */}
            <p className="vix-hud-apagado mt-2 text-center text-[12px] leading-snug lg:hidden" data-testid="vix-limite-celular">
              {t("O Vix cria e ajusta configurações aqui dentro. Ele não manda mensagem ao cliente.")}
            </p>
            <div className="vix-hud-apagado mt-2 hidden items-center justify-center gap-[18px] text-[11.5px] lg:flex" data-testid="vix-rodape-atalhos">
              <input
                ref={seletorDoPrint}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-hidden
                tabIndex={-1}
                onChange={(e) => {
                  receberPrint(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button type="button" onClick={() => seletorDoPrint.current?.click()} className="inline-flex items-center gap-1.5 hover:text-[var(--vix-h)]">
                <ImageIcon size={13} aria-hidden /> {t("Mandar um print")}
              </button>
              <button type="button" onClick={pedirDiagnostico} disabled={enviando} className="inline-flex items-center gap-1.5 hover:text-[var(--vix-h)] disabled:opacity-50">
                <Stethoscope size={13} aria-hidden /> {t("Diagnóstico completo")}
              </button>
              <Link href="/app/ajuda" onClick={fecharOPainel} className="inline-flex items-center gap-1.5 hover:text-[var(--vix-h)]">
                <BookOpen size={13} aria-hidden /> {t("Central de ajuda")}
              </Link>
              <button type="button" onClick={fecharOPainel} className="inline-flex items-center gap-1.5 hover:text-[var(--vix-h)]">
                <kbd className="vix-hud-mono rounded-[4px] border border-[var(--vix-linha)] px-1 text-[10.5px]">Esc</kbd>
                {t("fecha")}
              </button>
            </div>
            </div>
          </footer>
        </aside>
      )}
    </>
  );
}

/** As conversas anteriores agrupadas por dia: Hoje, Ontem, Esta semana, Mais antigas. */
export function gruposDoHistorico(
  conversas: ConversaDaLista[],
  t: (s: string) => string,
  agora: Date = new Date(),
): { rotulo: string; conversas: ConversaDaLista[] }[] {
  const inicioDoDia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const DIA = 24 * 60 * 60 * 1000;
  const grupos: { rotulo: string; conversas: ConversaDaLista[] }[] = [];
  for (const c of conversas) {
    const quando = new Date(c.updated_at).getTime();
    const rotulo =
      quando >= inicioDoDia ? t("Hoje") : quando >= inicioDoDia - DIA ? t("Ontem") : quando >= inicioDoDia - 6 * DIA ? t("Esta semana") : t("Mais antigas");
    const g = grupos.find((x) => x.rotulo === rotulo);
    if (g) g.conversas.push(c);
    else grupos.push({ rotulo, conversas: [c] });
  }
  return grupos;
}
