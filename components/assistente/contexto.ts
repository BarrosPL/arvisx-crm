/**
 * O QUE O PAINEL DO VIX DIZ E OFERECE, conforme o estado real da conta.
 *
 * Funções puras (sem rede, sem React) para o painel não receber todo mundo com o mesmo
 * "do zero": quem acabou de chegar é conduzido pela primeira pergunta, quem já avançou
 * é lembrado de onde parou, e o resto recebe atalhos da tela em que está.
 *
 * Nada aqui decide segurança nem escreve nada: os atalhos só colocam uma frase na
 * conversa (que passa pelas mesmas regras de qualquer mensagem) ou fecham o painel.
 */
import { NAV_CATALOG } from "@/lib/navigation/catalogo";
import {
  PASSOS_DA_IMPLANTACAO,
  passoEhOpcional,
  type PassoDaImplantacao,
  type SituacaoDoPasso,
} from "@/lib/assistente/passos";

/** O pedaço do estado da implantação que o painel recebe (só o administrador recebe). */
export interface ImplantacaoDoPainel {
  completa: boolean;
  feitos: number;
  total: number;
  passos?: { passo: PassoDaImplantacao; situacao: SituacaoDoPasso }[];
  /** A Equipe pronta instalada e em que modo; decide para onde o passo "publicar" leva. */
  equipe_pronta?: "ensaio" | "ativo" | null;
  /** Só com a implantação completa: o que ficou pronto, com os nomes reais. */
  pronto?: {
    agentes: string[];
    numero: string | null;
    contatos: number | null;
    minutos: number | null;
    /** O funil padrão e quantas etapas ele tem (ausente em resposta antiga). */
    funil?: { nome: string; etapas: number } | null;
  } | null;
}

/** Avisos de saúde da conta (canal fora do ar, regra que falhou); só gerente e administrador recebem. */
export interface AvisosDoPainel {
  canais_fora: number;
  regras_com_falha: number;
}

/** A tela do menu em que a pessoa está, ou `null` se não for uma tela conhecida. `label` é a chave de tradução. */
export function destinoDaTela(pathname: string | null | undefined): { href: string; label: string } | null {
  if (!pathname) return null;
  let melhor: { href: string; label: string } | null = null;
  for (const item of NAV_CATALOG as readonly { href: string; label: string }[]) {
    const bate = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (bate && (melhor === null || item.href.length > melhor.href.length)) melhor = item;
  }
  return melhor;
}

/** O nome da tela em português, como no menu. */
export function tituloDaTela(pathname: string | null | undefined): string | null {
  return destinoDaTela(pathname)?.label ?? null;
}

/**
 * O primeiro passo que falta, na ordem de PASSOS_DA_IMPLANTACAO: primeiro os
 * obrigatórios; os opcionais só quando não falta mais nenhum obrigatório.
 */
export function proximoPasso(i: ImplantacaoDoPainel | null): PassoDaImplantacao | null {
  if (!i?.passos) return null;
  const pendente = (passo: PassoDaImplantacao) => i.passos?.find((p) => p.passo === passo)?.situacao === "pendente";
  return (
    PASSOS_DA_IMPLANTACAO.find((p) => !passoEhOpcional(p) && pendente(p)) ??
    PASSOS_DA_IMPLANTACAO.find((p) => passoEhOpcional(p) && pendente(p)) ??
    null
  );
}

/** comeco: conta nova; retomada: já avançou e falta coisa; comum: pronta, sem permissão de admin ou sem leitura. */
export type ModoDaAbertura = "comeco" | "retomada" | "comum";

export function modoDaAbertura(i: ImplantacaoDoPainel | null, primeiraVez = false): ModoDaAbertura {
  if (!i || i.completa) return "comum";
  // Quem ainda não conversou com o Vix é recebido do começo, mesmo que o formulário de boas-vindas
  // já tenha contado como um passo: o primeiro assunto é o negócio da pessoa, não "de onde paramos".
  return i.feitos === 0 || primeiraVez ? "comeco" : "retomada";
}

/** O passo que o Vix puxa ao retomar: o mesmo "próximo" da lista (uma ordem só, a de PASSOS_DA_IMPLANTACAO). */
export function passoParaRetomar(i: ImplantacaoDoPainel | null): PassoDaImplantacao | null {
  return proximoPasso(i);
}

/**
 * Quantas vezes o painel abre sozinho: UMA, na primeira visita de quem acabou de criar a conta.
 * Nos dias seguintes quem lembra o próximo passo é o CONVITE (um balão pequeno saindo do botão do
 * Vix, `deveConvidar`), que não cobre a tela. Até 07/12/2026 eram 3 aberturas de painel inteiro,
 * e depois do terceiro dia nada mais lembrava o dono do que faltava.
 */
export const MAXIMO_DE_ABERTURAS_AUTOMATICAS = 1;

export interface AberturasAutomaticas {
  /** Os dias (AAAA-MM-DD, hora do aparelho) em que o painel já abriu sozinho; "antes" é o registro do formato antigo. */
  dias: string[];
}

/** Lê o que o aparelho guardou. Aceita o formato antigo ("1" = abriu uma vez) e ignora lixo. */
export function lerAberturas(bruto: string | null): AberturasAutomaticas {
  if (!bruto) return { dias: [] };
  if (bruto === "1") return { dias: ["antes"] };
  try {
    const v = JSON.parse(bruto) as { dias?: unknown };
    if (Array.isArray(v.dias)) return { dias: v.dias.filter((d): d is string => typeof d === "string").slice(0, 30) };
  } catch {
    /* formato desconhecido: trata como se nunca tivesse aberto */
  }
  return { dias: [] };
}

/** AAAA-MM-DD na hora do aparelho. */
export function diaDeHoje(agora: Date = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/**
 * O painel abre sozinho enquanto a equipe de atendimento não está montada: no máximo uma vez por dia,
 * no máximo MAXIMO_DE_ABERTURAS_AUTOMATICAS vezes. Quem não é administrador (sem `implantacao`),
 * conta pronta ou equipe já criada: fica quieto.
 */
export function deveAbrirSozinho(i: ImplantacaoDoPainel | null, abertas: AberturasAutomaticas, hoje: string): boolean {
  if (!i || i.completa) return false;
  if (i.passos?.find((p) => p.passo === "agente")?.situacao === "feito") return false;
  if (abertas.dias.includes(hoje)) return false;
  return abertas.dias.length < MAXIMO_DE_ABERTURAS_AUTOMATICAS;
}

/**
 * O convite do próximo passo (o balão do botão fechado): enquanto faltar passo obrigatório, uma vez
 * por dia. "Depois" grava o dia em que a pessoa dispensou, e o convite só volta no dia seguinte.
 * Não convida no mesmo dia em que o painel abriu sozinho (a pessoa acabou de ver tudo).
 */
export function deveConvidar(
  i: ImplantacaoDoPainel | null,
  dispensadoEm: string | null,
  abertas: AberturasAutomaticas,
  hoje: string,
): boolean {
  if (!i || i.completa || proximoPasso(i) === null) return false;
  if (passoEhOpcional(proximoPasso(i)!)) return false;
  if (dispensadoEm === hoje) return false;
  return !abertas.dias.includes(hoje);
}

export interface Atalho {
  /** O texto do botão (em português; o painel traduz). */
  rotulo: string;
  /** A frase que entra na conversa como se a pessoa a tivesse escrito. */
  mensagem?: string;
  /** Em vez de mandar frase: fecha o painel ou leva o cursor ao campo de mensagem. */
  acao?: "fechar" | "escrever";
}

export function atalhosDoPainel(modo: ModoDaAbertura, tela: string | null, jaSabeONegocio = false): Atalho[] {
  if (modo === "comeco" && jaSabeONegocio) {
    return [
      { rotulo: "Sim, vamos montar", mensagem: "Sim, quero montar agora a minha equipe de atendimento." },
      { rotulo: "Como você vai me ajudar?", mensagem: "Como você vai me ajudar a configurar o meu CRM?" },
      { rotulo: "Prefiro explorar sozinho", acao: "fechar" },
    ];
  }
  if (modo === "comeco") {
    return [
      { rotulo: "Como você vai me ajudar?", mensagem: "Como você vai me ajudar a configurar o meu CRM?" },
      { rotulo: "Prefiro explorar sozinho", acao: "fechar" },
    ];
  }
  if (modo === "retomada") {
    return [
      { rotulo: "Continuar a configuração", mensagem: "Quero continuar a configuração do meu CRM de onde paramos." },
      {
        rotulo: "O que já está pronto?",
        mensagem: "O que já está pronto e o que ainda falta na configuração do meu CRM?",
      },
      { rotulo: "Tirar uma dúvida", acao: "escrever" },
    ];
  }
  return [
    ...(tela
      ? [{ rotulo: "Explicar esta tela", mensagem: "Para que serve a tela {tela} e como eu uso?" } satisfies Atalho]
      : []),
    {
      rotulo: "Olhar os dados da minha conta",
      mensagem: "Pode olhar os dados da minha conta e me dizer o que está faltando ou estranho?",
    },
    { rotulo: "O que posso melhorar?", mensagem: "O que eu poderia melhorar na minha configuração hoje?" },
    { rotulo: "Tirar uma dúvida", acao: "escrever" },
  ];
}
