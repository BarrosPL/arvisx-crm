/**
 * Capacidades do FINANCEIRO — os lançamentos do caixa (`financial_entries`), núcleo.
 *
 * Não têm `modulo` nem `capacidade`: o caixa é do núcleo (não é a Comanda, que é
 * módulo). Pacote `organizar`, e todas `manual`: ligar o pacote NÃO liga o
 * financeiro — dinheiro é decisão uma a uma, e capacidade que o agente da casa só
 * usa fora do atendimento não deve ocupar vaga do teto por agente.
 *
 * Baixa e estorno são `atencao`, e não `critico`, por medida e não por opinião: a
 * crítica reserva vaga ao ligar o pacote, e `organizar` sozinho passaria do teto
 * por agente (`pacote-reserva-vaga-da-critica.test.ts`: 32 > 31). O efeito que a
 * marca crítica daria — nunca entrar pelo interruptor do pacote — vem de `manual`.
 *
 * As escritas exigem, no token de integração, a permissão `area.financeiro.escrita`
 * (ver `lib/mcp/tools/financeiro.ts`).
 */
import { declararTools } from "./tipos";

export const TOOLS_FINANCEIRO = declararTools([
  {
    name: "financeiro_contas_e_categorias",
    category: "read",
    rotulo: "Ver as contas e as categorias do financeiro",
    explicacao:
      "Mostra as contas da empresa (caixa, banco) e as categorias de entrada e de saída, para a IA escolher a certa antes de registrar um valor.",
    oQueToca: "Financeiro",
    risco: "seguro",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_resumo",
    category: "read",
    rotulo: "Ver o resumo do financeiro no período",
    explicacao:
      "Mostra quanto entrou, quanto saiu e o saldo do período, separado por moeda — os mesmos números da tela Faturamento.",
    oQueToca: "Financeiro",
    risco: "seguro",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_listar_lancamentos",
    category: "read",
    rotulo: "Ver as contas a pagar e a receber",
    explicacao:
      "Mostra os lançamentos do financeiro com valor, data e situação (pendente, pago ou vencido), para a IA saber o que está em aberto.",
    oQueToca: "Financeiro",
    risco: "seguro",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_lancar",
    category: "write",
    rotulo: "Registrar uma conta a pagar ou a receber",
    explicacao:
      "Cria um lançamento no financeiro, na moeda da conta escolhida (uma conta em euro lança em euro). Depois de marcado como pago ele não muda mais; para desfazer, só com estorno.",
    oQueToca: "Financeiro",
    risco: "atencao",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_dar_baixa",
    category: "write",
    rotulo: "Marcar uma conta como paga",
    explicacao:
      "Dá baixa num lançamento pendente, que passa a contar no saldo. Não tem volta: um pagamento registrado errado só se desfaz com estorno.",
    oQueToca: "Financeiro",
    risco: "atencao",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_estornar",
    category: "write",
    rotulo: "Estornar um pagamento",
    explicacao:
      "Registra um lançamento contrário a um pagamento já feito, que volta o saldo ao que era. O lançamento original continua no histórico.",
    oQueToca: "Financeiro",
    risco: "atencao",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_editar_pendente",
    category: "write",
    rotulo: "Corrigir o vencimento de uma conta em aberto",
    explicacao:
      "Muda o vencimento ou a descrição de um lançamento que ainda não foi pago. Pago não muda.",
    oQueToca: "Financeiro",
    risco: "atencao",
    pacotes: ["organizar"],
    manual: true,
  },
  {
    name: "financeiro_cancelar",
    category: "write",
    rotulo: "Cancelar uma conta em aberto",
    explicacao:
      "Tira um lançamento que ainda não foi pago; o registro de auditoria guarda que ele existiu. Pago só se desfaz com estorno.",
    oQueToca: "Financeiro",
    risco: "atencao",
    pacotes: ["organizar"],
    manual: true,
  },
]);
