import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  ChatsCircle,
  Check,
  ClockCountdown,
  FileText,
  Funnel,
  Key,
  PhoneCall,
  PhoneOutgoing,
  SlidersHorizontal,
  Sparkle,
  VideoCamera,
  Wallet,
  WhatsappLogo,
} from "@phosphor-icons/react/dist/ssr";

import { AvisoDeCookies } from "@/components/landing/AvisoDeCookies";
import { archivoDaVitrine } from "@/components/landing/fonte";
import { HeroWhatsApp, type CenaDoFone, type TextosDoFone } from "@/components/landing/HeroWhatsApp";
import { InteracoesDaLanding } from "@/components/landing/InteracoesDaLanding";
import { NoSeuSetor } from "@/components/landing/NoSeuSetor";
import { marcaDaSaida } from "@/lib/branding/saida";
import { maisCompleto } from "@/lib/cobranca/comparativo";
import { QUEM_CUIDA_DOS_AGENTES } from "@/lib/cobranca/quem-cuida-dos-agentes";
import { traduzir } from "@/lib/i18n/dicionario";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import {
  CENAS_DO_HERO,
  JORNADA_DA_IA,
  NICHOS_DO_SETOR,
  PROVA_DO_HERO,
  TELAS_DO_SETOR,
  TEXTOS_DO_FONE,
} from "@/lib/landing/demonstracao";
import { CADASTRO_ABERTO, LINKS, OFERTA } from "@/lib/landing/links";
import {
  gradeDaVitrine,
  planosDaVitrine,
  precoDaVitrine,
  type CartaoDaVitrine,
  type GradeDaVitrine,
  type VitrineDePlanos,
} from "@/lib/landing/planos";
import { createClient } from "@/lib/supabase/server";

import "./landing.css";
import "./landing-v2.css";
import "./landing-v3.css";

/**
 * Página inicial pública de crm.arvisx.com.br: a landing v2 aprovada pelo dono
 * em 22/12/2026 (docs/arvisx/prototipo/landing-v2/index.html), com o mesmo
 * conteúdo, ordem, textos e visual. A base do CSS é `app/landing.css` (a página
 * anterior, escopada sob `.lp`); o que é novo está em `app/landing-v2.css`.
 *
 * Em 26/12/2026 o dono aprovou a versão seguinte (hero com o iPhone e a conversa
 * animada, faixa de prova, logos do grupo logo abaixo da hero, a jornada da IA,
 * a seção "no seu setor", o selo "Configuramos para você" e 7 dias de teste):
 * o CSS dela está em `app/landing-v3.css`, os textos das demonstrações em
 * `lib/landing/demonstracao.ts` e as animações em `HeroWhatsApp` e `NoSeuSetor`.
 * Oferta e destinos ficam em `lib/landing/links.ts`; os planos, preços e limites
 * vêm do cadastro (`lib/landing/planos.ts`); o comportamento (navbar, carrossel,
 * chamadas, chave Mensal | Anual, a animação do setor) em `InteracoesDaLanding`.
 *
 * Quem tem sessão segue direto para o painel, como sempre foi. `getUser()` e
 * nunca `getSession()`: o redirecionamento só vale para sessão que o servidor
 * de autenticação confirmou.
 */
export const dynamic = "force-dynamic";

const TITULO = "Arvisx CRM | Seu WhatsApp vendendo sozinho. Sua equipe só fecha.";

export const metadata: Metadata = {
  title: TITULO,
  description:
    "Conversas, funil, agenda, propostas e chamadas de voz e vídeo num só lugar. Três planos, do atendimento à operação inteira com IA, todos com 7 dias de teste grátis. Agentes de IA sob medida são um serviço à parte, os Agentes Arvisx.",
  alternates: { canonical: "https://crm.arvisx.com.br/" },
  openGraph: {
    type: "website",
    title: TITULO,
    description:
      "Conversas, funil, agenda, propostas e chamadas de voz e vídeo num só lugar. Três planos, do atendimento à operação inteira com IA.",
    url: "https://crm.arvisx.com.br/",
    images: ["https://crm.arvisx.com.br/og-arvisx.jpg"],
    locale: "pt_BR",
  },
  twitter: { card: "summary_large_image" },
};

/** Ícone Phosphor no lugar do `<i class="ph ...">` do protótipo: o tamanho vem do `font-size` de `.ico`. */
const ico = { className: "ico", size: "1em", "aria-hidden": true } as const;
const negrito = { ...ico, weight: "bold" } as const;

/** O tradutor do idioma de quem visita; em português devolve o próprio texto. */
type Tradutor = (texto: string) => string;

/** Troca cada `{nome}` da frase (já traduzida) pelo valor, que não se traduz: preço, contagem. */
function comValores(frase: string, valores: Record<string, string | number>): string {
  return Object.entries(valores).reduce(
    (texto, [nome, valor]) => texto.split(`{${nome}}`).join(String(valor)),
    frase,
  );
}

/** Contagem com o milhar agrupado como nos preços da vitrine: 1500 → "1.500". */
const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// Botão de cadastro: com CADASTRO_ABERTO desligado vira "Lançamento em breve", sem link.
// `plano`: o botão de um cartão de plano leva a escolha ao cadastro (`?plano=<id>`),
// que então pula o passo de escolher.
function BotaoDeCadastro({
  className,
  comSeta,
  plano,
  t,
}: {
  className: string;
  comSeta: boolean;
  plano?: string;
  t: Tradutor;
}) {
  return CADASTRO_ABERTO ? (
    <a className={className} href={plano ? `${LINKS.cadastro}?plano=${encodeURIComponent(plano)}` : LINKS.cadastro}>
      <span>{t(OFERTA.cta)}</span>
      {comSeta ? <ArrowRight {...negrito} /> : null}
    </a>
  ) : (
    <span className={`${className} em-breve`} aria-disabled="true">
      <span>{t(OFERTA.ctaEmBreve)}</span>
    </span>
  );
}

/** O botão dourado da navbar flutuante ("Começar o teste grátis ↗"), no padrão do arvisx.com.br. */
function CtaDaNavbar({ className, t }: { className: string; t: Tradutor }) {
  return CADASTRO_ABERTO ? (
    <a className={className} href={LINKS.cadastro}>
      {t(OFERTA.cta)} <b>↗</b>
    </a>
  ) : (
    <span className={`${className} em-breve`} aria-disabled="true">
      {t(OFERTA.ctaEmBreve)}
    </span>
  );
}

const atraso = (d: string) => ({ "--d": d }) as CSSProperties;

const faixa = (precos: number[], moeda: string) => ({
  min: precoDaVitrine(Math.min(...precos), moeda),
  max: precoDaVitrine(Math.max(...precos), moeda),
});

/**
 * A resposta de "Quanto custa?": os preços do cadastro (o mensal mais barato e o
 * mais caro; os anuais, quando existem), o pacote extra e os Agentes Arvisx.
 */
function textoDoQuantoCusta(v: VitrineDePlanos, g: GradeDaVitrine, t: Tradutor): string {
  const trial = t(OFERTA.trial);
  const iva = v.iva ? " + IVA" : "";
  const ofertados = g.cartoes.filter((c) => !c.mensal.inclui_agentes_arvisx);
  const partes: string[] = [];
  if (ofertados.length === 0) {
    partes.push(comValores(t("Todos os planos começam com {trial}."), { trial }));
  } else {
    const moeda = ofertados[0]!.mensal.moeda;
    const mensais = ofertados.map((c) => c.mensal.preco_cents);
    partes.push(
      ofertados.length === 1
        ? comValores(t("{preco}{iva} por mês, com {trial}."), { preco: precoDaVitrine(mensais[0]!, moeda), iva, trial })
        : comValores(t("São {n} planos, de {min} a {max}{iva} por mês, todos com {trial}."), {
            n: ofertados.length,
            ...faixa(mensais, moeda),
            iva,
            trial,
          }),
    );
    const anuais = ofertados.flatMap((c) => (c.anual ? [c.anual.preco_cents] : []));
    if (anuais.length > 0) {
      const { min, max } = faixa(anuais, moeda);
      const valores = anuais.length === 1 ? min : comValores(t("de {min} a {max}"), { min, max });
      partes.push(
        comValores(
          g.todosDezVezes
            ? t("No plano anual você paga 10 meses e usa 12: {valores}{iva} por ano.")
            : t("No plano anual: {valores}{iva} por ano."),
          { valores, iva },
        ),
      );
    }
  }
  partes.push(
    comValores(
      t("Se a franquia de conversas com IA acabar, você compra um pacote extra (+200 conversas por 39 €, +500 por 79 € ou +1.000 por 129 €{iva}, válido até o fim do ciclo) ou usa a sua própria chave de IA."),
      { iva: v.iva ? ", + IVA" : "" },
    ),
  );
  partes.push(t("Os Agentes Arvisx são um serviço à parte, orçado na reunião; nos planos, você configura e gerencia os seus agentes."));
  return partes.join(" ");
}

/** "Os três planos fazem tudo…": a contagem sai do cadastro. */
function quantosPlanos(n: number, t: Tradutor): string {
  if (n === 3) return t("Os três planos");
  if (n === 2) return t("Os dois planos");
  return t("Todos os planos");
}

/** "Mais de 12 canais ou 25 pessoas?": o maior limite oferecido, do cadastro. */
function textoDoMaisDe(g: GradeDaVitrine, t: Tradutor): string | null {
  const { maiorCanais: c, maiorPessoas: p } = g;
  if (c !== null && p !== null) return comValores(t("Mais de {c} canais ou {p} pessoas?"), { c, p });
  if (c !== null) return comValores(t("Mais de {c} canais?"), { c });
  if (p !== null) return comValores(t("Mais de {p} pessoas?"), { p });
  return null;
}

const IMG = "/img/landing";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/app");

  // Nome da marca vem do banco (catraca nome-da-marca-nas-telas-vem-do-banco).
  const marca = await marcaDaSaida(null);
  // Os planos, o preço e os limites vêm do cadastro dos planos (/admin/cobranca), nunca do código.
  const vitrine = await planosDaVitrine();
  const grade = gradeDaVitrine(vitrine.planos);
  const mensais = grade.cartoes.map((c) => c.mensal);
  const maisCompletoDaVitrine = maisCompleto(mensais);
  // Com exatamente três planos oferecidos, o do meio é o "Mais escolhido" (o que guia a escolha).
  const ofertados = mensais.filter((p) => !p.inclui_agentes_arvisx);
  const maisEscolhidoDaVitrine = ofertados.length === 3 ? ofertados[1]!.id : null;
  // Quem chega aqui não tem sessão (quem tem já foi para o painel): o idioma é o
  // do navegador, pela mesma função das outras telas públicas.
  const locale = await idiomaDoVisitante(null);
  const t: Tradutor = (texto) => traduzir(texto, locale);
  const quantoCusta = textoDoQuantoCusta(vitrine, grade, t);
  const maisDe = textoDoMaisDe(grade, t);
  // Os modelos que a demonstração do setor percorre: nomes genéricos (nunca o nome de um setor).
  const modelos = MODELOS_DO_SETOR.map((m) => ({ etapas: m.etapas.map(t), campos: m.campos.map(t) }));
  const primeiro = modelos[0]!;
  // A conversa do iPhone da hero, traduzida; a etapa de cada mensagem vira o índice no cartão.
  const cenas: CenaDoFone[] = CENAS_DO_HERO.map((c) => {
    const indice = (etapa?: string) => (etapa === undefined ? undefined : c.etapas.indexOf(etapa));
    return {
      rotulo: t(c.rotulo),
      cartao: { titulo: t(c.cartao.titulo), negocio: t(c.cartao.negocio), valor: t(c.cartao.valor) },
      etapas: c.etapas.map(t),
      rodape: { antes: t(c.rodape.antes), destaque: t(c.rodape.destaque), depois: t(c.rodape.depois) },
      toast: { titulo: t(c.toast.titulo), texto: t(c.toast.texto) },
      mensagens: c.mensagens.map((m) => ({
        tipo: m.tipo,
        texto: t(m.texto),
        ...(m.valor === undefined ? {} : { valor: m.valor }),
        ...(m.etapa === undefined ? {} : { etapa: indice(m.etapa) }),
      })),
      ...(c.etapaFinal === undefined ? {} : { etapaFinal: indice(c.etapaFinal) }),
    };
  });
  const textosDoFone: TextosDoFone = {
    ...TEXTOS_DO_FONE,
    rotulo: t(TEXTOS_DO_FONE.rotulo),
    online: t(TEXTOS_DO_FONE.online),
    propostaEnviada: t(TEXTOS_DO_FONE.propostaEnviada),
    mensagem: t(TEXTOS_DO_FONE.mensagem),
  };

  return (
    <IdiomaProvider locale={locale}>
    <div className={`lp ${archivoDaVitrine.variable}`}>
      <header className="topo v2nav" id="topo">
        <a className="marca" href="#inicio" aria-label={`${marca.nome}, ${t("início")}`}>
          <Image src="/marca/arvisx-crm-escuro.png" alt={marca.nome} width={715} height={85} priority />
        </a>
        <button
          type="button"
          className="v2-menu"
          aria-controls="v2-links"
          aria-expanded="false"
          aria-label={t("Abrir menu")}
          data-abrir={t("Abrir menu")}
          data-fechar={t("Fechar menu")}
        >
          <span />
          <span />
        </button>
        <nav className="v2-links" id="v2-links" aria-label={t("Principal")}>
          <a href="#crm">{t("O CRM")}</a>
          <a href="#por-dentro">{t("Como funciona")}</a>
          <a href="#chamadas">{t("Chamadas")}</a>
          <a href="#ia">IA</a>
          <a href="#plano">{t("Preço")}</a>
          <a href="#faq">{t("Perguntas")}</a>
          <a className="v2-entrar-menu" href={LINKS.entrar}>
            {t("Entrar")}
          </a>
          <CtaDaNavbar className="v2-cta v2-cta-menu" t={t} />
        </nav>
        <a className="v2-entrar" href={LINKS.entrar}>
          {t("Entrar")}
        </a>
        <CtaDaNavbar className="v2-cta" t={t} />
        <span className="topo-progresso" aria-hidden="true" />
      </header>

      <main id="inicio">
        <section className="hero hero-b">
          <div className="miolo">
            <div className="texto">
              <p className="eyebrow entra">{t("IA no WhatsApp · atendimento, vendas e suporte · 24 h")}</p>
              <h1 className="entra" style={atraso(".08s")}>
                {t("Seu WhatsApp vende e dá suporte sozinho.")}{" "}<em>{t("Sua equipe só entra quando precisa.")}</em>
              </h1>
              <p className="sub entra" style={atraso(".18s")}>
                {t("A IA responde em segundos, de dia e de noite: tira dúvidas, envia a proposta, marca a reunião e cuida do cliente depois da venda. Quando precisa de alguém, chama a pessoa certa da sua equipe.")}
              </p>
              <div className="cta-bloco entra" style={atraso(".28s")}>
                <BotaoDeCadastro className="btn primario grande" comSeta t={t} />
                <a className="btn grande hz-ver" href="#no-seu-setor">
                  <span>{t("Ver a IA atendendo")}</span>
                </a>
                <div className="cta-info">
                  <strong>{t(OFERTA.trial)}</strong>
                  <span>{t(OFERTA.semCartao)}.</span>
                </div>
              </div>
            </div>
            <div className="colagem hz">
              <HeroWhatsApp cenas={cenas} textos={textosDoFone} />
            </div>
          </div>
          <ul className="hz-prova" aria-label={t("Resultados reais")}>
            {PROVA_DO_HERO.map((p) => (
              <li key={p.numero}>
                <b>{p.numero}</b>
                <span>{t(p.texto)}</span>
              </li>
            ))}
          </ul>
          <p className="hz-nota">
            {t("Resultados reais do Arvisx CRM na nossa própria operação, de outubro a dezembro de 2026.")}
          </p>
        </section>

        <section className="faixa hz-grupo">
          <p className="v2-selo-grupo">
            <span>{t("Usado todos os dias nas empresas do Grupo Arvisx")}</span>
          </p>
          <ul className="v2-empresas">
            {EMPRESAS_DO_GRUPO.map((e) => (
              <li key={e.nome}>
                <div className={e.quadrado ? "v2-logo v2-logo-quadrado" : "v2-logo"}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- selo estático, mesma marcação do protótipo */}
                  <img src={`${IMG}/grupo/${e.img}`} alt={e.nome} width={e.largura} height={e.altura} loading="lazy" />
                </div>
                <b>{e.nome}</b>
                <span>{t(e.area)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="faixa claro v2-crm" id="crm">
          <div className="miolo">
            <div className="dor">
              <div className="cabeca">
                <p className="eyebrow">{t("A solução")}</p>
                <h2>{t("A venda que estava espalhada em três lugares agora fica em um só.")}</h2>
              </div>
              <div className="grade">
                <article className="cartao">
                  <span className="ic">
                    <WhatsappLogo {...ico} />
                  </span>
                  <h3>{t("O WhatsApp")}</h3>
                  <p>
                    {t("As conversas deixam de se misturar numa lista só. Cada uma tem um dono, e a equipe vê quem respondeu e quem ainda está esperando.")}
                  </p>
                </article>
                <article className="cartao">
                  <span className="ic">
                    <Funnel {...ico} />
                  </span>
                  <h3>{t("O funil no lugar da planilha")}</h3>
                  <p>
                    {t("O controle sai da planilha que só uma pessoa entende. Cada cliente tem um cartão no funil, e a equipe inteira sabe em que pé ele está.")}
                  </p>
                </article>
                <article className="cartao">
                  <span className="ic">
                    <FileText {...ico} />
                  </span>
                  <h3>{t("A proposta")}</h3>
                  <p>
                    {t("A proposta deixa de ser um arquivo solto, montado do zero. Ela sai do cartão do lead, e o negócio segue acompanhado no funil.")}
                  </p>
                </article>
              </div>
            </div>

            <div className="v2-subbloco crm">
              <div className="cabeca">
                <p className="eyebrow">{t("O CRM")}</p>
                <h2>{t("A empresa inteira em uma tela, do primeiro contato ao faturamento.")}</h2>
                <p>
                  {t("Um produto só, para toda a equipe. Você é o administrador da sua empresa e configura tudo do seu jeito.")}
                </p>
              </div>
              <ul className="v2-problemas" aria-label={t("Problemas que o CRM resolve")}>
                {PROBLEMAS.map((p, i) => (
                  <li key={p.titulo} className="cartao">
                    <span className="v2-n">{String(i + 1).padStart(2, "0")}</span>
                    <h3>{t(p.titulo)}</h3>
                    <p>{t(p.texto)}</p>
                    <small className="v2-funcao">{t(p.funcao)}</small>
                  </li>
                ))}
              </ul>
              <p className="v2-tambem">
                <span>{t("E também")}</span> <b>{t("Campanhas e prospecção")}:</b>{" "}
                {t("Encontre novos contatos, conduza as primeiras abordagens e acompanhe as campanhas.")}{" "}
                <b>{t("API, webhooks e MCP")}:</b> {t("Conecte o CRM às ferramentas que a sua empresa já usa.")}
              </p>
            </div>

            <div className="v2-subbloco carrossel" id="por-dentro">
              <div className="cabeca">
                <p className="eyebrow">{t("Por dentro")}</p>
                <h2>{t("Veja o seu novo CRM em ação.")}</h2>
                <p>{t("Capturas reais do Arvisx CRM. Passe os cards ou escolha uma tela.")}</p>
              </div>
              <div className="car-tabs" role="tablist" aria-label={t("Telas do CRM")}>
                {[...SLIDES.map((s) => s.aba), ABA_DAS_CHAMADAS].map((aba) => t(aba)).map((aba, i) => (
                  <button key={aba} type="button" role="tab" data-i={i} aria-selected={i === 0 ? "true" : "false"}>
                    {aba}
                  </button>
                ))}
              </div>
              <div className="car-view">
                <div className="car-track" id="car-track" tabIndex={0} aria-label={t("Carrossel de telas do CRM")}>
                  {SLIDES.map((s, i) => (
                    <article key={s.aba} className={i === 0 ? "slide on" : "slide"} role="tabpanel" aria-label={t(s.aba)}>
                      <div className="slide-info">
                        <span className="slide-n">
                          {String(i + 1).padStart(2, "0")} / {TOTAL_DE_TELAS} · {t(s.aba)}
                        </span>
                        <h3>{t(s.titulo)}</h3>
                        <p>{t(s.texto)}</p>
                        <ul>
                          {s.itens.map((item) => t(item)).map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <figure className="janela">
                        <div className="barra" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                          <span>{t(s.aba)}</span>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element -- captura estática, mesma marcação do protótipo */}
                        <img src={`${IMG}/${s.img}`} alt={t(s.alt)} width={1920} height={1200} loading="lazy" />
                      </figure>
                    </article>
                  ))}
                  <article
                    className="slide v2-slide-chamadas"
                    id="chamadas"
                    role="tabpanel"
                    aria-label={t(ABA_DAS_CHAMADAS)}
                  >
                    <div className="slide-info">
                      <p className="novo">
                        <Sparkle {...ico} />
                        {t("Novidade")}
                      </p>
                      <span className="slide-n">
                        {TOTAL_DE_TELAS} / {TOTAL_DE_TELAS} · {t(ABA_DAS_CHAMADAS)}
                      </span>
                      <h3>{t("Feche na ligação sem perder o histórico.")}</h3>
                      <p>
                        {t("O atendente fala com o cliente por voz ou vídeo, com o histórico do atendimento ao lado. Menos troca de aplicativo, mais fechamento.")}
                      </p>
                      <div className="cs-lista" role="group" aria-label={t("Recursos de chamada")}>
                        {CHAMADAS.map((c, i) => {
                          const Icone = c.icone;
                          return (
                            <button
                              key={c.titulo}
                              type="button"
                              className={i === 0 ? "cs-item on" : "cs-item"}
                              data-i={i}
                              data-rot={t(c.rotulo)}
                              aria-pressed={i === 0 ? "true" : "false"}
                            >
                              <span className="cs-ic">
                                <Icone {...ico} />
                              </span>
                              <span className="cs-tx">
                                <b>{t(c.titulo)}</b>
                                <small>{t(c.resumo)}</small>
                                <span className="det">
                                  <span className="p">{t(c.texto)}</span>
                                  <span className="ul">
                                    {c.itens.map((item) => t(item)).map((item) => (
                                      <span key={item} className="li">
                                        {item}
                                      </span>
                                    ))}
                                  </span>
                                </span>
                              </span>
                              <span className="prog" aria-hidden="true">
                                <i />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <figure className="cs-frame">
                      <div className="barra" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <span id="cs-rot">{t(CHAMADAS[0].rotulo)}</span>
                      </div>
                      <div className="cs-img">
                        {CHAMADAS.map((c, i) => (
                          <div key={c.titulo} className={i === 0 ? "cs-pane on" : "cs-pane"} data-i={i}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- captura estática, mesma marcação do protótipo */}
                            <img
                              src={`${IMG}/${c.img}`}
                              alt={t(c.alt)}
                              width={c.largura}
                              height={c.altura}
                              loading="lazy"
                            />
                          </div>
                        ))}
                      </div>
                    </figure>
                  </article>
                </div>
              </div>
              <div className="car-ctl">
                <button type="button" className="car-btn" id="car-prev" aria-label={t("Tela anterior")}>
                  <CaretLeft {...negrito} />
                </button>
                <div className="car-dots" aria-hidden="true">
                  {Array.from({ length: NUMERO_DE_TELAS }, (_, i) => (
                    <i key={i} className={i === 0 ? "on" : undefined} />
                  ))}
                </div>
                <button type="button" className="car-btn" id="car-next" aria-label={t("Próxima tela")}>
                  <CaretRight {...negrito} />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="faixa painel bf" id="ia">
          <div className="miolo">
            <div className="cabeca">
              <p className="eyebrow">{t("Incluída em todos os planos")}</p>
              <h2>{t("Atenda às 22h sem contratar mais ninguém.")}</h2>
              <p>
                {t("Quatro agentes padrão para o dia a dia de vendas e atendimento, instalados em minutos pelo próprio CRM, sem custo a mais no plano.")}
              </p>
            </div>
            <ol className="bf-fluxo" aria-label={t("Como a IA atende à noite")}>
              <li><b>{t("22h")}</b><span>{t("O cliente chama no WhatsApp")}</span></li>
              <li><b>{t("Na hora")}</b><span>{t("A IA responde, tira dúvidas e qualifica")}</span></li>
              <li><b>{t("Em seguida")}</b><span>{t("Marca a conversa na agenda")}</span></li>
              <li><b>{t("De manhã")}</b><span>{t("Sua equipe só chega para fechar")}</span></li>
            </ol>
            <div className="grade bf-agentes">
              <article className="cartao">
                <span className="ic"><ChatsCircle {...ico} /></span>
                <h3>{t("Atendimento")}</h3>
                <p>{t("Responde, tira dúvidas e qualifica o contato no WhatsApp.")}</p>
              </article>
              <article className="cartao">
                <span className="ic"><CalendarBlank {...ico} /></span>
                <h3>{t("Agendamento")}</h3>
                <p>{t("Marca, confirma e remarca pela agenda do CRM.")}</p>
              </article>
              <article className="cartao">
                <span className="ic"><FileText {...ico} /></span>
                <h3>{t("Propostas")}</h3>
                <p>{t("Envia a proposta que a sua equipe aprovou, uma vez só.")}</p>
              </article>
              <article className="cartao">
                <span className="ic"><ClockCountdown {...ico} /></span>
                <h3>{t("Recuperação de vendas")}</h3>
                <p>{t("Retoma quem parou de responder e quem faltou ao compromisso.")}</p>
              </article>
            </div>
            <div className="bf-rodape">
              <BotaoDeCadastro className="btn primario grande" comSeta t={t} />
              <p>{t("Tudo nasce em ensaio: só os telefones de teste falam com os agentes até você ativar.")}</p>
            </div>
            <div className="crm v2-ia-agentes">
              <p className="v2-ia-ponte">
                {t("Ela trabalha nas mesmas conversas, no mesmo funil e na mesma agenda que a sua equipe.")}
              </p>
              <div className="telas">
                <article className="tela">
                  <div className="texto">
                    <h3>{t("Agentes que atendem ao lado da equipe")}</h3>
                    <p>
                      {t("Você configura agentes no próprio CRM, ensina o que eles precisam saber e define quando passam a conversa para uma pessoa. A gestão e a configuração dos agentes são suas.")}
                    </p>
                    <ul>
                      <li>{t("Agentes de atendimento no WhatsApp")}</li>
                      <li>{t("Base de conhecimento do seu negócio")}</li>
                      <li>{t("Passagem para a equipe quando precisa de gente")}</li>
                    </ul>
                  </div>
                  <figure className="janela" data-chip={t("A IA atende e passa para a equipe")}>
                    <div className="barra" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <span>{t("Agente de IA")}</span>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element -- captura estática, mesma marcação do protótipo */}
                    <img
                      src={`${IMG}/ia-conversa.webp`}
                      alt={t("Agente de IA atendendo uma conversa no CRM")}
                      width={1920}
                      height={1200}
                      loading="lazy"
                    />
                  </figure>
                </article>
              </div>
            </div>
            <div className="chaves v2-chaves" id="suas-chaves">
              <div className="fluxo" aria-label={t("Como a IA se conecta")}>
                <div className="nodo">
                  <b>{t("IA incluída")}</b>
                  <small>{t("Ou a sua própria chave de IA")}</small>
                </div>
                <span className="seta" aria-hidden="true">
                  <ArrowRight {...negrito} />
                </span>
                <div className="nodo destaque">
                  <b>Arvisx CRM</b>
                  <small>{t("Liga a IA às conversas e ao funil")}</small>
                </div>
                <span className="seta" aria-hidden="true">
                  <ArrowRight {...negrito} />
                </span>
                <div className="nodo">
                  <b>{t("Atendimento e agentes")}</b>
                  <small>{t("No WhatsApp, com a sua equipe")}</small>
                </div>
              </div>
              <div className="grade tres-c">
                <article className="cartao">
                  <div className="topo-c">
                    <span className="ic">
                      <Key {...ico} />
                    </span>
                    <span className="n">01</span>
                  </div>
                  <h3>{t("Já vem incluída")}</h3>
                  <p>
                    {t("A IA do plano funciona sem cadastrar chave nenhuma. Se a sua empresa já contrata IA, pode cadastrar a própria chave. Sem programar.")}
                  </p>
                </article>
                <article className="cartao">
                  <div className="topo-c">
                    <span className="ic">
                      <SlidersHorizontal {...ico} />
                    </span>
                    <span className="n">02</span>
                  </div>
                  <h3>{t("Você usa como quiser")}</h3>
                  <p>
                    {t("Escolha onde a IA entra: no atendimento, nas respostas, nos agentes. A decisão é da sua empresa.")}
                  </p>
                </article>
                <article className="cartao">
                  <div className="topo-c">
                    <span className="ic">
                      <Wallet {...ico} />
                    </span>
                    <span className="n">03</span>
                  </div>
                  <h3>{t("Franquia mensal")}</h3>
                  <p>
                    {t("Cada plano traz uma franquia mensal de conversas com IA. Com a sua própria chave, o consumo fica na conta do seu provedor.")}
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section className="faixa quem claro v2-setor" id="modelos" data-modelos={JSON.stringify(modelos)}>
          <div className="miolo">
            <div className="v2-setor-texto">
              <div className="cabeca">
                <p className="eyebrow">{t("Para quem é")}</p>
                <h2>{t("Um CRM que se adapta ao seu setor.")}</h2>
                <p>
                  {t("Negócios em que o cliente chega pelo WhatsApp, precisa de orientação e fecha depois de uma proposta.")}
                </p>
              </div>
              <ol className="v2-setor-pontos">
                {PONTOS_DO_SETOR.map((p, i) => (
                  <li key={p.titulo} data-fase={i + 1}>
                    <span className="v2-setor-n">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{t(p.titulo)}</h3>
                      <p>{t(p.texto)}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="v2-ramo">
                {t("Seja qual for o seu setor, funis, etapas e nomes se ajustam ao seu jeito de vender.")}
              </p>
            </div>
            <figure className="v2-setor-demo" aria-hidden="true">
              <div className="v2-demo-barra">
                <i />
                <i />
                <i />
                <span>{t("Funil de vendas")}</span>
                <strong className="v2-aplicado">
                  <svg width="12" height="12" viewBox="0 0 16 16">
                    <path
                      d="M3 8.5l3 3 7-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {t("Modelo aplicado")}
                </strong>
              </div>
              <div className="v2-demo-corpo">
                <div className="v2-kanban">
                  {primeiro.etapas.map((etapa, i) => (
                    <div key={i} className="v2-k-col">
                      <div className="v2-k-cab">
                        <span className="v2-k-nome">{etapa}</span>
                        <em>{CARTOES_POR_ETAPA[i]}</em>
                      </div>
                      {Array.from({ length: CARTOES_POR_ETAPA[i] ?? 0 }, (_, k) => (
                        <div key={k} className={i === 1 && k === 0 ? "v2-k-card foco" : "v2-k-card"}>
                          <i />
                          <b />
                          <s />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="v2-lead">
                  <div className="v2-lead-topo">
                    <i />
                    <div>
                      <b />
                      <s />
                    </div>
                  </div>
                  <p className="v2-lead-tit">{t("Campos do cartão")}</p>
                  {primeiro.campos.map((campo, i) => (
                    <div key={i} className="v2-campo">
                      <span className="v2-campo-rot">{campo}</span>
                      <i />
                    </div>
                  ))}
                </div>
              </div>
            </figure>
          </div>
        </section>

        <section className="faixa v2-prova" id="operacao-real">
          <div className="miolo">
            <div className="cabeca centro">
              <p className="eyebrow">{t("Como a IA vende")}</p>
              <h2>{t("Do primeiro “olá” à reunião de fechamento.")}</h2>
              <p>
                {t("A IA conduz o cliente do primeiro contato até a reunião. Sua equipe entra quando é hora de fechar, ou quando a IA chama.")}
              </p>
            </div>
            <ol className="v2-passos v2-jornada" aria-label={t("Como a IA conduz o cliente")}>
              {JORNADA_DA_IA.map((p, i) => (
                <li key={p.titulo}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <b>{t(p.titulo)}</b>
                    <small>{t(p.texto)}</small>
                  </div>
                </li>
              ))}
            </ol>
            <div className="cabeca centro" style={{ marginTop: "2rem" }}>
              <h3 style={{ fontSize: "1.4rem" }}>{t("Não sabe a resposta? Ela não inventa: aciona a sua equipe.")}</h3>
              <p>
                {t("Quando a dúvida foge do que você ensinou, a IA chama a pessoa certa da sua equipe em vez de dar uma resposta errada.")}
              </p>
            </div>
          </div>
        </section>

        <NoSeuSetor
          nichos={NICHOS_DO_SETOR.map((n) => ({ chave: n.chave, nome: t(n.nome) }))}
          telas={TELAS_DO_SETOR.map((x) => ({ chave: x.chave, titulo: t(x.titulo), texto: t(x.texto) }))}
          textos={{
            eyebrow: t("Por dentro"),
            titulo: t("Veja o Arvisx CRM funcionando no seu setor."),
            texto: t("Telas reais do sistema, com situações de exemplo. Escolha o setor e veja cada passo."),
            rotuloSetor: t("Setor"),
            alt: t("Tela do Arvisx CRM"),
            nota: t("Dados de exemplo; nomes e telefones desfocados."),
            endereco: "crm.arvisx.com.br",
          }}
        />

        <section className="faixa plano claro alt" id="plano" data-ciclo-ativo="mensal">
          <div className="miolo">
            <div className="cabeca centro">
              <p className="eyebrow">{t("Planos")}</p>
              <h2>{t("Escolha pelo tamanho da sua operação.")}</h2>
              <p>
                {comValores(t("{quantos} fazem tudo o que mostramos aqui, e em todos a gente configura o CRM para a sua operação. Muda quantos canais, pessoas e conversas com IA."), {
                  quantos: quantosPlanos(ofertados.length, t),
                })}{" "}
                {t("Todos os planos começam com")} {t(OFERTA.trial)}, {t(OFERTA.semCartao).toLowerCase()}.
              </p>
              {grade.temAnual ? (
                <div className="v2-ciclo" role="group" aria-label={t("Forma de pagamento")}>
                  <button type="button" data-ciclo="mensal" aria-pressed="true">
                    {t("Mensal")}
                  </button>
                  <button type="button" data-ciclo="anual" aria-pressed="false">
                    {t("Anual")}
                    {grade.todosDezVezes ? (
                      <>
                        {" "}
                        <small>{t("pague 10 meses, use 12")}</small>
                      </>
                    ) : null}
                  </button>
                </div>
              ) : null}
            </div>
            <ol className="v2-passos" id="como-funciona" aria-label={t("Como começa")}>
              {PASSOS.map((p, i) => (
                <li key={p.titulo}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <b>{t(p.titulo)}</b>
                    <small>{t(p.texto)}</small>
                  </div>
                </li>
              ))}
            </ol>
            {grade.cartoes.length > 0 ? (
              <ul className="planos-grade">
                {grade.cartoes.map((cartao) => (
                  <CartaoDePlano
                    key={cartao.mensal.id}
                    cartao={cartao}
                    iva={vitrine.iva}
                    escolhido={cartao.mensal.id === maisEscolhidoDaVitrine}
                    destaque={
                      cartao.mensal.id === maisEscolhidoDaVitrine ||
                      (maisEscolhidoDaVitrine === null && cartao.mensal.id === maisCompletoDaVitrine)
                    }
                    t={t}
                  />
                ))}
              </ul>
            ) : (
              <div className="planos-vazio">
                <BotaoDeCadastro className="btn primario grande" comSeta t={t} />
              </div>
            )}
            <p className="v2-def">{t("Conversa com IA: cada contato atendido pela IA conta uma vez no mês.")}</p>
            <div className="v2-todos">
              <b>{t("Em todos os planos")}</b>
              <ul>
                {EM_TODOS_OS_PLANOS.map((item) => t(item)).map((item) => (
                  <li key={item}>
                    <Check {...negrito} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="v2-extra">
              <div className="v2-extra-tx">
                <h3>{t("Acabou a franquia? Compre um pacote extra ou use a sua própria chave de IA.")}</h3>
                <p>{t("Válido até o fim do ciclo.")}</p>
              </div>
              <ul className="v2-pacotes">
                {PACOTES_EXTRAS.map((p) => (
                  <li key={p.conversas}>
                    <b>{p.conversas}</b>
                    <span>{t("conversas")}</span>
                    <strong>{p.preco}</strong>
                    {vitrine.iva ? <small>+ IVA</small> : null}
                  </li>
                ))}
              </ul>
              <a className="btn secundario v2-extra-btn" href={LINKS.agendar}>
                <span>{t("Falar com a Arvisx")}</span>
              </a>
            </div>
            <div className="v2-rodape-planos">
              {maisDe ? (
                <p>
                  {maisDe} <a href={LINKS.agendar}>{t("Fale com a gente.")}</a>
                </p>
              ) : null}
              <p>
                {t("Você configura os seus agentes. Quer agentes sob medida?")}{" "}
                <a href="#agentes">{t("Conheça os Agentes Arvisx.")}</a>
              </p>
            </div>
          </div>
        </section>

        <section className="faixa painel faq claro" id="faq">
          <div className="miolo">
            <div className="cabeca">
              <p className="eyebrow">{t("Perguntas frequentes")}</p>
              <h2>{t("O que costumam perguntar antes de fechar.")}</h2>
            </div>
            <div className="lista">
              <details>
                <summary>{t("Quanto custa?")}</summary>
                <p>{quantoCusta}</p>
              </details>
              <details>
                <summary>{t("Como funciona o teste grátis?")}</summary>
                <p>
                  {t("Você começa com")} <span>{t(OFERTA.trial)}</span> {t("para conhecer o CRM com a sua equipe.")}{" "}
                  {t(OFERTA.semCartao)}.
                </p>
              </details>
              <details>
                <summary>{t("Preciso saber programar?")}</summary>
                <p>{t("Não. Você cria a conta, conecta o WhatsApp e começa a usar o CRM. Não exige programação.")}</p>
              </details>
              <details>
                <summary>{t("Existe limite de usuários ou números?")}</summary>
                <p>
                  {t("Sim. Cada plano tem um limite de canais (números de WhatsApp) e de pessoas, mostrado no cartão do plano. Precisou de mais, é só trocar de plano.")}
                </p>
              </details>
              <details>
                <summary>{t("Como funcionam as chamadas de voz e vídeo?")}</summary>
                <p>
                  {t("A chamada de voz acontece pelo WhatsApp, direto do CRM. Ela usa um segundo aparelho vinculado ao número, como o WhatsApp Web. A videochamada é por link: o cliente entra pelo navegador, sem baixar app e sem criar conta.")}
                </p>
              </details>
              <details>
                <summary>{t("Funciona com o WhatsApp comum?")}</summary>
                <p>
                  {t("Sim, por QR code ou pela API oficial da Meta. O QR code é um canal não oficial, com risco de bloqueio como qualquer ferramenta desse tipo. Na API oficial, os custos são cobrados pela própria Meta.")}
                </p>
              </details>
              <details>
                <summary>{t("Como funciona a IA?")}</summary>
                <p>
                  {t("A IA vem incluída em todos os planos, com uma franquia mensal de conversas com IA. Usar a sua própria chave de IA é opcional. Você configura e gerencia os seus agentes no próprio CRM.")}
                </p>
              </details>
              {/* As duas respostas a seguir são as frases do aviso "Quem cuida dos agentes de IA"
                  (lib/cobranca/quem-cuida-dos-agentes.ts), o mesmo texto do comparativo dos planos. */}
              <details data-quem-cuida-dos-agentes>
                <summary>{t("Quem cuida dos agentes de IA?")}</summary>
                <p>
                  {t(QUEM_CUIDA_DOS_AGENTES.itens[0].texto)} {t(QUEM_CUIDA_DOS_AGENTES.itens[2].texto)}
                </p>
              </details>
              <details>
                <summary>{t("Posso usar a minha própria chave de IA?")}</summary>
                <p>{t(QUEM_CUIDA_DOS_AGENTES.itens[1].texto)}</p>
              </details>
              <details>
                <summary>{t("O que são os Agentes Arvisx?")}</summary>
                <p>
                  {t("São agentes de IA desenvolvidos pela nossa equipe depois de entender a sua operação, conectados à sua operação, no Arvisx CRM ou em outros sistemas. É um serviço contratado à parte, por reunião e proposta, e não depende de plano. Não é a Equipe pronta: ela traz quatro agentes padrão, que você instala sozinho no CRM.")}{" "}
                  {t("Tudo começa com uma reunião de 30 minutos com o time Arvisx.")}{" "}
                  {t("O escopo, o prazo e o valor são combinados na proposta. O nome do assistente é o que você quiser, e o agente se apresenta como assistente virtual.")}
                </p>
              </details>
              <details>
                <summary>{t("Onde ficam os meus dados?")}</summary>
                <p>{t("Cada empresa fica isolada das outras, com registro de ações.")}</p>
              </details>
              <details>
                <summary>{t("Posso cancelar quando quiser?")}</summary>
                <p>{t("Sim. Você pode cancelar quando quiser.")}</p>
              </details>
            </div>
          </div>
        </section>

        <section className="faixa v2-ag" id="agentes">
          <div className="miolo">
            <div className="v2-ag-tx">
              <p className="eyebrow">{t("Agentes Arvisx · Soluções sob medida")}</p>
              <h2>{t("Quer ir além do CRM? Agentes de IA feitos para a sua operação.")}</h2>
              <p>
                <b>{t("Agentes Arvisx")}</b>{" "}
                {t("são projetados do zero para o seu processo e podem trabalhar fora do CRM, nos sistemas que você já usa.")}
              </p>
            </div>
            <a className="btn primario" href={LINKS.agendar}>
              {t("Agendar reunião com o time Arvisx")}
            </a>
          </div>
        </section>
      </main>

      <footer className="rodape" id="contato">
        <div className="miolo">
          <div className="colunas">
            <div className="marca-col">
              <Image src="/marca/arvisx-crm-escuro.png" alt={marca.nome} width={715} height={85} />
              <p>{t("Toda a sua operação de vendas e atendimento em um só CRM.")}</p>
            </div>
            <nav aria-label={t("Rodapé")}>
              <b>{t("Navegue")}</b>
              <a href="#crm">{t("O CRM")}</a>
              <a href="#chamadas">{t("Chamadas de voz e vídeo")}</a>
              <a href="#plano">{t("Preço")}</a>
              <a href="#agentes">Agentes Arvisx</a>
              <a href="#modelos">{t("Para quem é")}</a>
              <a href="#faq">{t("Perguntas frequentes")}</a>
            </nav>
            <nav className="legal" aria-label={t("Legal")}>
              <b>{t("Legal")}</b>
              <a href={LINKS.termos}>{t("Termos de Serviço")}</a>
              <a href={LINKS.privacidade}>{t("Política de Privacidade")}</a>
              <a href={LINKS.exclusaoDeDados}>{t("Exclusão de Dados")}</a>
            </nav>
          </div>
          <div className="base">
            <span>{t("Arvisx CRM — CRM de vendas e atendimento. © 2026 Arvisx AI. Todos os direitos reservados.")}</span>
            <span>
              {t("Arvisx CRM é um produto da")} <a href={LINKS.site}>Arvisx AI</a>
              {t(". O elo inteligente do seu ecossistema.")}
            </span>
          </div>
        </div>
      </footer>
      <AvisoDeCookies />
      <InteracoesDaLanding />
    </div>
    </IdiomaProvider>
  );
}

/**
 * Um cartão da grade de planos: nome, preço (mensal e, quando o cadastro tem o
 * par, o anual), os textos da vitrine e as linhas Canais / Pessoas / Conversas
 * com IA por mês — tudo do cadastro. O lado anual fica escondido pelo CSS até a
 * chave Mensal | Anual mudar (`data-ciclo-ativo` em #plano).
 */
function CartaoDePlano({
  cartao,
  iva,
  escolhido,
  destaque,
  t,
}: {
  cartao: CartaoDaVitrine;
  iva: boolean;
  escolhido: boolean;
  destaque: boolean;
  t: Tradutor;
}) {
  const { mensal, anual, dezVezes } = cartao;
  const mais = iva ? "+ IVA " : "";
  const linhas: Array<[string, number]> = [];
  if (mensal.max_canais !== null) linhas.push([t("Canais"), mensal.max_canais]);
  if (mensal.max_assentos !== null) linhas.push([t("Pessoas"), mensal.max_assentos]);
  if (mensal.franquia_conversas_ia !== null) linhas.push([t("Conversas com IA por mês"), mensal.franquia_conversas_ia]);
  const botao = (plano: string, classe?: string) =>
    mensal.inclui_agentes_arvisx ? (
      <a className="btn primario" href={LINKS.agendar}>
        {t("Agendar reunião")}
      </a>
    ) : (
      <BotaoDeCadastro
        className={`btn ${destaque ? "primario" : "secundario"}${classe ? ` ${classe}` : ""}`}
        comSeta={false}
        plano={plano}
        t={t}
      />
    );
  return (
    <li
      data-plano={mensal.nome}
      className={`plano-card${destaque ? " destaque" : ""}${mensal.inclui_agentes_arvisx ? " agentes" : ""}`}
    >
      <div className="pl-selos">
        {mensal.inclui_agentes_arvisx ? null : <span className="pl-selo">{t("Configuramos para você")}</span>}
        {escolhido ? <span className="pl-selo forte">{t("Mais escolhido")}</span> : null}
        {mensal.inclui_agentes_arvisx ? (
          <span className="pl-selo forte">
            <Sparkle {...ico} weight="fill" /> {t("Agentes de IA sob medida")}
          </span>
        ) : null}
        {dezVezes ? <span className="pl-selo so-anual">{t("2 meses grátis")}</span> : null}
      </div>
      <h3>{mensal.nome}</h3>
      <div className="v2-valor">
        <div className={`pl-valor${anual ? " so-mensal" : ""}`}>
          <strong>{precoDaVitrine(mensal.preco_cents, mensal.moeda)}</strong>
          <span>
            {mais}
            {mensal.intervalo === "ano" ? t("por ano") : t("por mês")}
          </span>
        </div>
        {anual ? (
          <>
            <div className="pl-valor so-anual">
              <strong>{precoDaVitrine(anual.preco_cents, anual.moeda)}</strong>
              <span>
                {mais}
                {t("por ano")}
              </span>
            </div>
            <p className="v2-equivale so-anual">
              {comValores(t("equivale a {preco} por mês"), {
                preco: precoDaVitrine(Math.round(anual.preco_cents / 12), anual.moeda),
              })}
            </p>
          </>
        ) : null}
      </div>
      <p className="pl-promessa">{mensal.descricao_curta ?? ""}</p>
      <p className="pl-quem">{mensal.para_quem ?? ""}</p>
      <dl className="v2-linhas">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{milhar(valor)}</dd>
          </div>
        ))}
      </dl>
      {anual ? (
        <>
          {botao(mensal.id, "so-mensal")}
          {botao(anual.id, "so-anual")}
        </>
      ) : (
        botao(mensal.id)
      )}
    </li>
  );
}

/** "O CRM": cada problema, o que muda e a função que resolve, na ordem do protótipo. */
const PROBLEMAS = [
  {
    titulo: "Cliente sem resposta",
    texto: "Cada conversa tem um dono, e a IA responde a qualquer hora.",
    funcao: "Caixa de entrada compartilhada · dono da conversa · IA atendendo 24h",
  },
  {
    titulo: "Venda esquecida no meio do caminho",
    texto: "Você vê quem parou e qual é o próximo passo de cada cliente.",
    funcao: "Funil · tarefas e follow-ups · clientes parados · recuperação de vendas",
  },
  {
    titulo: "Proposta que demora e some",
    texto: "A proposta sai do cartão do lead, sem montar do zero, e o negócio segue acompanhado no funil.",
    funcao: "Propostas e produtos · funil",
  },
  {
    titulo: "Retorno esquecido",
    texto: "O retorno fica marcado com o cliente, e todo mundo vê o que está marcado.",
    funcao: "Agenda ligada ao cliente · lembretes · agendamento pela IA",
  },
  {
    titulo: "Não saber o que a equipe faz",
    texto: "Você acompanha atendimento, funil e resultados num só painel.",
    funcao: "Painel de desempenho · equipe e permissões · registro de ações",
  },
  {
    titulo: "Dinheiro sem controle",
    texto: "Você vê o que foi fechado e o que falta receber.",
    funcao: "Financeiro e faturamento",
  },
] as const;

/** As seis telas do carrossel, na ordem do protótipo; a sétima é a das chamadas. */
const SLIDES = [
  {
    aba: "Caixa de entrada",
    titulo: "Nenhuma conversa fica sem dono",
    texto:
      "Todas as conversas de WhatsApp num só lugar, com a equipe e a IA atendendo lado a lado. Cada cliente com o seu histórico, sem pergunta repetida.",
    itens: [
      "Vários números de WhatsApp na mesma tela",
      "Dono da conversa e histórico do cliente",
      "Atendimento humano e IA no mesmo lugar",
    ],
    img: "inbox.webp",
    alt: "Caixa de entrada compartilhada do Arvisx CRM",
  },
  {
    aba: "Funis",
    titulo: "Você sabe em que pé está cada cliente",
    texto: "Cada serviço tem o seu caminho. Você define as etapas, os nomes e o que cada cartão mostra.",
    itens: [
      "Etapas e nomes do seu jeito de vender",
      "Quadro kanban com valor e responsável em cada cartão",
      "Um funil para cada tipo de serviço",
    ],
    img: "crm-funil.webp",
    alt: "Quadro do funil com as etapas e os cartões de cada cliente",
  },
  {
    aba: "Cartão do lead",
    titulo: "Tudo sobre o cliente, sem perguntar duas vezes",
    texto: "Campos personalizados por funil, documentos anexados e os dados do contato no mesmo cartão.",
    itens: [
      "Campos que você cria, por funil",
      "Documentos do cliente anexados ao cartão",
      "Dados do contato e histórico no mesmo lugar",
    ],
    img: "crm-cartao-lead.webp",
    alt: "Cartão do lead com campos personalizados, documentos e dados do contato",
  },
  {
    aba: "Contatos",
    titulo: "O histórico fica na empresa, mesmo quando alguém sai",
    texto: "Todo mundo que já falou com você, com histórico, etiquetas e responsável.",
    itens: ["Histórico completo de cada pessoa", "Etiquetas para organizar a base", "Responsável pelo relacionamento"],
    img: "crm-contatos.webp",
    alt: "Lista de contatos com etiquetas e responsável",
  },
  {
    aba: "Agenda",
    titulo: "Ninguém esquece o retorno",
    texto: "As reuniões e os retornos ficam marcados com o cliente, sem planilha paralela.",
    itens: ["Reuniões e retornos da equipe", "Ligados ao cliente e ao funil", "Todo mundo vê o que está marcado"],
    img: "crm-agenda.webp",
    alt: "Agenda da equipe com as reuniões da semana",
  },
  {
    aba: "Financeiro",
    titulo: "Você sabe o que falta receber",
    texto: "Acompanhe o que foi fechado e o que falta receber, com honorários e comandas.",
    itens: ["Faturamento ligado ao cliente", "Honorários e comandas", "O que foi fechado e o que falta receber"],
    img: "crm-financeiro.webp",
    alt: "Tela de financeiro e faturamento",
  },
] as const;

const ABA_DAS_CHAMADAS = "Chamadas";
const NUMERO_DE_TELAS = SLIDES.length + 1;
const TOTAL_DE_TELAS = String(NUMERO_DE_TELAS).padStart(2, "0");

/** O slide das chamadas: voz pelo WhatsApp, vídeo por link e Cold Call. */
const CHAMADAS = [
  {
    icone: PhoneCall,
    rotulo: "Conversa",
    titulo: "Chamada de voz pelo WhatsApp",
    resumo: "Liga e atende sem sair do CRM",
    texto:
      "O atendente liga e atende direto da conversa. O painel da chamada fica visível enquanto ele navega pelo CRM.",
    itens: [
      "Botão de ligar dentro da conversa",
      "Painel da chamada sempre à vista",
      "Continue navegando no CRM durante a ligação",
    ],
    img: "chamada-conversa.webp",
    alt: "Conversa com os botões de ligar e de vídeo",
    largura: 1440,
    altura: 900,
  },
  {
    icone: VideoCamera,
    rotulo: "Videochamada",
    titulo: "Videochamada por link",
    resumo: "O cliente entra pelo navegador",
    texto:
      "O atendente clica em “Vídeo” e a sala abre. O cliente entra pelo celular ou pelo computador, sem baixar app e sem criar conta.",
    itens: ["Link enviado na própria conversa", "Sem app e sem cadastro para o cliente"],
    img: "chamada-video.webp",
    alt: "Sala de videochamada aberta a partir da conversa",
    largura: 1440,
    altura: 900,
  },
  {
    icone: PhoneOutgoing,
    rotulo: "Cold Call",
    titulo: "Cold Call",
    resumo: "Fila de ligações ativas",
    texto: "Uma fila de ligações ativas: um lead por vez, usando o discador do aparelho.",
    itens: ["Um lead por vez, na ordem da fila", "Usa o discador do aparelho"],
    img: "cold-call.webp",
    alt: "Fila de ligações do Cold Call",
    largura: 1920,
    altura: 1200,
  },
] as const;

/** "Um CRM que se adapta ao seu setor": os três pontos que a demonstração acende em ordem. */
const PONTOS_DO_SETOR = [
  {
    titulo: "Funis e etapas com o nome do seu setor",
    texto: "Cada serviço tem o seu caminho. Você define as etapas, os nomes e o que cada cartão mostra.",
  },
  {
    titulo: "Os campos que o seu setor precisa",
    texto: "Campos personalizados por funil e documentos do cliente anexados ao cartão.",
  },
  {
    titulo: "Comece já organizado",
    texto:
      "Um modelo pronto monta funis, etapas e agentes para o seu tipo de negócio. Depois, você ajusta do seu jeito.",
  },
] as const;

/**
 * Os modelos que a demonstração percorre (o funil reescreve as etapas, o cartão
 * ganha campos). Nomes genéricos de vários tipos de negócio, nunca o nome de um setor.
 */
const MODELOS_DO_SETOR = [
  { etapas: ["Novo contato", "Em conversa", "Proposta enviada", "Fechado"], campos: ["Origem", "Interesse", "Valor estimado"] },
  { etapas: ["Primeiro contato", "Avaliação", "Agendado", "Concluído"], campos: ["Data preferida", "Responsável", "Observações"] },
  { etapas: ["Entrada", "Documentos", "Em andamento", "Entregue"], campos: ["Documentos pendentes", "Prazo", "Etapa atual"] },
  { etapas: ["Lead", "Visita", "Negociação", "Contrato"], campos: ["Orçamento", "Região", "Prazo de decisão"] },
] as const;

/** Quantos cartões de enfeite cada coluna do funil da demonstração mostra. */
const CARTOES_POR_ETAPA = [3, 2, 2, 1] as const;

/** As empresas do grupo que usam o CRM todos os dias (selos em public/img/landing/grupo). */
const EMPRESAS_DO_GRUPO = [
  { nome: "Você na Europa", area: "Imigração", img: "vne-selo.webp", largura: 336, altura: 333, quadrado: false },
  { nome: "Vem de Visto", area: "Vistos", img: "vemdevisto-selo.webp", largura: 336, altura: 336, quadrado: true },
  {
    nome: "Perrotti Sociedade de Advogados",
    area: "Advocacia",
    img: "perrotti-selo.webp",
    largura: 336,
    altura: 338,
    quadrado: false,
  },
] as const;

/** Os três passos em cima dos cartões de plano (#como-funciona). */
const PASSOS = [
  { titulo: "Crie a sua conta", texto: "Comece o teste grátis." },
  { titulo: "Conecte o WhatsApp", texto: "Conecte o número da empresa e convide a equipe." },
  { titulo: "Comece a atender", texto: "As conversas chegam na caixa de entrada." },
] as const;

/**
 * O que vem em todo plano. "Modelos prontos" é o recurso que entra junto com esta página;
 * "CRM configurado pela nossa equipe" entrou com a landing de 26/12/2026.
 */
const EM_TODOS_OS_PLANOS = [
  "CRM configurado pela nossa equipe",
  "Atendimento, funil, propostas, agenda e financeiro",
  "Equipe de IA pronta",
  "Chamadas de voz e vídeo",
  "Modelos prontos para o seu setor",
  "7 dias grátis sem cartão",
  "Cancele quando quiser",
] as const;

/**
 * Os pacotes extras de conversas com IA (decisão do dono em 22/12/2026). Texto
 * fixo da vitrine, como no protótipo: a venda do pacote é pela conversa com a
 * Arvisx, não há cadastro dele em `cobranca_planos`.
 */
const PACOTES_EXTRAS = [
  { conversas: "+200", preco: "39 €" },
  { conversas: "+500", preco: "79 €" },
  { conversas: "+1.000", preco: "129 €" },
] as const;
