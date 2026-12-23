/**
 * OS PASSOS DO WIZARD — uma definição só.
 *
 * Eram três listas que discordavam entre si: a ORDEM vivia numa cascata de
 * `if`s no roteador, os RÓTULOS numa lista fixa no indicador de progresso, e o
 * RESUMO final numa terceira lista. O resultado, em 100% das instalações pelo
 * kit (onde a integração de loja vem desligada):
 *
 *  - o indicador mostrava um passo "Loja" que não existia naquela instalação;
 *  - ele aparecia CONCLUÍDO enquanto a pessoa estava no passo seguinte, porque
 *    "feito" era só "índice menor que o atual";
 *  - e a tela final listava "Loja Nuvemshop (pulado)" — o wizard acusando o
 *    usuário de ter deixado de fazer uma tela que nunca lhe foi oferecida.
 *
 * Aqui, quem decide se um passo EXISTE é o próprio passo, e a mesma resposta
 * alimenta o roteador, o indicador e o resumo. Um passo que não se aplica não
 * aparece em lugar nenhum — nem como pendência, nem como culpa.
 */
import type { OnboardingState } from "@/lib/schemas/onboarding";

export interface PassoDoOnboarding {
  /** Segmento da rota em `app/onboarding/<segmento>`. */
  segmento: string;
  /** O nome da PEÇA que a pessoa está montando, não o nome do sistema. */
  rotulo: string;
  /**
   * O nome do passo para a empresa cujo plano NÃO tem agentes de IA (quando o
   * cadastro do plano tira as telas de IA). O roteiro de quem tem IA é sobre montar um "funcionário"; sem
   * IA não há "ele", e o passo fala da empresa, da equipe e do atendimento.
   * Ausente = o rótulo de sempre.
   */
  rotuloSemIa?: string;
  /**
   * O passo existe nesta instalação E neste plano? Integração desligada não
   * vira passo fantasma, e passo de IA não aparece em plano sem IA.
   */
  existe: (ctx: ContextoDoPasso) => boolean;
  /** Já foi resolvido? (inclusive quando a pessoa escolheu pular) */
  cumprido: (state: OnboardingState) => boolean;
  /** Foi resolvido de verdade, ou a pessoa pulou? Alimenta o resumo final. */
  pulado: (state: OnboardingState) => boolean;
}

export interface ContextoDoPasso {
  /** A integração de loja está ligada nesta instalação? */
  lojaLigada: boolean;
  /**
   * O plano da empresa inclui os agentes de IA? Vem de
   * `contextoDoOnboarding` (`lib/onboarding/contexto.ts`), a mesma leitura que
   * trava as telas; leitura em falha chega aqui como `true`.
   */
  iaNoPlano: boolean;
}

/** Um passo marcado no estado — com ou sem `skipped`. */
function marcado(valor: unknown): boolean {
  return Boolean(valor);
}

function foiPulado(valor: { skipped?: boolean } | undefined): boolean {
  return Boolean(valor?.skipped);
}

export const PASSOS: readonly PassoDoOnboarding[] = [
  {
    // Modelos prontos (decisão de 22/12/2026): o primeiro passo oferece começar
    // com o funcionamento do segmento já configurado. É opcional: pular segue o
    // onboarding como sempre foi. Quem já passou das boas-vindas antes de este
    // passo existir não volta a ele (conta como resolvido, e no resumo como pulado).
    segmento: "modelo",
    rotulo: "Qual é o seu negócio?",
    existe: () => true,
    cumprido: (s) => marcado(s.modelo) || marcado(s.welcome),
    pulado: (s) => foiPulado(s.modelo),
  },
  {
    segmento: "welcome",
    rotulo: "Seu negócio",
    existe: () => true,
    cumprido: (s) => marcado(s.welcome),
    pulado: () => false,
  },
  {
    segmento: "connect-whatsapp",
    // O telefone é a primeira peça concreta do funcionário, e é o passo que
    // pede o celular na mão — o instalador já avisa para deixá-lo aberto.
    rotulo: "O telefone dele",
    rotuloSemIa: "Seu WhatsApp",
    existe: () => true,
    cumprido: (s) => marcado(s.whatsapp),
    pulado: (s) => foiPulado(s.whatsapp),
  },
  {
    segmento: "connect-nuvemshop",
    rotulo: "Sua loja",
    existe: (ctx) => ctx.lojaLigada,
    cumprido: (s) => marcado(s.nuvemshop),
    pulado: (s) => foiPulado(s.nuvemshop),
  },
  {
    segmento: "setup-ai",
    rotulo: "Treinar",
    // Sem IA no plano não há quem treinar: a chave e o agente que este passo
    // cria nunca responderiam (o motor não roda para o plano).
    existe: (ctx) => ctx.iaNoPlano,
    cumprido: (s) => marcado(s.ai),
    pulado: (s) => foiPulado(s.ai),
  },
  {
    segmento: "funil",
    // O quadro vem DEPOIS de treinar de propósito: a sugestão sai da chave que a
    // pessoa acabou de confirmar funcionando, e é o mesmo cérebro que vai
    // atender. Pedir o quadro antes obrigaria a montá-lo no escuro.
    rotulo: "Onde ele organiza",
    rotuloSemIa: "Seu funil",
    existe: () => true,
    cumprido: (s) => marcado(s.funil),
    pulado: (s) => foiPulado(s.funil),
  },
  {
    segmento: "testar",
    // O wizard terminava entregando a pessoa num inbox vazio. Ver o
    // funcionário responder ANTES de acabar é o que transforma "configurei um
    // sistema" em "contratei alguém" — e é onde o erro aparece antes do
    // primeiro cliente real, não depois.
    rotulo: "Ver ele atender",
    // O ensaio chama a API de agentes, que o plano sem IA recusa (403).
    existe: (ctx) => ctx.iaNoPlano,
    cumprido: (s) => marcado(s.teste),
    pulado: (s) => foiPulado(s.teste),
  },
  {
    segmento: "invite-team",
    rotulo: "Quem trabalha com ele",
    rotuloSemIa: "Sua equipe",
    existe: () => true,
    cumprido: (s) => marcado(s.team),
    pulado: (s) => foiPulado(s.team),
  },
] as const;

/** O rótulo do passo para ESTE plano: o neutro quando não há IA, o de sempre no resto. */
export function rotuloDoPasso(passo: PassoDoOnboarding, ctx: ContextoDoPasso): string {
  return ctx.iaNoPlano ? passo.rotulo : (passo.rotuloSemIa ?? passo.rotulo);
}

/** Os passos que existem NESTA instalação e NESTE plano, na ordem. */
export function passosVisiveis(ctx: ContextoDoPasso): PassoDoOnboarding[] {
  return PASSOS.filter((p) => p.existe(ctx));
}

/**
 * O primeiro passo ainda não resolvido — ou `null` quando não falta nenhum.
 * É a única definição de ordem do wizard.
 */
export function proximoPasso(
  state: OnboardingState,
  ctx: ContextoDoPasso,
): PassoDoOnboarding | null {
  return passosVisiveis(ctx).find((p) => !p.cumprido(state)) ?? null;
}

export interface ItemDoResumo {
  segmento: string;
  rotulo: string;
  feito: boolean;
  pulado: boolean;
}

/**
 * O resumo final. Só lista o que a pessoa realmente encontrou pela frente —
 * um passo que não existe nesta instalação não vira linha, muito menos linha
 * marcada como pulada.
 */
export function resumoDoOnboarding(
  state: OnboardingState,
  ctx: ContextoDoPasso,
): ItemDoResumo[] {
  // O modelo pronto só entra no resumo quando foi instalado: pular é a escolha
  // comum (o onboarding de sempre) e não é "algo que ficou para depois".
  return passosVisiveis(ctx)
    .filter((p) => p.segmento !== "modelo" || state.modelo?.instalado === true)
    .map((p) => ({
    segmento: p.segmento,
    rotulo: rotuloDoPasso(p, ctx),
    feito: p.cumprido(state) && !p.pulado(state),
    pulado: p.pulado(state),
  }));
}
