/**
 * A situação dos títulos (A receber / A pagar) e a leitura do `?situacao=` da URL.
 *
 * Mora FORA de `_titulos.tsx` porque aquele módulo é `"use client"`, e a página
 * (`_pagina-de-titulos.tsx`, componente de servidor) lê o filtro da URL antes da
 * primeira pintura: chamar uma função exportada de módulo client a partir do
 * servidor lança "Attempted to call situacaoDaUrl() from the server" e a tela
 * cai em "Algo deu errado".
 */
export type SituacaoDosTitulos = "aberto" | "vencidos" | "pagos" | "todos";

/** O `?situacao=` da URL (os links da ficha e dos números da Visão geral). */
export function situacaoDaUrl(valor: string | string[] | undefined): SituacaoDosTitulos {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return v === "vencidos" || v === "pagos" || v === "todos" ? v : "aberto";
}
