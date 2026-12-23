"use client";

/**
 * O cadastro da meta mensal (issue #3025, fatia 1; meta em VALOR na #4796).
 *
 * ─── O que a pessoa escolhe aqui ───────────────────────────────────────────
 * O MÊS, o INDICADOR (quantidade de vendas ganhas ou valor vendido) e de QUEM
 * é a meta (a empresa inteira, um funil ou um vendedor). Funil e vendedor
 * moram no MESMO seletor de propósito: a meta é de um ou de outro, nunca dos
 * dois (`crm_metas_dono_ou_funil`), e um seletor só não deixa montar a
 * combinação que o banco recusaria (#4796). O valor é digitado na moeda da
 * organização e convertido para CENTAVOS ao salvar: é a unidade de
 * `crm_leads.value_cents`, a mesma que a rota soma.
 *
 * ─── O default não muda o número de quem já usa ────────────────────────────
 * O indicador começa em "quantidade", que é o que a meta antiga — gravada antes
 * deste campo existir — significa. Quem nunca abriu esta tela continua vendo
 * exatamente o mesmo percentual de antes.
 *
 * ─── Só quem ESTÁ na equipe pode ter meta ─────────────────────────────────
 * O seletor oferece só quem tem o vínculo vivo (`revoked_at` nulo), a mesma
 * régua da action (#4986): oferecer um revogado era convidar a pessoa a salvar
 * para ser recusada.
 *
 * ─── Cada recusa vira uma frase que diz O QUE FAZER ────────────────────────
 * "forbidden_role" mandaria um atendente tentar de novo para falhar igual,
 * então ela diz quem pode.
 */
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { definirMetaMensal } from "@/app/actions/settings/definirMetaMensal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/hooks/i18n/useT";
import { useTeamMembers } from "@/hooks/team/useTeamMembers";
import { apiClient } from "@/lib/api/client";
import { janelaDoMes } from "@/lib/metas/periodo";
import { simboloDaMoeda } from "@/lib/money";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { cn } from "@/lib/utils";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
const ERRO_EM_PORTUGUES: Record<string, string> = {
  validation_failed: "Confira os campos: o mês e o alvo precisam estar preenchidos.",
  vendedor_fora_da_equipe:
    "Essa pessoa não faz mais parte da equipe. Escolha outra pessoa ou a empresa.",
  funil_invalido: "Esse funil não está mais disponível. Recarregue a página e escolha outro.",
  unauthenticated: "Sua sessão expirou. Entre de novo.",
  forbidden_tenant: "Você não está em nenhuma organização ativa.",
  forbidden_role: "Só quem administra a empresa pode definir a meta.",
  erro_ao_gravar: "Não consegui gravar a meta agora. Tente de novo em instantes.",
};

const EMPRESA = "__empresa__";
const INDICADORES: readonly IndicadorDaMeta[] = ["vendas_ganhas", "valor_vendido"];
/** Prefixo do valor do seletor quando o dono da meta é um FUNIL (o vendedor é o id puro). */
const FUNIL = "funil:";

export type IndicadorDaMeta = "vendas_ganhas" | "valor_vendido";

/** A meta já gravada, como a página entrega para o formulário. */
export interface MetaGravada {
  /** 'YYYY-MM' da meta; ausente = o mês que a página abriu (`mes`). */
  periodo?: string;
  indicador: IndicadorDaMeta;
  vendedor_id: string | null;
  /** Funil da meta (#4796); ausente nas metas de empresa e de vendedor. */
  pipeline_id?: string | null;
  /** Quantidade em vendas, ou valor em CENTAVOS. */
  alvo: number;
}

/** "R$", "€"… — código que o `Intl` recusa vira o próprio código, sem derrubar a tela. */
function simboloOuCodigo(moeda: string): string {
  try {
    return simboloDaMoeda(moeda);
  } catch {
    return moeda;
  }
}

export function FormularioDaMeta({
  mes,
  metas,
  moeda,
  funis = [],
}: {
  mes: string;
  /** `null` = a página não conseguiu ler: o formulário lê sozinho, em vez de mostrar "sem meta". */
  metas: readonly MetaGravada[] | null;
  /** Moeda da organização (ISO-4217): a unidade do alvo em valor, a mesma de `value_cents`. */
  moeda: string;
  /** Os funis em uso (não arquivados) da organização, que podem ter meta própria. */
  funis?: ReadonlyArray<{ id: string; name: string }>;
}) {
  const t = useT();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const equipe = useTeamMembers();

  const [periodo, setPeriodo] = useState(mes);
  // As metas gravadas do mês que está NA TELA. A página entrega as do mês em que
  // abriu; trocar o mês lê as daquele mês (#4796) — antes, o alvo deste mês
  // aparecia no campo do outro, e salvar gravava esse número lá.
  // As do mês em que a página abriu vêm por prop só na PRIMEIRA pintura; daí em
  // diante todo mês — inclusive esse — vem da última leitura, e trocar de mês
  // ou salvar descarta a leitura (`null` = ainda não chegou: o campo e o salvar
  // ficam travados).
  const [lidas, setLidas] = useState<{ periodo: string; metas: readonly MetaGravada[] } | null>(
    () => (metas ? { periodo: mes, metas } : null),
  );
  const [falhaAoLer, setFalhaAoLer] = useState<string | null>(null);
  const metasDoPeriodo: readonly MetaGravada[] | null =
    lidas?.periodo === periodo ? lidas.metas : null;
  const mesLido = metasDoPeriodo !== null;
  const erroAoLer = falhaAoLer === periodo && metasDoPeriodo === null;
  const lendo = metasDoPeriodo === null && !erroAoLer;
  // Cada "Tentar de novo" é uma leitura nova do mesmo mês.
  const [tentativa, setTentativa] = useState(0);

  /**
   * Trocar o mês descarta o que se leu de OUTRO mês: voltar a ele relê, em vez
   * de reaproveitar um número que outra pessoa pode ter corrigido nesse meio
   * tempo — salvar em cima dele desfaria a correção.
   */
  function trocarMes(novo: string) {
    setPeriodo(novo);
    setLidas(null);
    setFalhaAoLer(null);
  }
  const [indicador, setIndicador] = useState<IndicadorDaMeta>("vendas_ganhas");
  const [vendedor, setVendedor] = useState<string>(EMPRESA);
  const [alvo, setAlvo] = useState("");
  // Protótipo `#/funil/configurar/metas`: os dois números lado a lado. O do
  // indicador escolhido é o obrigatório; o do outro indicador é opcional e,
  // preenchido, grava a meta dele no mesmo salvar (a mesma action, duas vezes).
  const [outro, setOutro] = useState("");
  // O que o campo opcional mostrava ao ser reposto: só grava se a pessoa mudou.
  const [outroGravado, setOutroGravado] = useState("");
  // Quem o servidor recusou como fora da equipe: some do seletor na hora, sem
  // esperar a lista da equipe voltar (#4986). Vale só enquanto a lista na tela é
  // a MESMA da recusa — quando a lista recarregada chega, ela é quem manda (se a
  // pessoa voltou a ter acesso, ela volta a aparecer).
  const [recusa, setRecusa] = useState<{ ids: ReadonlySet<string>; lista: unknown }>(() => ({
    ids: new Set(),
    lista: undefined,
  }));
  const recusados: ReadonlySet<string> = recusa.lista === equipe.data ? recusa.ids : new Set();

  const pipelineId = vendedor.startsWith(FUNIL) ? vendedor.slice(FUNIL.length) : null;
  const vendedorId = vendedor === EMPRESA || pipelineId !== null ? null : vendedor;
  const naEquipe = (equipe.data?.data ?? []).filter(
    (membro) => !membro.revoked_at && !recusados.has(membro.user_id),
  );
  // A pessoa escolhida saiu da equipe com a tela aberta (lista recarregada ou
  // recusa do servidor): salvar fica travado até escolher outra pessoa ou a
  // empresa — nunca manda o id de quem já não está, nem troca o dono sozinho.
  const vendedorSaiu =
    vendedorId !== null &&
    (recusados.has(vendedorId) ||
      (equipe.data !== undefined && !naEquipe.some((membro) => membro.user_id === vendedorId)));
  const simbolo = simboloOuCodigo(moeda);
  const tag = useTagDeIdioma();
  function formatarValor(centavos: number): string {
    try {
      return new Intl.NumberFormat(tag, {
        style: "currency",
        currency: moeda,
        maximumFractionDigits: 0,
      }).format(centavos / 100);
    } catch {
      return `${simbolo} ${(centavos / 100).toFixed(0)}`;
    }
  }

  // Ao trocar mês, indicador ou dono, o campo mostra o que JÁ está gravado para
  // aquela combinação — em vez de obrigar a pessoa a lembrar o número antigo.
  useEffect(() => {
    if (metasDoPeriodo !== null || falhaAoLer === periodo || !/^\d{4}-\d{2}$/.test(periodo)) return;
    let vivo = true;
    // A MESMA leitura do Desempenho (`/api/v1/metrics/metas`, mês pelo texto da
    // janela): uma régua só para "as metas deste mês".
    const janela = janelaDoMes(periodo);
    apiClient
      .get<{ data: { metas?: ReadonlyArray<Record<string, unknown>> } }>(
        `/api/v1/metrics/metas?from=${encodeURIComponent(janela.from)}&to=${encodeURIComponent(janela.to)}`,
      )
      .then((r) => {
        if (!vivo) return;
        const doMes = (r.data?.metas ?? [])
          .filter((m) => m.indicador === "vendas_ganhas" || m.indicador === "valor_vendido")
          .map((m) => ({
            periodo,
            indicador: m.indicador as IndicadorDaMeta,
            vendedor_id: (m.vendedor_id as string | null | undefined) ?? null,
            pipeline_id: (m.pipeline_id as string | null | undefined) ?? null,
            alvo: Number(m.alvo),
          }));
        setLidas({ periodo, metas: doMes });
      })
      .catch(() => {
        if (vivo) setFalhaAoLer(periodo);
      });
    return () => {
      vivo = false;
    };
  }, [periodo, metasDoPeriodo, falhaAoLer, tentativa]);

  // O campo só se repõe quando muda a COMBINAÇÃO (mês, indicador, dono) ou
  // quando a leitura do mês chega — nunca porque um salvar anterior voltou.
  // Repõe DURANTE a renderização, não num efeito: o campo destrava no mesmo
  // commit em que a leitura chega, e um efeito aplicaria o número um tique
  // depois — a primeira tecla, caída nessa janela, seria apagada por ele.
  const outroIndicador: IndicadorDaMeta =
    indicador === "valor_vendido" ? "vendas_ganhas" : "valor_vendido";
  const combinacao = [periodo, indicador, vendedorId, pipelineId, mesLido].join("|");
  const [combinacaoDoAlvo, setCombinacaoDoAlvo] = useState<string | null>(null);
  if (combinacao !== combinacaoDoAlvo) {
    setCombinacaoDoAlvo(combinacao);
    // Enquanto o mês novo não chega, o campo não carrega o número de outro mês.
    const existente = (metasDoPeriodo ?? []).find(
      (m) =>
        (m.periodo ?? periodo) === periodo &&
        m.indicador === indicador &&
        (m.vendedor_id ?? null) === vendedorId &&
        (m.pipeline_id ?? null) === pipelineId,
    );
    setAlvo(
      !existente
        ? ""
        : indicador === "valor_vendido"
          ? (existente.alvo / 100).toFixed(2)
          : String(existente.alvo),
    );
    const existenteDoOutro = (metasDoPeriodo ?? []).find(
      (m) =>
        (m.periodo ?? periodo) === periodo &&
        m.indicador === outroIndicador &&
        (m.vendedor_id ?? null) === vendedorId &&
        (m.pipeline_id ?? null) === pipelineId,
    );
    const valorDoOutro = !existenteDoOutro
      ? ""
      : outroIndicador === "valor_vendido"
        ? (existenteDoOutro.alvo / 100).toFixed(2)
        : String(existenteDoOutro.alvo);
    setOutro(valorDoOutro);
    setOutroGravado(valorDoOutro);
  }

  const numero = indicador === "valor_vendido" ? Number(alvo.replace(",", ".")) : Number(alvo);
  const alvoEmUnidade = Math.round(numero * (indicador === "valor_vendido" ? 100 : 1));
  const numeroDoOutro =
    outroIndicador === "valor_vendido" ? Number(outro.replace(",", ".")) : Number(outro);
  const outroEmUnidade = Math.round(numeroDoOutro * (outroIndicador === "valor_vendido" ? 100 : 1));
  const outroValido =
    outro !== outroGravado &&
    outro.trim() !== "" &&
    Number.isFinite(outroEmUnidade) &&
    outroEmUnidade > 0;
  const podeSalvar =
    /^\d{4}-\d{2}$/.test(periodo) &&
    alvo.trim() !== "" &&
    Number.isFinite(alvoEmUnidade) &&
    alvoEmUnidade > 0 &&
    !vendedorSaiu &&
    // Sem ler o mês, salvar poderia corrigir uma meta que a tela não mostrou.
    metasDoPeriodo !== null;

  function incluirNaLeitura(salva: MetaGravada) {
    setLidas((atual) =>
      atual && atual.periodo === salva.periodo
        ? {
            periodo: atual.periodo,
            metas: [
              ...atual.metas.filter(
                (m) =>
                  !(
                    m.indicador === salva.indicador &&
                    (m.vendedor_id ?? null) === salva.vendedor_id &&
                    (m.pipeline_id ?? null) === salva.pipeline_id
                  ),
              ),
              salva,
            ],
          }
        : atual,
    );
  }

  /** "Descartar": volta os dois campos ao que está gravado para a combinação. */
  function descartar() {
    setCombinacaoDoAlvo(null);
  }

  function rotuloDoIndicador(i: IndicadorDaMeta): string {
    return i === "valor_vendido" ? t("Valor vendido") : t("Quantidade de vendas ganhas");
  }

  /** Nome de quem é a meta, para a tabela "Metas deste mês". */
  function donoDaMeta(m: MetaGravada): string {
    if (m.pipeline_id) {
      const funil = funis.find((f) => f.id === m.pipeline_id);
      return funil ? `${t("Funil")} · ${funil.name}` : t("Funil");
    }
    if (m.vendedor_id) {
      const membro = (equipe.data?.data ?? []).find((x) => x.user_id === m.vendedor_id);
      return membro
        ? rotuloDoMembro(
            { full_name: membro.full_name, email: membro.email, user_id: membro.user_id },
            t,
          )
        : t("Vendedor");
    }
    return t("Empresa (todos)");
  }

  function salvar(evento: React.FormEvent) {
    evento.preventDefault();
    if (vendedorSaiu) {
      toast.error(
        t("Essa pessoa não faz mais parte da equipe. Escolha outra pessoa ou a empresa."),
      );
      return;
    }
    if (!podeSalvar) {
      toast.error(
        indicador === "valor_vendido"
          ? t("Informe um mês e um valor maior que zero.")
          : t("Informe um mês e uma quantidade de vendas maior que zero."),
      );
      return;
    }
    startTransition(async () => {
      const resultado = await definirMetaMensal({
        periodo,
        indicador,
        vendedor_id: vendedorId,
        pipeline_id: pipelineId,
        alvo: alvoEmUnidade,
      });
      if (resultado.ok && outroValido) {
        const doOutro = await definirMetaMensal({
          periodo,
          indicador: outroIndicador,
          vendedor_id: vendedorId,
          pipeline_id: pipelineId,
          alvo: outroEmUnidade,
        });
        if (doOutro.ok) {
          setOutroGravado(outro);
          incluirNaLeitura({
            periodo,
            indicador: outroIndicador,
            vendedor_id: vendedorId,
            pipeline_id: pipelineId,
            alvo: outroEmUnidade,
          });
        } else {
          toast.error(t(ERRO_EM_PORTUGUES[doOutro.error] ?? "Não consegui salvar a meta agora."));
        }
      }
      if (resultado.ok) {
        toast.success(t("Meta salva."));
        // A meta salva entra na leitura do mês SEM reler e sem mexer no campo:
        // a resposta de um salvar anterior não pode trocar o que a pessoa já
        // digita em outra combinação ou em outro mês.
        const salva: MetaGravada = {
          periodo,
          indicador,
          vendedor_id: vendedorId,
          pipeline_id: pipelineId,
          alvo: alvoEmUnidade,
        };
        incluirNaLeitura(salva);
        router.refresh();
        return;
      }
      if (resultado.error === "vendedor_fora_da_equipe" && vendedorId) {
        const lista = equipe.data;
        setRecusa((atual) => ({
          ids: new Set(atual.lista === lista ? atual.ids : []).add(vendedorId),
          lista,
        }));
        void equipe.refetch();
      }
      toast.error(t(ERRO_EM_PORTUGUES[resultado.error] ?? "Não consegui salvar a meta agora."));
    });
  }

  const rotuloValor = t("Valor no mês");
  const rotuloVendas = t("Vendas no mês");
  const opcional = <span className="font-normal text-text-muted"> ({t("opcional")})</span>;
  // Um formato só para os dois campos: trocar o indicador troca o rótulo e o
  // prefixo da moeda, e o `<input>` continua o MESMO nó (o que se digita fica).
  const campo = (
    id: string,
    tipo: IndicadorDaMeta,
    valor: string,
    mudar: (v: string) => void,
    obrigatorio: boolean,
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {tipo === "valor_vendido" ? t("Valor no mês") : t("Vendas no mês")}
        {!obrigatorio && <span className="font-normal text-text-muted"> ({t("opcional")})</span>}
      </Label>
      <div className="flex">
        {tipo === "valor_vendido" && (
          <span className="inline-flex items-center rounded-l-md border border-r-0 border-border bg-surface-elevated px-3 text-sm text-text-muted">
            {simbolo}
          </span>
        )}
        <Input
          id={id}
          type="number"
          inputMode={tipo === "valor_vendido" ? "decimal" : "numeric"}
          min={tipo === "valor_vendido" ? 0.01 : 1}
          step={tipo === "valor_vendido" ? 0.01 : 1}
          className={tipo === "valor_vendido" ? "rounded-l-none" : undefined}
          value={valor}
          onChange={(e) => mudar(e.target.value)}
          // Enquanto o mês não foi lido, o que a pessoa digitasse seria
          // trocado pelo número gravado quando a leitura chegasse.
          disabled={metasDoPeriodo === null}
        />
      </div>
    </div>
  );
  const metasDaTabela = metasDoPeriodo ?? [];

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-0">
        <form onSubmit={salvar} className="flex flex-col">
          <div className="flex flex-col gap-5 p-5">
            <div>
              <h2 className="font-display text-lg font-semibold">{t("Meta de vendas")}</h2>
              <p className="text-[13px] text-text-muted">
                {t("A meta vale para o mês escolhido, do dia 1º ao último.")}
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="vendedor">{t("De quem é a meta")}</Label>
                <Select value={vendedor} onValueChange={setVendedor}>
                  <SelectTrigger id="vendedor">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EMPRESA}>{t("Empresa (todos)")}</SelectItem>
                    {funis.length > 0 ? (
                      <SelectGroup>
                        <SelectLabel>{t("Funis")}</SelectLabel>
                        {funis.map((funil) => (
                          <SelectItem key={funil.id} value={`${FUNIL}${funil.id}`}>
                            {`${t("Funil")} · ${funil.name}`}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ) : null}
                    {naEquipe.map((membro) => (
                      <SelectItem key={membro.user_id} value={membro.user_id}>
                        {rotuloDoMembro(
                          {
                            full_name: membro.full_name,
                            email: membro.email,
                            user_id: membro.user_id,
                          },
                          t,
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {vendedorSaiu ? (
                  <p role="alert" className="text-xs text-destructive">
                    {t(
                      "Essa pessoa não faz mais parte da equipe. Escolha outra pessoa ou a empresa.",
                    )}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="periodo">{t("Mês")}</Label>
                <Input
                  id="periodo"
                  type="month"
                  value={periodo}
                  onChange={(e) => trocarMes(e.target.value)}
                />
                {erroAoLer ? (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center gap-2 text-xs text-destructive"
                  >
                    <span>{t("Não consegui ler as metas deste mês.")}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setFalhaAoLer(null);
                        setTentativa((n) => n + 1);
                      }}
                    >
                      {t("Tentar de novo")}
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>

            <fieldset className="flex flex-col gap-2 rounded-md border border-border-strong px-3.5 pt-1 pb-3">
              <legend className="px-1 text-sm font-medium">{t("Indicador")}</legend>
              {INDICADORES.map((valor) => [valor, rotuloDoIndicador(valor)] as const).map(([valor, rotulo]) => (
                <label
                  key={valor}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-4 py-3 text-sm font-semibold",
                    indicador === valor
                      ? "border-border-control bg-surface-elevated"
                      : "border-border",
                  )}
                >
                  <input
                    type="radio"
                    name="indicador"
                    value={valor}
                    checked={indicador === valor}
                    onChange={() => setIndicador(valor)}
                    className="accent-cta"
                  />
                  {rotulo}
                </label>
              ))}
              <p className="text-xs text-muted-foreground">
                {t(
                  "Meta antiga, sem indicador, continua contando vendas ganhas — escolher valor aqui não muda as metas já cadastradas.",
                )}
              </p>
            </fieldset>

            <div className="grid gap-4 md:grid-cols-2">
              {/* O campo do indicador escolhido fica sempre à esquerda e é o
              `#alvo`: trocar o indicador troca o rótulo, não o campo. */}
              {campo("alvo", indicador, alvo, setAlvo, true)}
              {campo("alvo-outro", outroIndicador, outro, setOutro, false)}
            </div>
            <p className="text-[13px] text-muted-foreground">
              {lendo
                ? t("Lendo as metas deste mês…")
                : erroAoLer
                  ? null
                  : alvo.length === 0
                    ? t("Ainda não há meta para este mês.")
                    : t("Salvar de novo corrige a meta deste mês — nada é duplicado.")}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3 max-lg:grid max-lg:grid-cols-2 max-lg:px-4 max-lg:[&>*]:w-full max-lg:[&>*]:min-w-0">
            <Button type="button" variant="outline" onClick={descartar} disabled={isPending}>
              {t("Descartar")}
            </Button>
            <Button type="submit" disabled={isPending || !podeSalvar}>
              {isPending ? t("Salvando…") : t("Salvar meta")}
            </Button>
          </div>
        </form>
      </Card>

      {metasDaTabela.length > 0 && (
        <Card className="flex flex-col gap-4 p-5" data-testid="metas-deste-mes">
          <h2 className="font-display text-lg font-semibold">{t("Metas deste mês")}</h2>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className={`w-full text-sm ${TABELA_LISTA_NO_CELULAR}`}>
              <thead>
                <tr className="border-b border-border text-left text-xs font-semibold text-text-muted">
                  <th className="px-4 py-2.5">{t("De quem")}</th>
                  <th className="px-4 py-2.5">{t("Indicador")}</th>
                  <th className="px-4 py-2.5 text-right">{t("Meta")}</th>
                </tr>
              </thead>
              <tbody>
                {metasDaTabela.map((m) => (
                  <tr
                    key={`${m.indicador}|${m.vendedor_id ?? ""}|${m.pipeline_id ?? ""}`}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-4 py-3">{donoDaMeta(m)}</td>
                    <td className="px-4 py-3">
                      {m.indicador === "valor_vendido"
                        ? t("Valor vendido")
                        : t("Quantidade de vendas ganhas")}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {m.indicador === "valor_vendido" ? formatarValor(m.alvo) : m.alvo}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
