"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useCallback, useState } from "react";

import { BotaoMaisAbas, listaDeAbasSegmentadaNoCelular } from "@/components/area/FolhaDeOpcoes";
import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

import { AbaConexao } from "./AbaConexao";
import { AbaDados } from "./AbaDados";
import { AbaFunilEJornada } from "./AbaFunilEJornada";
import { AbaTradutor } from "./AbaTradutor";
import { EstadoDaConexaoDoHotel } from "./ListaDeHoteis";
import { URL_DOS_HOTEIS, type HotelDetalhado } from "./tipos";

/**
 * O detalhe do hotel, em quatro abas: Dados · Conexão · Tradutor · Funil e
 * jornada. As abas só montam depois que o hotel chegou (as abas do Radix geram
 * ids no cliente; montar no SSR desalinha a hidratação — mesmo padrão de
 * `WebhooksClient`).
 */
export function DetalheDoHotel({ id }: { id: string }) {
  const t = useT();
  const consulta = useQuery({
    queryKey: ["hotelaria", "hotel", id],
    queryFn: async () => (await apiClient.get<{ data: HotelDetalhado }>(`${URL_DOS_HOTEIS}/${id}`)).data,
  });
  const hotel = consulta.data;
  const { refetch } = consulta;
  const recarregar = useCallback(async () => {
    await refetch();
  }, [refetch]);
  const [aba, setAba] = useState("dados");
  const abas = [
    { valor: "dados", rotulo: t("Dados") },
    { valor: "conexao", rotulo: t("Conexão") },
    { valor: "tradutor", rotulo: t("Tradutor") },
    { valor: "funil", rotulo: t("Funil e jornada") },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      {/* Celular (protótipo `#/hotelaria/hoteis/<id>`): barra da sub-tela com
          voltar e o nome; abas em segmentado com "Mais abas". */}
      <BarraDaSubtela voltar={{ href: "/app/hotelaria/hoteis", rotulo: t("Hotéis") }} titulo={hotel?.nome ?? ""} />
      <Link className="text-sm text-text-muted hover:underline max-lg:hidden" href="/app/hotelaria/hoteis">
        {t("← Hotéis")}
      </Link>
      {consulta.isError ? (
        <Card className="p-6 text-sm text-warning-fg">{t("Não consegui carregar o hotel agora. Recarregue a página.")}</Card>
      ) : !hotel ? (
        <Card className="p-6 text-sm text-text-muted">{t("Carregando…")}</Card>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight max-lg:sr-only lg:text-4xl lg:leading-[1.05]">{hotel.nome}</h1>
            <EstadoDaConexaoDoHotel hotel={hotel} />
          </div>
          <Tabs value={aba} onValueChange={setAba}>
            <TabsList className={listaDeAbasSegmentadaNoCelular(3)}>
              {abas.map((a) => (
                <TabsTrigger key={a.valor} value={a.valor}>
                  {a.rotulo}
                </TabsTrigger>
              ))}
              <BotaoMaisAbas
                testId="hotel-mais-abas"
                aoEscolher={setAba}
                abas={abas.map((a) => ({ ...a, atual: a.valor === aba }))}
              />
            </TabsList>
            <TabsContent value="dados">
              <AbaDados hotel={hotel} aoSalvar={recarregar} />
            </TabsContent>
            <TabsContent value="conexao">
              <AbaConexao hotel={hotel} />
            </TabsContent>
            <TabsContent value="tradutor">
              <AbaTradutor hotel={hotel} aoMudar={recarregar} />
            </TabsContent>
            <TabsContent value="funil">
              <AbaFunilEJornada hotel={hotel} aoMudar={recarregar} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
