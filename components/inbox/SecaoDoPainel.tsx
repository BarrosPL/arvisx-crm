"use client";

/**
 * UMA SEÇÃO RECOLHÍVEL DO PAINEL DO CONTATO — o `sideSec` do protótipo aprovado
 * (docs/arvisx/prototipo/frontend-novo, `app.js` › `sideSec`, CSS `.side__sec`,
 * `.side__h`, `.side__toggle`, `.side__body`).
 *
 * O painel deixou de ter abas: é uma pilha de seções, cada uma com a seta, o
 * título (13 px, tom secundário) e, à direita, a ação da seção ("Ver contato",
 * "Marcar"…). Clicar no título recolhe ou abre SÓ aquela seção.
 *
 * ─── O corpo recolhido continua montado ───────────────────────────────────
 *
 * Recolher usa o atributo `hidden` no corpo, não desmonta: um rascunho de
 * anotação, o desfecho de demanda pela metade ou a leitura de um bloco não
 * podem se perder porque a pessoa fechou a seção para ganhar espaço.
 *
 * ─── Seção sem conteúdo não desenha o cabeçalho ───────────────────────────
 *
 * Vários blocos se auto-ocultam (`return null`) quando não há o que mostrar —
 * follow-up sem fluxo, roteiro desligado, anúncio inexistente. Embrulhados aqui,
 * deixariam um título solto sobre o nada. O `:has(> [data-corpo]:empty)` some
 * com a seção inteira nesse caso, sem precisar saber de antemão se o filho vai
 * desenhar.
 *
 * ─── Aberta/fechada é lembrado por navegador ──────────────────────────────
 *
 * É conveniência de tela, como o painel recolhido (`inbox_painel_recolhido`):
 * fica no `localStorage` do navegador, lido DEPOIS da montagem (o primeiro
 * paint é sempre "tudo aberto", igual ao do servidor, sem erro de hidratação).
 * Sem o provedor (um bloco renderizado sozinho num teste, por exemplo), a seção
 * guarda o próprio estado e nada é gravado.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { CaretDown } from "@/lib/ui/icons";
import { useTelaDeCelular } from "@/lib/ui/tela-larga";
import { cn } from "@/lib/utils";

/**
 * NA FICHA DO CELULAR (protótipo `mobile-novo`, `#/conversas/c/{id}/contato`)
 * só as seções do dia a dia nascem abertas — Contato, Tags da conversa, Lead em
 * destaque, Demandas abertas, Tarefas e Agenda —; as outras nascem recolhidas e
 * abrem com um toque. A escolha feita no celular vale até fechar a ficha: não
 * grava por cima da memória do computador (`CHAVE_DAS_SECOES_FECHADAS`).
 */
export const SECOES_ABERTAS_NO_CELULAR: ReadonlySet<string> = new Set([
  "contato",
  "tags-da-conversa",
  "lead-em-destaque",
  "demandas",
  "tarefas",
  "agenda",
]);

/** Onde o navegador guarda as seções que a pessoa fechou. */
export const CHAVE_DAS_SECOES_FECHADAS = "inbox_secoes_fechadas";

interface EstadoDasSecoes {
  fechada: (id: string) => boolean;
  alternar: (id: string) => void;
}

const ContextoDasSecoes = createContext<EstadoDasSecoes | null>(null);

function lerFechadas(): string[] {
  try {
    const bruto = window.localStorage.getItem(CHAVE_DAS_SECOES_FECHADAS);
    const lido: unknown = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lido) ? lido.filter((v): v is string => typeof v === "string") : [];
  } catch {
    // Navegador privado, armazenamento bloqueado ou valor torto: tudo aberto.
    return [];
  }
}

/** Provedor do painel: uma memória só para todas as seções. */
export function SecoesDoPainelProvider({ children }: { children: ReactNode }) {
  const [fechadas, setFechadas] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const lidas = lerFechadas();
    // Leitura de armazenamento do navegador: só existe depois da montagem.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (lidas.length > 0) setFechadas(new Set(lidas));
  }, []);

  const alternar = useCallback((id: string) => {
    setFechadas((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      try {
        window.localStorage.setItem(CHAVE_DAS_SECOES_FECHADAS, JSON.stringify([...proximo]));
      } catch {
        // Sem armazenamento a escolha vale até recarregar — e só.
      }
      return proximo;
    });
  }, []);

  const valor = useMemo<EstadoDasSecoes>(
    () => ({ fechada: (id) => fechadas.has(id), alternar }),
    [fechadas, alternar],
  );

  return <ContextoDasSecoes.Provider value={valor}>{children}</ContextoDasSecoes.Provider>;
}

interface Props {
  /** Id estável da seção (o que fica lembrado como aberto/fechado). */
  id: string;
  /** O título, já traduzido. */
  titulo: ReactNode;
  /** A ação à direita do título (botão ou link pequeno). */
  acao?: ReactNode;
  /** `data-testid` da seção — os blocos mantêm o que já tinham. */
  testId?: string;
  className?: string;
  children: ReactNode;
}

export function SecaoDoPainel({ id, titulo, acao, testId, className, children }: Props) {
  const contexto = useContext(ContextoDasSecoes);
  const [fechadaLocal, setFechadaLocal] = useState(false);
  const celular = useTelaDeCelular();
  const [abertaNoCelular, setAbertaNoCelular] = useState(false);
  const recolhidaNoCelular = celular && !SECOES_ABERTAS_NO_CELULAR.has(id);
  const fechada = recolhidaNoCelular
    ? !abertaNoCelular
    : contexto
      ? contexto.fechada(id)
      : fechadaLocal;
  const alternar = () =>
    recolhidaNoCelular
      ? setAbertaNoCelular((v) => !v)
      : contexto
        ? contexto.alternar(id)
        : setFechadaLocal((v) => !v);
  const idDoCorpo = `${useId()}-corpo`;

  return (
    <section
      data-testid={testId}
      data-secao={id}
      data-estado={fechada ? "fechada" : "aberta"}
      className={cn(
        "grid min-w-0 gap-3 border-b border-border px-5 py-4",
        "[&:has(>[data-corpo]:empty)]:hidden",
        className,
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 className="min-w-0 font-sans text-[13px] leading-none font-medium text-text-muted">
          <button
            type="button"
            aria-expanded={!fechada}
            aria-controls={idDoCorpo}
            onClick={alternar}
            data-secao-botao={id}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-6"
          >
            <CaretDown
              size={14}
              aria-hidden
              className={cn(
                "shrink-0 transition-transform duration-150 motion-reduce:transition-none",
                fechada && "-rotate-90",
              )}
            />
            <span className="min-w-0">{titulo}</span>
          </button>
        </h2>
        {acao ? <div className="flex shrink-0 items-center gap-1">{acao}</div> : null}
      </div>
      <div id={idDoCorpo} data-corpo="" hidden={fechada} className="grid min-w-0 gap-2.5 text-[13px]">
        {children}
      </div>
    </section>
  );
}
