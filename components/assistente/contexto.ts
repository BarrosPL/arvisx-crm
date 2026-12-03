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
  type PassoDaImplantacao,
  type SituacaoDoPasso,
} from "@/lib/assistente/passos";

/** O pedaço do estado da implantação que o painel recebe (só o administrador recebe). */
export interface ImplantacaoDoPainel {
  completa: boolean;
  feitos: number;
  total: number;
  passos?: { passo: PassoDaImplantacao; situacao: SituacaoDoPasso }[];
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

/** O primeiro passo que falta, na ordem em que a conta costuma ser montada. */
export function proximoPasso(i: ImplantacaoDoPainel | null): PassoDaImplantacao | null {
  if (!i?.passos) return null;
  for (const passo of PASSOS_DA_IMPLANTACAO) {
    if (i.passos.find((p) => p.passo === passo)?.situacao === "pendente") return passo;
  }
  return null;
}

/** comeco: conta nova; retomada: já avançou e falta coisa; comum: pronta, sem permissão de admin ou sem leitura. */
export type ModoDaAbertura = "comeco" | "retomada" | "comum";

export function modoDaAbertura(i: ImplantacaoDoPainel | null): ModoDaAbertura {
  if (!i || i.completa) return "comum";
  return i.feitos === 0 ? "comeco" : "retomada";
}

export interface Atalho {
  /** O texto do botão (em português; o painel traduz). */
  rotulo: string;
  /** A frase que entra na conversa como se a pessoa a tivesse escrito. */
  mensagem?: string;
  /** Em vez de mandar frase: fecha o painel ou leva o cursor ao campo de mensagem. */
  acao?: "fechar" | "escrever";
}

export function atalhosDoPainel(modo: ModoDaAbertura, tela: string | null): Atalho[] {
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
