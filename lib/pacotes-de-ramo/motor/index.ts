/**
 * O MOTOR DOS MODELOS PRONTOS — a face pública. Rotas e capacidades do Vix
 * importam daqui, nunca dos aplicadores.
 */
export { previaDoPacote, instalarPacote } from "./instalar";
export type { ContextoDoMotor, PedidoDeInstalacao, Previa, PortasDoMotor, ResultadoDaInstalacao } from "./instalar";
export { desfazerItem, desfazerTudo, ehDonoDaConta, PALAVRA_PARA_DESFAZER_TUDO } from "./desfazer";
export type { ResultadoDoDesfazerItem, ResultadoDoDesfazerTudo, ItemDesfeito } from "./desfazer";
export { diferencaDaVersao, aplicarAtualizacao } from "./atualizar";
export type { Diferenca, ItemDaDiferenca, ResultadoDaAtualizacao } from "./atualizar";
export { comAjustes } from "./ajustes";
export type { AjusteDeResposta, AjustesDoPedido } from "./ajustes";
export { DECISOES, MOTIVOS } from "./planejar";
export type { Decisao, ItemDaPrevia, AcaoDaPrevia } from "./planejar";
export { lerInstalacoesVivas, lerInstalacaoViva, lerItens } from "./registro";
export type { LinhaDaInstalacao, LinhaDoItem } from "./registro";
