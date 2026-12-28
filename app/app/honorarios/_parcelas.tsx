"use client";
/**
 * Parcelas de um contrato de honorários — o calendário de pagamento.
 *
 * Pagar NÃO cria uma tabela de "pagamento" própria do módulo (DIRC "integrar"):
 * a rota cria um `financial_entries` do caixa núcleo e liga por
 * `financial_entry_id`. Por isso pagar pede uma CONTA, a mesma lista do
 * catálogo financeiro usada em Faturamento.
 *
 * Desenho do protótipo `#/honorarios`: cartão "Parcelas — <contrato>" com a
 * tabela Parcela · Valor · Vence e, na linha, "Pagar com conta" (modal que pede
 * a conta); embaixo, "Adicionar parcela" em largura toda (modal também).
 */
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useMoedaDaOrgAtiva } from "@/hooks/auth/AuthProvider";
import { BolinhaDaEtiqueta } from "@/components/ui/kit-do-prototipo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { apiClient } from "@/lib/api/client";
import { MOEDA_PADRAO, parseReaisToCents } from "@/lib/money";
import { randomId } from "@/lib/random-id";
import { Plus } from "@/lib/ui/icons";

import { CLASSE_DO_CONTROLE, valorSemCentavosZerados } from "./_controle";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
type Parcela = {
  id: string;
  contrato_id: string;
  numero: number;
  vencimento: string;
  valor_cents: number;
  /** A moeda da própria parcela (#3379): a da organização quando ela nasceu. */
  currency: string;
  financial_entry_id: string | null;
  status: "pendente" | "pago";
};

type Conta = { id: string; name: string };

export function Parcelas({
  contratoId,
  nomeDoContrato,
  podeGerenciar,
}: {
  contratoId: string;
  nomeDoContrato: string;
  podeGerenciar: boolean;
}) {
  const t = useT();
  const tagDoIdioma = useTagDeIdioma();
  const qc = useQueryClient();
  const [adicionando, setAdicionando] = useState(false);
  // Protótipo `#/honorarios`: o cartão mostra só a próxima parcela a pagar. As
  // demais (pagas e futuras) mudaram de lugar para "Ver todas as parcelas".
  const [todas, setTodas] = useState(false);
  const [pagando, setPagando] = useState<Parcela | null>(null);

  const parcelas = useQuery({
    queryKey: ["honorarios", "parcelas", contratoId],
    queryFn: async () =>
      (
        await apiClient.get<{ data: Parcela[] }>(
          `/api/v1/honorarios/contratos/${contratoId}/parcelas`,
        )
      ).data,
  });

  const contas = useQuery({
    queryKey: ["financeiro", "catalogo", "contas"],
    queryFn: async () => (await apiClient.get<{ data: Conta[] }>("/api/v1/financeiro/catalogo/contas")).data,
    enabled: podeGerenciar,
  });

  // A tabela de contratos mostra "x de y pagas": ela relê junto.
  const recarregar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["honorarios", "parcelas", contratoId] }),
      qc.invalidateQueries({ queryKey: ["honorarios", "contratos"] }),
    ]);

  const criar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.post(`/api/v1/honorarios/contratos/${contratoId}/parcelas`, corpo),
    onSuccess: async () => {
      setAdicionando(false);
      await recarregar();
    },
    onError: showApiError,
  });

  // Uma chave por (parcela, conta) enquanto o pagamento não termina: o segundo
  // clique, ou o retry depois de a rede cair, leva a MESMA chave e o servidor
  // devolve o recibo do primeiro em vez de lançar de novo no caixa.
  const chavesDoPagamento = useRef(new Map<string, string>());
  const chaveDoPagamento = (id: string, contaId: string) => {
    const alvo = `${id}:${contaId}`;
    let chave = chavesDoPagamento.current.get(alvo);
    if (!chave) {
      chave = randomId();
      chavesDoPagamento.current.set(alvo, chave);
    }
    return chave;
  };

  const pagar = useMutation({
    mutationFn: ({ id, contaId }: { id: string; contaId: string }) =>
      apiClient.post(
        `/api/v1/honorarios/parcelas/${id}/pagar`,
        { account_id: contaId },
        { idempotencyKey: chaveDoPagamento(id, contaId) },
      ),
    onSuccess: async (_resposta, { id, contaId }) => {
      chavesDoPagamento.current.delete(`${id}:${contaId}`);
      setPagando(null);
      await recarregar();
    },
    onError: showApiError,
  });

  const lista = parcelas.data ?? [];
  const proxima = lista.find((p) => p.status !== "pago") ?? null;
  // Tudo pago: não há "próxima", e o cartão mostra a lista inteira.
  const visiveis = todas || !proxima ? lista : [proxima];
  const total = lista.length;
  const proximoNumero = lista.reduce((max, p) => Math.max(max, p.numero), 0) + 1;
  const diaMes = (iso: string) =>
    new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(tagDoIdioma, { day: "2-digit", month: "2-digit" });

  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-base font-bold">
        {t("Parcelas")} — {nomeDoContrato}
      </h2>

      {parcelas.isPending ? (
        <p role="status">{t("Carregando…")}</p>
      ) : !parcelas.data ? (
        <Button type="button" onClick={() => void parcelas.refetch()} disabled={parcelas.isFetching}>
          {t("Tentar novamente")}
        </Button>
      ) : lista.length === 0 ? (
        <p className="text-sm text-text-muted">{t("Nenhuma parcela ainda.")}</p>
      ) : (
        <div className="overflow-hidden rounded-md border border-border">
          <Table className={TABELA_LISTA_NO_CELULAR}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Parcela")}</TableHead>
                <TableHead className="text-right">{t("Valor")}</TableHead>
                <TableHead>{t("Vence")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiveis.map((p) => (
                <TableRow key={p.id} data-testid={`parcela-${p.id}`}>
                  <TableCell className="tabular-nums">
                    {p.numero}/{Math.max(total, p.numero)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{valorSemCentavosZerados(p.valor_cents, p.currency)}</TableCell>
                  <TableCell className="tabular-nums">{diaMes(p.vencimento)}</TableCell>
                  <TableCell>
                    {p.status === "pago" ? (
                      <Badge variant="success">
                        <BolinhaDaEtiqueta />
                        {t("Pago")}
                      </Badge>
                    ) : podeGerenciar ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPagando(p)}
                        data-testid={`pagar-parcela-${p.id}`}
                      >
                        {t("Pagar com conta")}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {proxima && lista.length > 1 ? (
        <button
          type="button"
          onClick={() => setTodas((v) => !v)}
          className="self-start text-[13px] font-semibold text-text underline underline-offset-2"
          data-testid="ver-todas-as-parcelas"
        >
          {todas ? t("Ver só a próxima parcela") : `${t("Ver todas as parcelas")} (${lista.length})`}
        </button>
      ) : null}

      {podeGerenciar && parcelas.data ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => setAdicionando(true)}
          data-testid="abrir-adicionar-parcela"
        >
          <Plus aria-hidden />
          {t("Adicionar parcela")}
        </Button>
      ) : null}

      {adicionando ? (
        <ModalDeParcela
          proximoNumero={proximoNumero}
          criando={criar.isPending}
          onFechar={() => setAdicionando(false)}
          onCriar={(corpo, onSuccess) => criar.mutate(corpo, { onSuccess })}
        />
      ) : null}

      {pagando ? (
        <ModalDePagamento
          titulo={`${t("Pagar parcela")} ${pagando.numero}/${Math.max(total, pagando.numero)}`}
          contas={contas.data ?? []}
          pagando={pagar.isPending}
          onFechar={() => setPagando(null)}
          onPagar={(contaId) => pagar.mutate({ id: pagando.id, contaId })}
        />
      ) : null}
    </Card>
  );
}

function ModalDePagamento({
  titulo,
  contas,
  pagando,
  onFechar,
  onPagar,
}: {
  titulo: string;
  contas: Conta[];
  pagando: boolean;
  onFechar: () => void;
  onPagar: (contaId: string) => void;
}) {
  const t = useT();
  const [contaId, setContaId] = useState("");
  return (
    <Dialog open onOpenChange={(aberto) => (aberto ? undefined : onFechar())}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
        </DialogHeader>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
          {t("Conta para receber o pagamento")}
          <select
            value={contaId}
            data-testid="parcela-conta"
            onChange={(e) => setContaId(e.target.value)}
            className={CLASSE_DO_CONTROLE}
          >
            <option value="">{t("Escolha")}</option>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar}>
            {t("Cancelar")}
          </Button>
          <Button
            type="button"
            disabled={!contaId || pagando}
            onClick={() => onPagar(contaId)}
            data-testid="confirmar-pagamento"
          >
            {t("Pagar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ModalDeParcela({
  proximoNumero,
  criando,
  onFechar,
  onCriar,
}: {
  proximoNumero: number;
  criando: boolean;
  onFechar: () => void;
  onCriar: (corpo: Record<string, unknown>, onSuccess: () => void) => void;
}) {
  const t = useT();
  const [numeroManual, setNumeroManual] = useState<string | null>(null);
  const numero = numeroManual ?? String(proximoNumero);
  const [vencimento, setVencimento] = useState("");
  const [valor, setValor] = useState("");

  // A moeda da organização é a régua do valor digitado (#3367): em dólar `1,300`
  // é mil e trezentos. O leitor de sessão é a mesma coluna
  // (`organizations.currency`) que `moedaDaOrganizacao` lê no servidor para
  // GRAVAR a parcela (#3379) — a régua de quem digita e a unidade da linha são a
  // mesma, senão o número sai certo e o rótulo errado.
  const moeda = useMoedaDaOrgAtiva() ?? MOEDA_PADRAO;
  const cents = parseReaisToCents(valor, moeda);
  const pode = !criando && Number(numero) > 0 && vencimento !== "" && cents !== null;

  return (
    <Dialog open onOpenChange={(aberto) => (aberto ? undefined : onFechar())}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{t("Adicionar parcela")}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pode) return;
            onCriar({ numero: Number(numero), vencimento, valor_cents: cents }, () => {
              setNumeroManual(null);
              setVencimento("");
              setValor("");
            });
          }}
        >
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("Número")}
            <Input
              value={numero}
              type="number"
              min={1}
              data-testid="parcela-numero"
              disabled={criando}
              onChange={(e) => setNumeroManual(e.target.value)}
              className="font-normal"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("Vencimento")}
            <Input
              type="date"
              value={vencimento}
              data-testid="parcela-vencimento"
              disabled={criando}
              onChange={(e) => setVencimento(e.target.value)}
              className="font-normal"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("Valor")}
            <Input
              value={valor}
              inputMode="decimal"
              placeholder="0,00"
              data-testid="parcela-valor"
              disabled={criando}
              onChange={(e) => setValor(e.target.value)}
              className="font-normal"
            />
          </label>
          <DialogFooter className="sm:col-span-3">
            <Button type="button" variant="outline" onClick={onFechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!pode} data-testid="criar-parcela">
              {t("Adicionar parcela")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
