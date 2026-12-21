"use client";
import type { ReactNode } from "react";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { AvisoSemSmtp } from "./AvisoSemSmtp";

/**
 * Cabeçalho das telas do admin como o `X.pg` do protótipo aprovado: título,
 * subtítulo e ações, e logo abaixo o aviso "Sem SMTP configurado" quando vale.
 */
export function CabecalhoDoAdmin(props: {
  titulo: ReactNode;
  sub?: ReactNode;
  acoes?: ReactNode;
  antes?: ReactNode;
  semAvisoSmtp?: boolean;
}) {
  const { semAvisoSmtp, ...resto } = props;
  return (
    <>
      <CabecalhoDaPagina {...resto} />
      {semAvisoSmtp ? null : <AvisoSemSmtp />}
    </>
  );
}
