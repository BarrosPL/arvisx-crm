"use client";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { RegraDaTela } from "@/lib/comentarios/agentes/servidor";
import { linhasDaLista } from "@/lib/comentarios/agentes/tela";
import {
  PRIORIDADE_MAXIMA,
  PRIORIDADE_MINIMA,
  PRIORIDADE_PADRAO,
  TETO_DE_ITENS_POR_FILTRO,
} from "@/lib/comentarios/agentes/vocabulario";
import { CircleNotch } from "@/lib/ui/icons";

import { fraseDoErro } from "./salvar";
import type { ConexaoDaTela } from "./tipos";

/**
 * O modal da regra de roteamento numa conexão: padrão (pega o que nenhuma
 * outra regra pegar; uma por conexão) OU filtros por publicação, anúncio e
 * palavra, com prioridade. Os limites são os do schema
 * (`regraDeRoteamentoSchema`): até 50 itens por filtro, prioridade de 1 a 1000.
 */
export function RegraDialog({
  agentId,
  conexao,
  regra,
  outroTemPadrao,
  onFechar,
  onSalvou,
}: {
  agentId: string;
  conexao: ConexaoDaTela;
  regra: RegraDaTela | null;
  outroTemPadrao: boolean;
  onFechar: () => void;
  onSalvou: () => void;
}) {
  const t = useT();
  const [padrao, setPadrao] = useState(regra?.padrao ?? !outroTemPadrao);
  const [prioridade, setPrioridade] = useState(String(regra?.prioridade ?? PRIORIDADE_PADRAO));
  const [publicacoes, setPublicacoes] = useState((regra?.filtro_publicacoes ?? []).join("\n"));
  const [anuncios, setAnuncios] = useState((regra?.filtro_anuncios ?? []).join("\n"));
  const [palavras, setPalavras] = useState((regra?.filtro_palavras ?? []).join("\n"));
  const [salvando, setSalvando] = useState(false);

  const listas = {
    filtro_publicacoes: linhasDaLista(publicacoes),
    filtro_anuncios: linhasDaLista(anuncios),
    filtro_palavras: linhasDaLista(palavras),
  };
  const numero = Number(prioridade);
  const prioridadeOk = Number.isInteger(numero) && numero >= PRIORIDADE_MINIMA && numero <= PRIORIDADE_MAXIMA;
  const temFiltro = Object.values(listas).some((l) => l.length > 0);
  const listaGrande = Object.values(listas).some((l) => l.length > TETO_DE_ITENS_POR_FILTRO);
  const valido = prioridadeOk && !listaGrande && (padrao || temFiltro);

  async function salvar() {
    setSalvando(true);
    const corpo = {
      channel_session_id: conexao.id,
      padrao,
      prioridade: numero,
      ...(padrao ? { filtro_publicacoes: [], filtro_anuncios: [], filtro_palavras: [] } : listas),
    };
    try {
      if (regra) {
        await apiClient.patch(`/api/v1/ai/agents/${agentId}/comentarios/regras/${regra.id}`, {
          ...corpo,
          revision: regra.revision,
        });
      } else {
        await apiClient.post(`/api/v1/ai/agents/${agentId}/comentarios/regras`, corpo);
      }
      toast.success(t("Regra salva. Já vale para os próximos comentários."));
      onSalvou();
    } catch (erro) {
      toast.error(fraseDoErro(erro, t("Não foi possível salvar a regra. Tente de novo.")));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !salvando && onFechar()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{conexao.nome}</DialogTitle>
          <DialogDescription>{t("Quais comentários desta conexão vão para este agente.")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <Switch
              id="regra-padrao"
              data-testid="regra-padrao"
              checked={padrao}
              disabled={salvando || (outroTemPadrao && !regra?.padrao)}
              onCheckedChange={setPadrao}
            />
            <div className="flex flex-col">
              <Label htmlFor="regra-padrao">{t("Regra padrão")}</Label>
              <p className="text-xs text-muted-foreground">
                {outroTemPadrao && !regra?.padrao
                  ? t("Outro agente já é o padrão desta conexão. Use filtros para este.")
                  : t("Pega todos os comentários desta conexão que nenhuma regra com filtro pegar.")}
              </p>
            </div>
          </div>

          {!padrao && (
            <>
              <div className="flex flex-col gap-1">
                <Label htmlFor="regra-prioridade">{t("Prioridade")}</Label>
                <Input
                  id="regra-prioridade"
                  type="number"
                  min={PRIORIDADE_MINIMA}
                  max={PRIORIDADE_MAXIMA}
                  className="w-32"
                  value={prioridade}
                  disabled={salvando}
                  onChange={(e) => setPrioridade(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">{t("1 vem antes de 2. Use de 1 a 1000.")}</p>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="regra-palavras">{t("Palavras")}</Label>
                <Textarea
                  id="regra-palavras"
                  data-testid="regra-palavras"
                  rows={3}
                  value={palavras}
                  disabled={salvando}
                  onChange={(e) => setPalavras(e.target.value)}
                  placeholder={t("uma por linha")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("O comentário que tiver uma destas palavras (sem diferença de acento ou maiúscula) vai para este agente.")}
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="regra-publicacoes">{t("Publicações")}</Label>
                <Textarea
                  id="regra-publicacoes"
                  rows={2}
                  value={publicacoes}
                  disabled={salvando}
                  onChange={(e) => setPublicacoes(e.target.value)}
                  placeholder={t("o código de cada publicação, um por linha")}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="regra-anuncios">{t("Anúncios")}</Label>
                <Textarea
                  id="regra-anuncios"
                  rows={2}
                  value={anuncios}
                  disabled={salvando}
                  onChange={(e) => setAnuncios(e.target.value)}
                  placeholder={t("o código de cada anúncio, um por linha")}
                />
              </div>
              {!temFiltro && (
                <p className="text-xs text-destructive">{t("Preencha pelo menos um filtro, ou marque como regra padrão.")}</p>
              )}
              {listaGrande && <p className="text-xs text-destructive">{t("Cada filtro aceita até 50 itens.")}</p>}
              {!prioridadeOk && <p className="text-xs text-destructive">{t("Use uma prioridade de 1 a 1000.")}</p>}
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={salvando} onClick={onFechar}>
            {t("Cancelar")}
          </Button>
          <Button data-testid="salvar-regra" disabled={!valido || salvando} onClick={() => void salvar()}>
            {salvando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {t("Salvar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
