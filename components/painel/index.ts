/**
 * Kit dos painéis (dashboards) do ArvisX CRM. API e exemplos: `./README.md`.
 */
export {
  GradeDoPainel,
  CelulaDoPainel,
  FaixaDeNumeros,
  type ColunasDaCelula,
} from "./GradeDoPainel";
export { CartaoDeNumero, type VariacaoDoNumero } from "./CartaoDeNumero";
export { MiniCurva, caminhoDaMiniCurva } from "./MiniCurva";
export { CartaoDoPainel } from "./CartaoDoPainel";
export { SeletorSegmentado, type OpcaoDoSeletor } from "./SeletorSegmentado";
export { Legenda, type ItemDaLegenda } from "./Legenda";
export { BarraDeProporcao, fracoesDasPartes, type ParteDaProporcao } from "./BarraDeProporcao";
export { BarrasDeRanking, largurasDoRanking, type LinhaDoRanking } from "./BarrasDeRanking";
export { BarraDeMeta, fracaoDaMeta } from "./BarraDeMeta";
export { CurvaDoPeriodo, type SerieDaCurva } from "./CurvaDoPeriodo";
export { BarrasPorDia } from "./BarrasPorDia";
export { type SerieDoPainel } from "./serie";
export { VerEmTabela } from "./VerEmTabela";
export { EstadoVazio } from "./EstadoVazio";
export { EsqueletoDoPainel } from "./EsqueletoDoPainel";
export { useFormatosDoPainel, formatosDoPainel, type FormatosDoPainel } from "./formatos";
export { CORES_DAS_SERIES, CORES_ORDINAIS, COR_ANTERIOR, COR_DA_GRADE, corDaSerie } from "./paleta";
export {
  CABECALHO_EM_CARTOES,
  CAIXA_DA_TABELA,
  CELULA_DE_NUMERO,
  CELULA_DO_NOME,
  CORPO_EM_CARTOES,
  LINHA_EM_CARTAO,
  TABELA_EM_CARTOES,
} from "./tabela-em-cartoes";
