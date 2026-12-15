"use client";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ResultadoDaSimulacao } from "@/lib/comentarios/agentes/motor/simulacao";
import {
  ROTULO_DA_ACAO,
  ROTULO_DA_CLASSE,
  ROTULO_DO_ROTEAMENTO_VAZIO,
  ROTULO_DO_VETO,
} from "@/lib/comentarios/agentes/tela";
import { CircleNotch } from "@/lib/ui/icons";

import { fraseDoErro } from "./salvar";
import type { ConexaoDaTela, VersaoDaTela } from "./tipos";

/**
 * Aba Testar (seção 9.1): cola um comentário (e, se quiser, o link do post e a
 * conexão), vê a decisão, os vetos, o texto e o traço do roteamento. Usa o
 * caminho do turno com o efeito desligado: nada é gravado nem publicado.
 * Testa o RASCUNHO quando há; senão, a versão publicada.
 */
export function AbaTestar({
  agentId,
  versao,
  conexoes,
  somenteLeitura,
}: {
  agentId: string;
  versao: VersaoDaTela | null;
  conexoes: ConexaoDaTela[];
  somenteLeitura: boolean;
}) {
  const t = useT();
  const [texto, setTexto] = useState("");
  const [link, setLink] = useState("");
  const [conexao, setConexao] = useState<string>(conexoes[0]?.id ?? "");
  const [testando, setTestando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoDaSimulacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function testar() {
    if (!versao) return;
    setTestando(true);
    setErro(null);
    setResultado(null);
    try {
      const r = await apiClient.post<{ data: ResultadoDaSimulacao }>(`/api/v1/ai/agents/${agentId}/comentarios/testar`, {
        texto,
        version_id: versao.id,
        channel_session_id: conexao === "" ? null : conexao,
        link_do_post: link.trim() === "" ? null : link.trim(),
      });
      setResultado(r.data);
    } catch (e) {
      setErro(fraseDoErro(e, t("Não foi possível testar agora. Tente de novo.")));
    } finally {
      setTestando(false);
    }
  }

  if (somenteLeitura) {
    return (
      <Card className="max-w-3xl p-4 text-sm text-muted-foreground">
        {t("Só o administrador da empresa testa o agente.")}
      </Card>
    );
  }

  const d = resultado?.decisao ?? null;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="comentario-de-teste">{t("Comentário")}</Label>
          <Textarea
            id="comentario-de-teste"
            data-testid="comentario-de-teste"
            rows={3}
            maxLength={2000}
            value={texto}
            disabled={testando}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={t("Cole aqui um comentário como o cliente escreveria")}
          />
        </div>
        <div className="flex flex-wrap gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="conexao-de-teste">{t("Conexão")}</Label>
            <select
              id="conexao-de-teste"
              className="rounded-md border bg-background p-2 text-sm"
              value={conexao}
              disabled={testando}
              onChange={(e) => setConexao(e.target.value)}
            >
              <option value="">{t("Nenhuma (sem roteamento)")}</option>
              {conexoes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-64 flex-1 flex-col gap-1">
            <Label htmlFor="link-de-teste">{t("Link do post (opcional)")}</Label>
            <Input
              id="link-de-teste"
              value={link}
              maxLength={500}
              disabled={testando}
              onChange={(e) => setLink(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            data-testid="testar-comentario"
            disabled={texto.trim() === "" || testando || !versao}
            onClick={() => void testar()}
          >
            {testando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {t("Testar")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t("Nada é publicado nem gravado. O teste usa o modelo de IA e conta no consumo de IA.")}
          </p>
        </div>
      </Card>

      {testando && (
        <Card className="flex flex-col gap-2 p-4" aria-busy="true">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}

      {resultado && (
        <Card className="flex flex-col gap-4 p-4" data-testid="resultado-do-teste">
          {resultado.roteamento && (
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">{t("Roteamento")}</h3>
              <p className="text-sm" data-testid="resultado-do-roteamento">
                {resultado.este_agente_atende
                  ? t("Nesta conexão, o comentário iria para este agente.")
                  : resultado.roteamento.atende
                    ? t("Nesta conexão, o comentário iria para outro agente de comentários.")
                    : t(ROTULO_DO_ROTEAMENTO_VAZIO[resultado.roteamento.motivo] ?? resultado.roteamento.motivo)}
              </p>
            </div>
          )}

          {resultado.parou_em === "orcamento" ? (
            <p className="text-sm" role="status">
              {t("O limite mensal de IA foi atingido: o agente não decidiria agora, e o comentário ficaria com a equipe.")}
            </p>
          ) : (
            d && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-medium">{t("Decisão")}</h3>
                  <Badge variant="neutral" data-testid="classe-do-teste">
                    {t(ROTULO_DA_CLASSE[d.classe] ?? d.classe)}
                  </Badge>
                  {resultado.parou_em === "pre_filtro" && (
                    <Badge variant="info">{t("Decidido sem o modelo")}</Badge>
                  )}
                </div>
                <p className="text-sm" data-testid="acoes-do-teste">
                  <span className="text-muted-foreground">{t("O agente faria:")}</span>{" "}
                  {d.acoes.length === 0 ? t("nada") : d.acoes.map((a) => t(ROTULO_DA_ACAO[a])).join(", ")}
                </p>
                {d.texto_publico && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">{t("Resposta pública")}</span>
                    <p className="whitespace-pre-wrap rounded-md border p-3 text-sm" data-testid="texto-publico-do-teste">
                      {d.texto_publico}
                    </p>
                  </div>
                )}
                {d.texto_privado && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">{t("Mensagem privada")}</span>
                    <p className="whitespace-pre-wrap rounded-md border p-3 text-sm">{d.texto_privado}</p>
                  </div>
                )}
                {d.veto && (
                  <p
                    className="rounded-md border border-warning/40 bg-warning-bg p-3 text-sm"
                    role="status"
                    data-testid="veto-do-teste"
                  >
                    {t(ROTULO_DO_VETO[d.veto] ?? d.veto)}
                  </p>
                )}
                {d.removidas.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t("Tirado porque está desligado em Ações:")}{" "}
                    {d.removidas.map((r) => t(ROTULO_DA_ACAO[r.acao])).join(", ")}
                  </p>
                )}
                {d.motivo && (
                  <p className="text-xs text-muted-foreground">
                    {t("Motivo:")} {d.motivo}
                  </p>
                )}
              </div>
            )
          )}

          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">{t("Etapas do teste")}</summary>
            <ol className="mt-2 flex flex-col gap-1 font-mono">
              {resultado.etapas.map((e, i) => (
                <li key={`${e.nome}-${i}`}>
                  {e.nome} · {e.estado}
                  {e.detalhe ? ` · ${e.detalhe}` : ""}
                </li>
              ))}
            </ol>
          </details>
        </Card>
      )}
    </div>
  );
}
