"use client";

/**
 * O RESUMO DO DIA no painel do Vix (protótipo aprovado em 07/12/2026, cena 7):
 * os números do papel da pessoa, cada um leva à tela que o mostra, e UMA
 * sugestão de por onde começar. Os dados vêm de `/api/v1/assistente/resumo`
 * (`lib/assistente/resumo-do-dia.ts`); aqui só se monta o texto, com `t()` em
 * cada literal.
 */
import type { FocoDoResumo, NumeroDoResumo, ResumoDoDia } from "@/lib/assistente/resumo-do-dia";
import { useT } from "@/hooks/i18n/useT";
import { formatCents } from "@/lib/money";
import { ArrowRight, CaretLeft, CaretRight, ChatCircleText, SunHorizon } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

type Traduzir = (texto: string) => string;

/** "18 min", "2 h", "3 dias": o tempo de espera do jeito que se fala. */
export function tempoDeEspera(minutos: number, t: Traduzir): string {
  if (minutos < 90) return t("{n} min").replace("{n}", String(Math.max(1, minutos)));
  const horas = Math.round(minutos / 60);
  if (horas < 48) return t("{n} h").replace("{n}", String(horas));
  return t("{n} dias").replace("{n}", String(Math.round(horas / 24)));
}

/** Bom dia / boa tarde / boa noite pela hora de quem está olhando. */
export function saudacaoDaHora(agora: Date, t: Traduzir): string {
  const h = agora.getHours();
  return h < 12 ? t("Bom dia") : h < 18 ? t("Boa tarde") : t("Boa noite");
}

export interface NumeroEscrito {
  valor: string;
  rotulo: string;
  apoio: string | null;
}

export function escreverNumero(n: NumeroDoResumo, t: Traduzir): NumeroEscrito {
  const dinheiro = (c: number, moeda?: string) => formatCents(c, moeda ?? "BRL");
  const emJogo = n.apoio?.tipo === "centavos" ? t("{valor} em jogo").replace("{valor}", dinheiro(n.apoio.valor, n.apoio.moeda)) : null;
  switch (n.chave) {
    case "fila":
      return {
        valor: String(n.valor),
        rotulo: t("esperando resposta"),
        apoio: n.apoio?.tipo === "minutos" ? t("a mais antiga: {tempo}").replace("{tempo}", tempoDeEspera(n.apoio.valor, t)) : null,
      };
    case "parados":
      return { valor: String(n.valor), rotulo: t("negócios parados há mais de 7 dias"), apoio: emJogo };
    case "meus_parados":
      return { valor: String(n.valor), rotulo: t("meus negócios parados"), apoio: emJogo };
    case "fechado_semana": {
      const p = n.apoio?.tipo === "percentual" ? n.apoio.valor : null;
      return {
        valor: dinheiro(n.valor, n.moeda),
        rotulo: t("fechado na semana"),
        apoio: p === null ? null : t("{p}% sobre a semana passada").replace("{p}", `${p > 0 ? "+" : ""}${p}`),
      };
    }
    case "tarefas_atrasadas":
      return { valor: String(n.valor), rotulo: t("tarefas atrasadas"), apoio: null };
    case "atendentes_online":
      return { valor: String(n.valor), rotulo: t("atendentes disponíveis agora"), apoio: null };
    case "minhas_conversas":
      return {
        valor: String(n.valor),
        rotulo: t("minhas conversas abertas"),
        apoio: n.apoio?.valor ? t("{n} esperando você").replace("{n}", String(n.apoio.valor)) : null,
      };
    case "tarefas_hoje":
      return {
        valor: String(n.valor),
        rotulo: t("tarefas para hoje"),
        apoio: n.apoio?.valor
          ? (n.apoio.valor === 1 ? t("1 atrasada") : t("{n} atrasadas")).replace("{n}", String(n.apoio.valor))
          : null,
      };
  }
}

export function escreverFoco(f: FocoDoResumo, t: Traduzir): { texto: string; botao: string } {
  switch (f.tipo) {
    case "conversa_esperando":
      return {
        texto: (f.nome ? t("{nome} está esperando você há {tempo}.") : t("Um cliente está esperando você há {tempo}."))
          .replace("{nome}", f.nome)
          .replace("{tempo}", tempoDeEspera(f.minutos, t)),
        botao: t("Abrir a conversa"),
      };
    case "conversa_sem_dono":
      return {
        texto: (f.nome
          ? t("Uma conversa está sem responsável há {tempo} ({nome}).")
          : t("Uma conversa está sem responsável há {tempo}.")
        )
          .replace("{tempo}", tempoDeEspera(f.minutos, t))
          .replace("{nome}", f.nome),
        botao: t("Ver a conversa sem dono"),
      };
    case "negocio_parado": {
      const base = t("Comece pelos negócios parados: {titulo} está em {stage} há {dias} dias.")
        .replace("{titulo}", f.titulo || t("um negócio"))
        .replace("{stage}", f.etapa || t("uma etapa"))
        .replace("{dias}", String(f.dias));
      return {
        texto: f.centavos ? `${base} ${t("Valor: {valor}.").replace("{valor}", formatCents(f.centavos, f.moeda))}` : base,
        botao: t("Abrir o negócio"),
      };
    }
    case "tarefa_atrasada":
      return { texto: t("Você tem uma tarefa atrasada: {titulo}.").replace("{titulo}", f.titulo), botao: t("Ver as tarefas") };
  }
}

export function PainelDoResumo({
  resumo,
  desligado,
  aoIr,
  aoPerguntar,
  aoVoltar,
  aoAlternar,
}: {
  resumo: ResumoDoDia;
  /** O balão da manhã está desligado neste navegador. */
  desligado: boolean;
  aoIr: (href: string) => void;
  aoPerguntar: (pergunta: string) => void;
  aoVoltar: () => void;
  aoAlternar: () => void;
}) {
  const t = useT();
  const foco = resumo.foco ? escreverFoco(resumo.foco, t) : null;
  const perguntas =
    resumo.papel === "atendente"
      ? [t("O que preciso responder primeiro?"), t("Quais retornos eu marquei para hoje?")]
      : [t("O que aconteceu desde ontem?"), t("Como foi a semana comparada à passada?")];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4" data-testid="vix-resumo" data-papel={resumo.papel}>
      <button
        type="button"
        onClick={aoVoltar}
        className="vix-hud-apagado mb-3 flex min-h-11 items-center gap-1 text-[13px] hover:text-[var(--vix-h)] md:min-h-0"
      >
        <CaretLeft size={14} aria-hidden /> {t("Voltar para a conversa")}
      </button>
      <p className="vix-hud-mono vix-hud-apagado mb-3 flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em]">
        <SunHorizon size={13} aria-hidden />
        {saudacaoDaHora(new Date(), t)} · {t("Resumo do dia")}
      </p>

      <ul className="grid grid-cols-2 gap-2" data-testid="vix-resumo-numeros">
        {resumo.numeros.map((n) => {
          const e = escreverNumero(n, t);
          return (
            <li key={n.chave} data-chave={n.chave} data-alerta={n.alerta ? "sim" : "nao"}>
              <button
                type="button"
                onClick={() => aoIr(n.href)}
                className={cn(
                  "vix-hud-opcao vix-hud-corte-p flex h-full w-full flex-col items-start gap-0.5 px-3 py-2.5 text-left",
                  n.alerta && "border-l-2 border-l-[var(--vix-ambar)]",
                )}
              >
                <b className="text-[19px] font-semibold leading-tight text-[var(--vix-forte)]">{e.valor}</b>
                <span className="text-[12px] leading-snug text-[var(--vix-texto)]">{e.rotulo}</span>
                {e.apoio && (
                  <em className={cn("text-[11.5px] not-italic", n.alerta ? "text-[var(--vix-ambar)]" : "vix-hud-apagado")}>{e.apoio}</em>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div
        className="mt-3 flex flex-col gap-2 rounded-sm border border-[var(--vix-linha)] bg-[var(--vix-topo)] px-3 py-3"
        data-testid="vix-resumo-foco"
      >
        <span className="vix-hud-mono vix-hud-apagado text-[10.5px] uppercase tracking-[0.1em]">{t("Por onde começar")}</span>
        {foco && resumo.foco ? (
          <>
            <p className="text-[13.5px] leading-relaxed text-[var(--vix-forte)]">{foco.texto}</p>
            <div>
              <button
                type="button"
                onClick={() => resumo.foco && aoIr(resumo.foco.href)}
                className="vix-hud-primario inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold"
              >
                <ArrowRight size={13} aria-hidden />
                {foco.botao}
              </button>
            </div>
          </>
        ) : (
          <p className="text-[13.5px] leading-relaxed text-[var(--vix-texto)]">{t("Nada urgente agora. Bom trabalho!")}</p>
        )}
      </div>

      <p className="vix-hud-mono vix-hud-apagado mb-2 mt-4 text-[10.5px] uppercase tracking-[0.1em]">{t("Ou pergunte")}</p>
      <div className="flex flex-col gap-2">
        {perguntas.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => aoPerguntar(p)}
            className="vix-hud-opcao vix-hud-corte-p flex min-h-11 items-center gap-2 px-3 py-2 text-left text-[13.5px]"
          >
            <ChatCircleText size={15} aria-hidden className="shrink-0" />
            <span className="flex-1">{p}</span>
            <CaretRight size={14} aria-hidden className="shrink-0 opacity-60" />
          </button>
        ))}
      </div>

      <button
        type="button"
        data-testid="vix-resumo-alternar"
        onClick={aoAlternar}
        className="vix-hud-apagado mt-4 min-h-11 w-full text-center text-[12px] underline-offset-2 hover:underline md:min-h-0"
      >
        {desligado ? t("Voltar a mostrar o resumo de manhã") : t("Não mostrar o resumo de manhã")}
      </button>
    </div>
  );
}
