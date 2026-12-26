"use client";

import { useEffect, useState } from "react";

/**
 * O iPhone da hero com a conversa de WhatsApp animada (landing aprovada em
 * 26/12/2026, `hero_nova.py` do protótipo): duas cenas, Venda e Suporte, que se
 * revezam. A IA "digita", a mensagem entra, o cartão do funil acende a etapa e,
 * no fim, aparece o aviso. Os botões trocam de cena.
 *
 * Os textos chegam traduzidos da página (servidor). A marcação é a mesma do
 * protótipo: todas as mensagens ficam no DOM e só as da cena atual ganham `on`.
 * Com `prefers-reduced-motion: reduce` nada se move: a cena aparece pronta e só
 * troca pelos botões.
 */

export interface MensagemDoFone {
  tipo: "lead" | "ia" | "prop";
  texto: string;
  valor?: string;
  /** Índice da etapa do cartão que acende com a mensagem. */
  etapa?: number;
}

export interface CenaDoFone {
  rotulo: string;
  cartao: { titulo: string; negocio: string; valor: string };
  etapas: string[];
  rodape: { antes: string; destaque: string; depois: string };
  toast: { titulo: string; texto: string };
  mensagens: MensagemDoFone[];
  etapaFinal?: number;
}

export interface TextosDoFone {
  rotulo: string;
  contato: string;
  iniciais: string;
  online: string;
  agente: string;
  propostaEnviada: string;
  mensagem: string;
}

interface Estado {
  cena: number;
  visiveis: number;
  digitando: boolean;
  etapa: number;
  toast: boolean;
}

const INICIO: Estado = { cena: 0, visiveis: 0, digitando: false, etapa: 0, toast: false };

/** O estado final de uma cena: todas as mensagens, a última etapa e o aviso. */
function cenaPronta(cenas: CenaDoFone[], c: number): Estado {
  const cena = cenas[c]!;
  const etapas = cena.mensagens.flatMap((m) => (m.etapa === undefined ? [] : [m.etapa]));
  const etapa = cena.etapaFinal ?? etapas[etapas.length - 1] ?? 0;
  return { cena: c, visiveis: cena.mensagens.length, digitando: false, etapa, toast: true };
}

export function HeroWhatsApp({ cenas, textos }: { cenas: CenaDoFone[]; textos: TextosDoFone }) {
  const [estado, setEstado] = useState<Estado>(INICIO);
  // Cada clique num botão é um pedido novo: reinicia o ciclo a partir daquela cena.
  const [pedido, setPedido] = useState({ cena: 0, n: 0 });

  useEffect(() => {
    const quieto =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (quieto) {
      const id = window.setTimeout(() => setEstado(cenaPronta(cenas, pedido.cena)), 0);
      return () => window.clearTimeout(id);
    }
    let cancelado = false;
    const relogios = new Set<number>();
    // Espera `ms`; devolve true quando o ciclo foi cancelado (clique ou saída da página).
    const espera = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => {
          relogios.delete(id);
          resolve(cancelado);
        }, ms);
        relogios.add(id);
      });

    const tocar = async (c: number): Promise<boolean> => {
      const cena = cenas[c]!;
      setEstado({ cena: c, visiveis: 0, digitando: false, etapa: 0, toast: false });
      if (await espera(800)) return true;
      for (let i = 0; i < cena.mensagens.length; i++) {
        const m = cena.mensagens[i]!;
        const daIa = m.tipo !== "lead";
        if (daIa) {
          setEstado((e) => ({ ...e, digitando: true }));
          if (await espera(900)) return true;
        }
        setEstado((e) => ({
          ...e,
          digitando: false,
          visiveis: i + 1,
          etapa: m.etapa ?? e.etapa,
        }));
        if (await espera(daIa ? 1500 : 1100)) return true;
      }
      setEstado((e) => ({ ...e, etapa: cena.etapaFinal ?? e.etapa, toast: true }));
      return espera(3800);
    };

    void (async () => {
      let atual = pedido.cena;
      for (;;) {
        if (await tocar(atual)) return;
        atual = (atual + 1) % cenas.length;
      }
    })();

    return () => {
      cancelado = true;
      relogios.forEach((id) => window.clearTimeout(id));
    };
  }, [cenas, pedido]);

  return (
    <div className="hz-palco" aria-label={textos.rotulo}>
      <div className="hz-brilho" />
      <div className="hz-fone">
        <div className="hz-tela">
          <div className="hz-status">
            <span>9:41</span>
            <span className="hz-ilha" />
            <span className="hz-sinal">
              <i />
              <i />
              <i />
              <b />
            </span>
          </div>
          <div className="hz-topo">
            <span className="hz-volta">‹</span>
            <span className="hz-av">{textos.iniciais}</span>
            <div className="hz-nome">
              <b>{textos.contato}</b>
              <small>{textos.online}</small>
            </div>
            <svg viewBox="0 0 24 24" className="hz-ico" aria-hidden="true">
              <path
                d="M15 10l5-3v10l-5-3M3 7h12v10H3z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
            <svg viewBox="0 0 24 24" className="hz-ico" aria-hidden="true">
              <path
                d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 013 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"
                fill="currentColor"
              />
            </svg>
          </div>
          <div className="hz-chat">
            <div className="hz-trilho">
              {cenas.map((cena, c) =>
                cena.mensagens.map((m, i) => {
                  const on = c === estado.cena && i < estado.visiveis ? " on" : "";
                  if (m.tipo === "prop") {
                    return (
                      <div key={`${c}-${i}`} className={`hz-msg hz-ia hz-prop${on}`} data-c={c}>
                        <div>
                          <small>📄 {m.texto}</small>
                          <b>{m.valor}</b>
                          <span>{textos.propostaEnviada}</span>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={`${c}-${i}`} className={`hz-msg hz-${m.tipo}${on}`} data-c={c}>
                      <div>
                        {m.tipo === "ia" ? <b className="hz-rot">{textos.agente}</b> : null}
                        {m.texto}
                        <em className="hz-h">
                          10:{20 + i}
                          {m.tipo === "ia" ? " ✓✓" : ""}
                        </em>
                      </div>
                    </div>
                  );
                }),
              )}
              <div className={`hz-msg hz-ia hz-dig${estado.digitando ? " on" : ""}`}>
                <div>
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            </div>
          </div>
          <div className="hz-entrada">
            <span>{textos.mensagem}</span>
            <i>🎙</i>
          </div>
        </div>
      </div>
      {cenas.map((cena, c) => (
        <div key={cena.rotulo} className={`hz-cartao${c === estado.cena ? " vis" : ""}`} data-c={c}>
          <span className="hz-tag">{cena.rotulo}</span>
          <small>{cena.cartao.titulo}</small>
          <b>{cena.cartao.negocio}</b>
          <strong>{cena.cartao.valor}</strong>
          <ol className="hz-etapas">
            {cena.etapas.map((etapa, k) => {
              const atual = c === estado.cena;
              const classe = [atual && k <= estado.etapa ? "feito" : "", atual && k === estado.etapa ? "atual" : ""]
                .filter(Boolean)
                .join(" ");
              return (
                <li key={etapa} className={classe || undefined}>
                  <i />
                  {etapa}
                </li>
              );
            })}
          </ol>
          <p className="hz-tempo">
            {cena.rodape.antes}
            <b>{cena.rodape.destaque}</b>
            {cena.rodape.depois}
          </p>
        </div>
      ))}
      {cenas.map((cena, c) => (
        <div key={cena.rotulo} className={`hz-toast${c === estado.cena && estado.toast ? " on" : ""}`} data-c={c}>
          <span>✓</span>
          <div>
            <b>{cena.toast.titulo}</b>
            <small>{cena.toast.texto}</small>
          </div>
        </div>
      ))}
      <div className="hz-cenas">
        {cenas.map((cena, c) => (
          <button
            key={cena.rotulo}
            type="button"
            className={c === estado.cena ? "on" : undefined}
            aria-pressed={c === estado.cena}
            onClick={() => setPedido((p) => ({ cena: c, n: p.n + 1 }))}
          >
            {cena.rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}
