import { PaginaDeTitulos } from "../_pagina-de-titulos";

export const dynamic = "force-dynamic";

/** Financeiro › A pagar (protótipo `financeiro/`): as saídas da tela de títulos. */
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PaginaDeTitulos direcao="out" searchParams={searchParams} />;
}
