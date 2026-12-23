/**
 * A MISSÃO DE CADA PASSO DA IMPLANTAÇÃO — para onde o Vix leva, que botão acende,
 * quanto tempo leva e em que partes o passo se divide.
 *
 * Protótipo aprovado em 07/12/2026 (`docs/arvisx/prototipo/vix-painel/missao-pronto-resumo.html`):
 * "Me leva até lá" abre a tela certa, recolhe o painel num cartão de guia e acende
 * o botão; o cartão acompanha o que acontece na tela (abriu o QR, avança sozinho).
 *
 * Módulo PURO (sem React nem DOM): os botões são do catálogo fechado de
 * `lib/assistente/alvos.ts`, cuja cerca quebra o build se alguém renomear o botão.
 */
import type { PassoDaImplantacao } from "@/lib/assistente/passos";

export interface MissaoDoPasso {
  /** A tela onde o passo é feito (href do catálogo de navegação). */
  tela: string;
  /** O texto do botão que o anel acende (chave de tradução), ou nenhum. */
  botao: string | null;
  /** Quanto leva, para a pessoa decidir se faz agora. */
  tempo: string;
  /** Uma linha do que o passo entrega (já traduzida). */
  descricao: string;
  /** As partes do passo, na ordem (já traduzidas); o cartão marca a atual. */
  subpassos: string[];
  /**
   * "Faz pra mim": pedidos prontos para a pessoa tocar (já traduzidos), ou `null` quando o
   * Vix não consegue fazer o passo sozinho. Só os passos com capacidade de escrita do Vix
   * têm o botão: equipe (`equipe_pronta_instalar`), funil (`funil_montar`) e conhecimento
   * (`conhecimento_criar_perguntas`). Conectar o WhatsApp pede o celular; publicar e ver
   * atender são da pessoa. Tudo continua passando pelo cartão de confirmação.
   */
  fazPraMim: string[] | null;
}

export interface ContextoDaMissao {
  equipePronta: "ensaio" | "ativo" | null;
}

/** Tradutor: o painel passa o `t` dele; sem ele (testes, servidor) os textos saem em português. */
type Traduzir = (texto: string) => string;
const semTraducao: Traduzir = (texto) => texto;

/**
 * Os textos já saem traduzidos (`t("literal")` em cada ramo): a cerca de i18n não deixa
 * traduzir string que chega por parâmetro, e é assim que ela enxerga que são chaves fixas.
 * `botao` volta como CHAVE (o anel procura o botão pelo texto traduzido, quem traduz é ele).
 */
export function missaoDoPasso(passo: PassoDaImplantacao, ctx: ContextoDaMissao, t: Traduzir = semTraducao): MissaoDoPasso {
  switch (passo) {
    case "pacote":
      // Protótipo "Vix › Implantação": os três modos levam às telas dos Modelos
      // prontos (Me leva até lá = a lista; Faz comigo e Faz pra mim = o
      // instalador do segmento escolhido no painel). Nada é instalado pela conversa.
      return {
        tela: "/app/settings/tenant/modelos-prontos",
        botao: null,
        tempo: "6 min",
        descricao: t("Funis, campos, respostas e a Equipe de IA para o seu tipo de negócio"),
        subpassos: [t("Escolha o seu tipo de negócio"), t("Veja o que vem no modelo"), t("Instale e confira o que foi instalado")],
        fazPraMim: null,
      };
    case "agente":
      return {
        tela: "/app/ai/agents",
        botao: "Montar minha equipe em minutos",
        tempo: "5 min",
        descricao: t("Os agentes que vão atender, montados pelas suas respostas"),
        subpassos: [
          t("Clique em Montar minha equipe em minutos"),
          t("Responda as perguntas sobre o seu negócio"),
          t("Revise e instale a equipe"),
        ],
        fazPraMim: [
          t("Monta uma equipe que atende e agenda os meus clientes"),
          t("Quero um agente que responde preço e horário"),
          t("Um agente que passa para uma pessoa quando o cliente quer fechar"),
        ],
      };
    case "funil":
      // Sem botão: o funil é montado pela conversa (cartão `funil_montar`); a tela é
      // onde a pessoa vê o quadro de hoje e confere o que vai mudar.
      return {
        tela: "/app/kanban",
        botao: null,
        tempo: "2 min",
        descricao: t("As etapas por onde o seu cliente passa, do primeiro contato à venda"),
        subpassos: [
          t("Conte ao Vix como você vende"),
          t("Confira as etapas que o Vix propõe"),
          t("Confirme no cartão"),
        ],
        fazPraMim: [
          t("Monta o funil pelo que eu contei no cadastro"),
          t("O funil que já tenho está bom"),
          t("Quero um funil curto, com poucas etapas"),
        ],
      };
    case "canal":
      return {
        tela: "/app/connections",
        botao: "Conectar novo WhatsApp",
        tempo: "3 min",
        descricao: t("O número em que os clientes vão falar com você"),
        subpassos: [
          t("Clique em Conectar novo WhatsApp"),
          t("No celular: WhatsApp › Aparelhos conectados › Conectar um aparelho, e aponte para o QR"),
          t("Espere aparecer Conectado"),
        ],
        fazPraMim: null,
      };
    case "agente_publicado":
      return ctx.equipePronta === "ensaio"
        ? {
            tela: "/app/ai/equipe-pronta",
            botao: "Ativar para todos os contatos",
            tempo: "1 min",
            descricao: t("Hoje a equipe só responde os telefones de teste"),
            subpassos: [t("Confira a lista do que está pronto"), t("Clique em Ativar para todos os contatos")],
            fazPraMim: null,
          }
        : {
            tela: "/app/ai/agents",
            botao: null,
            tempo: "1 min",
            descricao: t("O agente começa a responder os seus clientes"),
            subpassos: [t("Abra o agente"), t("Clique em Publicar")],
            fazPraMim: null,
          };
    case "primeira_resposta":
      // O "ver ele atender" do wizard: só fica feito com uma resposta da IA que SAIU.
      return {
        tela: "/app/inbox",
        botao: null,
        tempo: "1 min",
        descricao: t("Mande um oi e veja o agente responder de verdade"),
        subpassos: [
          t("De um celular diferente do conectado, mande um oi para o número da empresa"),
          t("Abra a conversa que chegou no Inbox"),
          t("Veja o agente responder"),
        ],
        fazPraMim: null,
      };
    case "contatos":
      return {
        tela: "/app/contacts",
        botao: "Importar CSV",
        tempo: "2 min",
        descricao: t("Importe uma planilha ou deixe chegar pelas conversas"),
        subpassos: [t("Clique em Importar CSV"), t("Escolha a planilha e confira as colunas")],
        fazPraMim: null,
      };
    case "conhecimento":
      return {
        tela: "/app/ai/knowledge/sources",
        botao: "Adicionar material",
        tempo: "5 min",
        descricao: t("Preços, endereço, perguntas frequentes"),
        subpassos: [t("Clique em Adicionar material"), t("Envie o arquivo ou cole o texto")],
        fazPraMim: [t("Cria as perguntas frequentes pelo que eu contei do meu negócio")],
      };
    case "equipe":
      return {
        tela: "/app/team",
        botao: "Convidar membros",
        tempo: "2 min",
        descricao: t("Para quem não trabalha sozinho"),
        subpassos: [t("Clique em Convidar membros"), t("Escreva o e-mail e o papel de cada pessoa")],
        fazPraMim: null,
      };
  }
}

/** O que o cartão consegue ver na tela, sem ler conteúdo nenhum. */
export interface SinaisDaTela {
  pathname: string | null;
  /** A janela do QR do WhatsApp está aberta. */
  qrAberto: boolean;
}

/** Em qual parte do passo a pessoa está (índice em `subpassos`). */
export function subpassoAtual(passo: PassoDaImplantacao, ctx: ContextoDaMissao, sinais: SinaisDaTela): number {
  const caminho = sinais.pathname ?? "";
  if (passo === "pacote") {
    if (/^\/app\/settings\/tenant\/modelos-prontos\/[^/]+\/instalado/.test(caminho)) return 2;
    return /^\/app\/settings\/tenant\/modelos-prontos\/[^/]+/.test(caminho) ? 1 : 0;
  }
  if (passo === "canal") return sinais.qrAberto ? 1 : 0;
  if (passo === "primeira_resposta") return /^\/app\/inbox(\/|$)/.test(caminho) ? 1 : 0;
  if (passo === "agente") {
    if (caminho.startsWith("/app/ai/equipe-pronta")) return 1;
    return 0;
  }
  if (passo === "agente_publicado" && ctx.equipePronta !== "ensaio") {
    return /^\/app\/ai\/agents\/[^/]+/.test(caminho) ? 1 : 0;
  }
  return 0;
}
