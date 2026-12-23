"use client";

import { useEffect } from "react";

/**
 * O comportamento da landing (`app/page.tsx`), igual aos <script> dos protótipos
 * aprovados (docs/arvisx/prototipo/landing/novo-modelo-v3-claro.html e, desde
 * 22/12/2026, docs/arvisx/prototipo/landing-v2/assets/v2.js e setor.js):
 *
 *  1. as capturas fora da hero e do carrossel entram ao aparecer na tela;
 *  2. o carrossel "Veja o seu novo CRM em ação" (abas, setas, pontos, teclado,
 *     arrastar e avanço sozinho a cada 7 s enquanto está visível); o link
 *     `#chamadas` (menu e rodapé) abre a aba das chamadas, que é um slide;
 *  3. a lista de chamadas (voz, vídeo, Cold Call), no slide das chamadas, que
 *     troca a captura a cada 6,5 s, com a barra de progresso, até alguém clicar;
 *  4. a navbar flutuante: menu do celular, fundo ao rolar e barra de leitura
 *     (o mesmo comportamento do arvisx.com.br);
 *  5. a chave Mensal | Anual dos planos (`data-ciclo-ativo` em #plano);
 *  6. "Um CRM que se adapta ao seu setor": o funil reescreve as etapas, o
 *     cartão ganha campos e o "Modelo aplicado" acende, em loop, só depois de a
 *     seção aparecer. A marcação já vem no estado final do primeiro modelo.
 *
 * A marcação vem pronta do servidor; este componente só liga os ouvintes, e
 * nada some se o JavaScript não carregar (as capturas só ganham a classe que
 * as esconde para a entrada depois que o observador existe). Com
 * `prefers-reduced-motion: reduce` nada avança sozinho e a rolagem não anima.
 */
export function InteracoesDaLanding() {
  useEffect(() => {
    const limpar: Array<() => void> = [];
    const quieto =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const temObservador = "IntersectionObserver" in window;

    // 1. capturas que entram ao aparecer
    if (temObservador) {
      const io = new IntersectionObserver(
        (es) => {
          for (const e of es) {
            if (e.isIntersecting) {
              e.target.classList.add("in");
              io.unobserve(e.target);
            }
          }
        },
        { threshold: 0.12 },
      );
      document.querySelectorAll(".lp .janela").forEach((f) => {
        if (f.closest(".hero") || f.closest(".slide")) return;
        f.classList.add("pre");
        io.observe(f);
      });
      limpar.push(() => io.disconnect());
    }

    // 2. carrossel
    const track = document.getElementById("car-track");
    if (track) {
      const slides = Array.from(track.querySelectorAll<HTMLElement>(".slide"));
      const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".lp .car-tabs button"));
      const dots = Array.from(document.querySelectorAll<HTMLElement>(".lp .car-dots i"));
      let atual = 0;
      let parado = false;
      let visivel = false;
      const marcar = (i: number) => {
        atual = i;
        slides.forEach((s, k) => s.classList.toggle("on", k === i));
        tabs.forEach((t, k) => t.setAttribute("aria-selected", k === i ? "true" : "false"));
        dots.forEach((d, k) => d.classList.toggle("on", k === i));
        const t = tabs[i];
        const barra = t?.parentElement;
        if (t && barra?.scrollTo) barra.scrollTo({ left: t.offsetLeft - 16, behavior: "smooth" });
      };
      const ir = (i: number) => {
        const n = (i + slides.length) % slides.length;
        const s = slides[n];
        if (!s) return;
        track.scrollTo({
          left: s.offsetLeft - (track.clientWidth - s.offsetWidth) / 2,
          behavior: quieto ? "auto" : "smooth",
        });
        marcar(n);
      };
      let raf = 0;
      const aoRolar = () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const c = track.scrollLeft + track.clientWidth / 2;
          let melhor = 0;
          let d = Number.POSITIVE_INFINITY;
          slides.forEach((s, k) => {
            const m = Math.abs(s.offsetLeft + s.offsetWidth / 2 - c);
            if (m < d) {
              d = m;
              melhor = k;
            }
          });
          if (melhor !== atual) marcar(melhor);
        });
      };
      const parar = () => {
        parado = true;
      };
      const anterior = () => {
        parar();
        ir(atual - 1);
      };
      const proxima = () => {
        parar();
        ir(atual + 1);
      };
      const aoTeclar = (e: KeyboardEvent) => {
        if (e.key === "ArrowRight") {
          parar();
          ir(atual + 1);
          e.preventDefault();
        }
        if (e.key === "ArrowLeft") {
          parar();
          ir(atual - 1);
          e.preventDefault();
        }
      };
      const prev = document.getElementById("car-prev");
      const next = document.getElementById("car-next");
      track.addEventListener("scroll", aoRolar, { passive: true });
      prev?.addEventListener("click", anterior);
      next?.addEventListener("click", proxima);
      track.addEventListener("keydown", aoTeclar);
      const porAba = tabs.map((t) => {
        const f = () => {
          parar();
          ir(Number(t.getAttribute("data-i")));
        };
        t.addEventListener("click", f);
        return () => t.removeEventListener("click", f);
      });
      const eventosDeMao = ["pointerdown", "wheel", "touchstart"] as const;
      eventosDeMao.forEach((ev) => track.addEventListener(ev, parar, { passive: true }));
      marcar(0);
      // `#chamadas` é o último slide: o link do menu e do rodapé abre a aba certa.
      const abrirChamadas = () => {
        if (window.location.hash !== "#chamadas") return;
        parar();
        ir(slides.length - 1);
        document.getElementById("por-dentro")?.scrollIntoView({ block: "start" });
      };
      window.addEventListener("hashchange", abrirChamadas);
      const primeiraAbertura = window.setTimeout(abrirChamadas, 50);
      let io: IntersectionObserver | null = null;
      if (temObservador) {
        io = new IntersectionObserver(
          (es) => {
            visivel = es[0]?.isIntersecting ?? false;
          },
          { threshold: 0.4 },
        );
        io.observe(track);
      }
      const relogio = quieto
        ? null
        : window.setInterval(() => {
            if (!parado && visivel && !document.hidden) ir(atual + 1);
          }, 7000);
      limpar.push(() => {
        cancelAnimationFrame(raf);
        track.removeEventListener("scroll", aoRolar);
        prev?.removeEventListener("click", anterior);
        next?.removeEventListener("click", proxima);
        track.removeEventListener("keydown", aoTeclar);
        porAba.forEach((f) => f());
        window.removeEventListener("hashchange", abrirChamadas);
        window.clearTimeout(primeiraAbertura);
        eventosDeMao.forEach((ev) => track.removeEventListener(ev, parar));
        io?.disconnect();
        if (relogio !== null) window.clearInterval(relogio);
      });
    }

    // 3. chamadas
    const itens = Array.from(document.querySelectorAll<HTMLButtonElement>(".lp .cs-item"));
    const cs = document.querySelector(".lp .v2-slide-chamadas");
    if (itens.length && cs) {
      const panes = Array.from(document.querySelectorAll<HTMLElement>(".lp .cs-pane"));
      const rot = document.getElementById("cs-rot");
      let atual = 0;
      let parado = false;
      let visivel = !temObservador;
      let t: number | undefined;
      const ir = (i: number) => {
        atual = (i + itens.length) % itens.length;
        itens.forEach((b, k) => {
          b.classList.toggle("on", k === atual);
          b.setAttribute("aria-pressed", k === atual ? "true" : "false");
          b.classList.remove("auto");
        });
        panes.forEach((pn, k) => pn.classList.toggle("on", k === atual));
        const item = itens[atual];
        if (rot && item) rot.textContent = item.getAttribute("data-rot");
        window.clearTimeout(t);
        if (!parado && !quieto && item) {
          // relê o layout para a barra de progresso recomeçar do zero
          void item.offsetWidth;
          item.classList.add("auto");
          t = window.setTimeout(() => {
            if (visivel && !document.hidden) ir(atual + 1);
            else ir(atual);
          }, 6500);
        }
      };
      const porItem = itens.map((b) => {
        const f = () => {
          parado = true;
          ir(Number(b.getAttribute("data-i")));
        };
        b.addEventListener("click", f);
        return () => b.removeEventListener("click", f);
      });
      let io: IntersectionObserver | null = null;
      if (temObservador) {
        io = new IntersectionObserver(
          (es) => {
            visivel = es[0]?.isIntersecting ?? false;
          },
          { threshold: 0.3 },
        );
        io.observe(cs);
      }
      ir(0);
      limpar.push(() => {
        window.clearTimeout(t);
        porItem.forEach((f) => f());
        io?.disconnect();
      });
    }

    // 4. navbar flutuante
    const topo = document.getElementById("topo");
    const menu = document.querySelector<HTMLButtonElement>(".lp .v2-menu");
    const links = document.getElementById("v2-links");
    if (menu && links) {
      const alternar = (abrir: boolean) => {
        links.classList.toggle("aberto", abrir);
        menu.setAttribute("aria-expanded", String(abrir));
        const rotulo = menu.getAttribute(abrir ? "data-fechar" : "data-abrir");
        if (rotulo) menu.setAttribute("aria-label", rotulo);
      };
      const aoClicarMenu = () => alternar(!links.classList.contains("aberto"));
      const aoClicarLink = (e: MouseEvent) => {
        if (e.target instanceof Element && e.target.closest("a")) alternar(false);
      };
      const aoTeclarEsc = (e: KeyboardEvent) => {
        if (e.key === "Escape" && links.classList.contains("aberto")) {
          alternar(false);
          menu.focus();
        }
      };
      menu.addEventListener("click", aoClicarMenu);
      links.addEventListener("click", aoClicarLink);
      document.addEventListener("keydown", aoTeclarEsc);
      limpar.push(() => {
        menu.removeEventListener("click", aoClicarMenu);
        links.removeEventListener("click", aoClicarLink);
        document.removeEventListener("keydown", aoTeclarEsc);
      });
    }
    if (topo) {
      const rolar = () => {
        const y = window.scrollY;
        const total = document.documentElement.scrollHeight - window.innerHeight;
        topo.classList.toggle("rolado", y > 30);
        topo.style.setProperty("--progresso", total > 0 ? (y / total).toFixed(4) : "0");
      };
      window.addEventListener("scroll", rolar, { passive: true });
      rolar();
      limpar.push(() => window.removeEventListener("scroll", rolar));
    }

    // 5. chave Mensal | Anual
    const plano = document.getElementById("plano");
    const ciclos = plano ? Array.from(plano.querySelectorAll<HTMLButtonElement>(".v2-ciclo button")) : [];
    if (plano && ciclos.length) {
      const porCiclo = ciclos.map((b) => {
        const f = () => {
          const c = b.getAttribute("data-ciclo") ?? "mensal";
          plano.setAttribute("data-ciclo-ativo", c);
          ciclos.forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
        };
        b.addEventListener("click", f);
        return () => b.removeEventListener("click", f);
      });
      limpar.push(() => porCiclo.forEach((f) => f()));
    }

    // 6. o CRM se adapta ao setor
    const setor = document.querySelector<HTMLElement>(".lp .v2-setor");
    if (setor) limpar.push(animarSetor(setor, quieto, temObservador));

    return () => limpar.forEach((f) => f());
  }, []);

  return null;
}

interface ModeloDoSetor {
  etapas: string[];
  campos: string[];
}

/**
 * A demonstração de "Um CRM que se adapta ao seu setor" (setor.js do protótipo):
 * os modelos chegam traduzidos no `data-modelos` da seção. Devolve a limpeza.
 */
function animarSetor(sec: HTMLElement, quieto: boolean, temObservador: boolean): () => void {
  let modelos: ModeloDoSetor[] = [];
  try {
    modelos = JSON.parse(sec.getAttribute("data-modelos") ?? "[]") as ModeloDoSetor[];
  } catch {
    modelos = [];
  }
  const nomes = Array.from(sec.querySelectorAll<HTMLElement>(".v2-k-nome"));
  const rotulos = Array.from(sec.querySelectorAll<HTMLElement>(".v2-campo-rot"));
  const campos = Array.from(sec.querySelectorAll<HTMLElement>(".v2-campo"));
  const pontos = Array.from(sec.querySelectorAll<HTMLElement>(".v2-setor-pontos li"));
  const aplicado = sec.querySelector<HTMLElement>(".v2-aplicado");
  if (!aplicado || modelos.length === 0) return () => {};

  let vivo = true;
  const relogios = new Set<number>();
  const espera = (ms: number) =>
    new Promise<void>((r) => {
      const id = window.setTimeout(() => {
        relogios.delete(id);
        r();
      }, ms);
      relogios.add(id);
    });
  const fase = (n: number) => {
    pontos.forEach((p, i) => p.classList.toggle("on", i + 1 === n));
    sec.setAttribute("data-fase", String(n));
  };
  const estadoFinal = (m: number) => {
    const md = modelos[m]!;
    nomes.forEach((el, i) => (el.textContent = md.etapas[i] ?? ""));
    rotulos.forEach((el, i) => (el.textContent = md.campos[i] ?? ""));
    campos.forEach((c) => c.classList.add("on"));
    aplicado.classList.add("on");
  };
  const reescreve = async (el: HTMLElement, novo: string) => {
    let t = el.textContent ?? "";
    el.classList.add("digitando");
    while (vivo && t.length > 1) {
      t = t.slice(0, -1);
      el.textContent = t;
      await espera(22);
    }
    for (let k = 1; vivo && k <= novo.length; k++) {
      el.textContent = novo.slice(0, k);
      await espera(42);
    }
    el.classList.remove("digitando");
  };

  if (quieto) {
    estadoFinal(0);
    pontos.forEach((p) => p.classList.add("on"));
    return () => {};
  }

  let atual = 0;
  const ciclo = async () => {
    while (vivo) {
      await espera(2600);
      if (!vivo) return;
      const prox = (atual + 1) % modelos.length;
      const md = modelos[prox]!;
      // 1. etapas com o nome do setor
      aplicado.classList.remove("on");
      fase(1);
      for (let i = 0; i < nomes.length && vivo; i++) await reescreve(nomes[i]!, md.etapas[i] ?? "");
      await espera(500);
      // 2. os campos que o setor precisa
      fase(2);
      campos.forEach((c) => c.classList.remove("on"));
      for (let j = 0; j < campos.length && vivo; j++) {
        rotulos[j]!.textContent = md.campos[j] ?? "";
        await espera(380);
        campos[j]!.classList.add("on");
      }
      await espera(600);
      // 3. já organizado: o modelo está aplicado
      fase(3);
      aplicado.classList.add("on");
      atual = prox;
    }
  };
  estadoFinal(0);
  fase(3);
  let io: IntersectionObserver | null = null;
  if (temObservador) {
    io = new IntersectionObserver(
      (es, ob) => {
        if (es.some((e) => e.isIntersecting)) {
          ob.disconnect();
          void ciclo();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(sec);
  } else {
    void ciclo();
  }
  return () => {
    vivo = false;
    io?.disconnect();
    relogios.forEach((id) => window.clearTimeout(id));
    relogios.clear();
  };
}
