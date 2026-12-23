"use client";
/**
 * "O que foi instalado" — protótipo `telaInstalado()`: os números, "Falta o
 * que é só seu", a tabela por parte com a situação de cada item e o
 * "Desfazer" de cada linha; e os modais desfazer, desfazer-tudo e atualizar.
 *
 * Desfazer o modelo inteiro aparece só para o dono da conta (D8). A versão
 * nova é só oferecida (D6): nada muda sem o clique em Atualizar.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { PALAVRA_PARA_DESFAZER_TUDO } from "@/lib/pacotes-de-ramo/palavra";
import { ROTULO_DA_PECA, ROTULO_DA_SITUACAO, ROTULO_DO_MOTIVO } from "@/lib/pacotes-de-ramo/rotulos";
import { PECAS, type Peca, type SituacaoDoItem } from "@/lib/pacotes-de-ramo/vocabulario";
import { BASE_DA_API, BASE_DA_TELA, dataCurta, nomeDoItem, respostasComPreencher, type ItemDoRegistro } from "./dados";
import { Migalhas, ModalPequeno } from "./partes";
import { useDetalhe } from "./useDetalhe";

const TOM: Record<SituacaoDoItem, "success" | "neutral" | "info" | "warning"> = {
  criado: "success",
  reaproveitado: "neutral",
  renomeado: "info",
  rascunho: "info",
  pulado: "neutral",
  falhou: "warning",
  desfeito: "neutral",
  arquivado: "neutral",
};
const DESFAZIVEL: readonly SituacaoDoItem[] = ["criado", "renomeado", "rascunho"];

export function InstaladoDoModelo({ ramo }: { ramo: string }) {
  const t = useT();
  const router = useRouter();
  const modalInicial = useSearchParams().get("modal");
  const { detalhe, recarregar } = useDetalhe(ramo);
  const [item, setItem] = useState<ItemDoRegistro | null>(null);
  const [editado, setEditado] = useState(false);
  const [tudo, setTudo] = useState(modalInicial === "desfazer-tudo");
  const [palavra, setPalavra] = useState("");
  const [editadosNoTudo, setEditadosNoTudo] = useState(false);
  const [atualizar, setAtualizar] = useState(modalInicial === "atualizar");
  const [ocupado, setOcupado] = useState(false);

  if (!detalhe) {
    return (
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-2 sm:px-6" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-96 w-full" />
      </main>
    );
  }
  const p = detalhe.modelo;
  const inst = detalhe.previa.instalacao;
  const base = `${BASE_DA_API}/${encodeURIComponent(p.id)}`;
  const vivos = detalhe.registro.filter((r) => r.situacao !== "desfeito");
  const conta = (s: SituacaoDoItem) => vivos.filter((r) => r.situacao === s).length;
  const numeros = {
    criados: conta("criado") + conta("rascunho"),
    reaproveitados: conta("reaproveitado"),
    renomeados: conta("renomeado"),
    deFora: conta("pulado") + conta("falhou"),
  };
  const preencher = respostasComPreencher(p);
  const dif = detalhe.diferenca;

  async function desfazerItem(confirmar: boolean) {
    if (!item) return;
    setOcupado(true);
    try {
      await apiClient.post(`${base}/itens/${item.id}/desfazer`, { confirmar_editado: confirmar });
      setItem(null);
      setEditado(false);
      recarregar();
    } catch (e) {
      if (e instanceof ApiError && e.code === "modelo_item_editado") setEditado(true);
      else showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function desfazerTudo() {
    setOcupado(true);
    try {
      await apiClient.post(`${base}/desfazer`, { palavra, confirmar_editados: editadosNoTudo });
      router.push(BASE_DA_TELA);
    } catch (e) {
      if (e instanceof ApiError && e.code === "modelo_itens_editados") setEditadosNoTudo(true);
      else showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function aplicarAtualizacao() {
    setOcupado(true);
    try {
      await apiClient.post(`${base}/atualizar`, { decisoes: {} }, { timeoutMs: 120_000 });
      setAtualizar(false);
      recarregar();
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  if (!inst) {
    return (
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-2 sm:px-6">
        <Migalhas trilha={[{ nome: p.nome, href: `${BASE_DA_TELA}/${p.id}` }, { nome: t("O que foi instalado") }]} />
        <h1 className="text-2xl font-semibold tracking-tight">{t("O que foi instalado")}</h1>
        <p className="text-text-muted">{t("Este modelo ainda não foi instalado nesta empresa.")}</p>
        <Button asChild className="w-fit">
          <Link href={`${BASE_DA_TELA}/${p.id}`}>{t("Ver o modelo")}</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-10 pt-2 sm:px-6">
      <Migalhas trilha={[{ nome: p.nome, href: `${BASE_DA_TELA}/${p.id}` }, { nome: t("O que foi instalado") }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("O que foi instalado")}</h1>
          <p className="text-text-muted">
            {t("{nome}, versão {n}, instalado em {data}.")
              .replace("{nome}", p.nome)
              .replace("{n}", String(inst.versao))
              .replace("{data}", dataCurta(inst.criado_em))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {detalhe.pode.desfazer_tudo ? (
            <Button variant="secondary" onClick={() => setTudo(true)}>
              {t("Desfazer o modelo")}
            </Button>
          ) : null}
          <Button asChild>
            <Link href="/app/ai/equipe-pronta">{t("Ver a IA atender")}</Link>
          </Button>
        </div>
      </div>

      {dif?.oferecer ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-accent-soft p-3 text-sm">
          <div className="flex-1">
            <div className="font-semibold">{t("Versão {n} disponível").replace("{n}", String(dif.disponivel))}</div>
            {t("Nada muda sem o seu clique, e o que você editou fica como está.")}
          </div>
          <Button size="sm" variant="secondary" onClick={() => setAtualizar(true)}>
            {t("Ver o que muda")}
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { n: numeros.criados, r: t("itens criados") },
          { n: numeros.reaproveitados, r: t("já eram seus, foram reaproveitados") },
          { n: numeros.renomeados, r: t("criados com outro nome") },
          { n: numeros.deFora, r: t("ficaram de fora") },
        ].map((c, i) => (
          <div key={i} className="rounded-lg border border-border bg-surface px-5 py-4">
            <b className="block text-3xl font-semibold tabular-nums">{c.n}</b>
            <span className="text-sm text-text-muted">{c.r}</span>
          </div>
        ))}
      </div>

      <div className="rounded-md border border-border bg-accent-soft p-3 text-sm">
        <div className="font-semibold">{t("Falta o que é só seu")}</div>
        {t("Os serviços que vocês oferecem, preços, a duração de cada atendimento e {n} respostas com [PREENCHER]. Enquanto não preencher, a IA diz que a equipe confirma.").replace(
          "{n}",
          String(preencher),
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-text-muted">
              <th className="px-4 py-2 font-medium">{t("Item")}</th>
              <th className="px-4 py-2 font-medium">{t("Detalhe")}</th>
              <th className="px-4 py-2 font-medium">{t("Situação")}</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {PECAS.map((peca, pi) => {
              const linhas = detalhe.registro.filter((r) => r.peca === peca);
              if (linhas.length === 0) return null;
              return [
                <tr key={peca} className="bg-surface-elevated">
                  <td colSpan={4} className="px-4 py-2 font-semibold">
                    {t(ROTULO_DA_PECA[PECAS[pi]! as Peca])}
                  </td>
                </tr>,
                ...linhas.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-4 py-2">{nomeDoItem(p, r.peca, r.chave)}</td>
                    <td className="px-4 py-2 text-text-muted">{r.motivo ? t(ROTULO_DO_MOTIVO[r.motivo] ?? ROTULO_DO_MOTIVO.escolha_da_pessoa!) : ""}</td>
                    <td className="px-4 py-2">
                      <Badge variant={TOM[r.situacao]}>{t(ROTULO_DA_SITUACAO[r.situacao])}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {r.situacao === "reaproveitado" ? (
                        <span className="text-text-muted">{t("Não sai")}</span>
                      ) : DESFAZIVEL.includes(r.situacao) && detalhe.pode.instalar ? (
                        <Button size="sm" variant="ghost" onClick={() => (setEditado(false), setItem(r))}>
                          {t("Desfazer")}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </div>

      <ModalPequeno
        aberto={item !== null}
        aoFechar={() => setItem(null)}
        titulo={t("Desfazer \"{nome}\"?").replace("{nome}", item ? nomeDoItem(p, item.peca, item.chave) : "")}
        descricao={
          editado
            ? t("Você mudou isto depois da instalação.")
            : t("Tiramos o que o modelo criou. Se já estiver em uso, arquivamos em vez de apagar.")
        }
        rodape={
          <>
            <Button variant="secondary" onClick={() => setItem(null)}>
              {t("Manter")}
            </Button>
            <Button variant="destructive" disabled={ocupado} onClick={() => desfazerItem(editado)}>
              {editado ? t("Desfazer mesmo assim") : t("Desfazer")}
            </Button>
          </>
        }
      >
        <div className="rounded-md bg-warning-bg p-3 text-warning-fg">
          {t("Contatos, conversas, negócios e agendamentos nunca saem. Funil com negócios e tipo com horários marcados ficam arquivados.")}
        </div>
      </ModalPequeno>

      <ModalPequeno
        aberto={tudo}
        aoFechar={() => setTudo(false)}
        titulo={t("Desfazer o modelo {nome}?").replace("{nome}", p.nome)}
        descricao={t("Tiramos o que o modelo criou. Os dados da sua empresa ficam.")}
        rodape={
          <>
            <Button variant="secondary" onClick={() => setTudo(false)}>
              {t("Cancelar")}
            </Button>
            <Button
              variant="destructive"
              disabled={ocupado || !detalhe.pode.desfazer_tudo || palavra.trim().toUpperCase() !== PALAVRA_PARA_DESFAZER_TUDO}
              onClick={desfazerTudo}
            >
              {editadosNoTudo ? t("Desfazer mesmo assim") : t("Desfazer o modelo")}
            </Button>
          </>
        }
      >
        <b>{t("Sai")}</b>
        <span className="text-text-muted">
          {t("Respostas rápidas, tags sem uso, modelos do WhatsApp em rascunho, follow-ups (já desligados) e o modelo de proposta.")}
        </span>
        <b>{t("Fica arquivado, sem apagar")}</b>
        <span className="text-text-muted">{t("Funis e etapas com negócios dentro e tipos de agendamento com horários marcados.")}</span>
        <b>{t("Nunca sai")}</b>
        <span className="text-text-muted">
          {t("Contatos, conversas, negócios, agendamentos e tudo que já era seu antes do modelo.")}
        </span>
        {editadosNoTudo ? (
          <div className="rounded-md bg-warning-bg p-3 text-warning-fg">{t("Você mudou algumas coisas depois de instalar. Elas também vão sair.")}</div>
        ) : null}
        <div className="rounded-md border border-border bg-surface-elevated p-3">
          {detalhe.pode.desfazer_tudo
            ? t("Só o dono da conta desfaz o modelo inteiro. O Vix não faz isso por você.")
            : t("Só o dono da conta desfaz o modelo inteiro. Peça a quem abriu a conta.")}
        </div>
        <label className="grid gap-1.5">
          <span>{t("Digite DESFAZER para confirmar")}</span>
          <Input value={palavra} onChange={(e) => setPalavra(e.target.value)} placeholder={PALAVRA_PARA_DESFAZER_TUDO} />
        </label>
      </ModalPequeno>

      <ModalPequeno
        aberto={atualizar}
        aoFechar={() => setAtualizar(false)}
        titulo={t("Atualizar {nome} para a versão {n}?")
          .replace("{nome}", p.nome)
          .replace("{n}", String(dif?.disponivel ?? p.versao))}
        descricao={t("Só muda o que você ainda não editou. Nada acontece sem o seu clique.")}
        rodape={
          <>
            <Button variant="secondary" onClick={() => setAtualizar(false)}>
              {t("Agora não")}
            </Button>
            <Button disabled={ocupado || !dif?.oferecer || !detalhe.pode.instalar} onClick={aplicarAtualizacao}>
              {t("Atualizar")}
            </Button>
          </>
        }
      >
        {dif && dif.itens.length > 0 ? (
          dif.itens.map((d) => (
            <div key={`${d.peca}:${d.chave}`} className="flex items-center gap-3">
              <Badge variant={d.mudanca === "novo" ? "success" : d.mudanca === "mudou" ? "info" : "neutral"}>
                {d.mudanca === "novo" ? t("Novo") : d.mudanca === "mudou" ? t("Atualiza") : d.mudanca === "editado" ? t("Fica como está") : t("Saiu do modelo")}
              </Badge>
              <span>
                {t(ROTULO_DA_PECA[d.peca as Peca] ?? ROTULO_DA_PECA.funis)}: {nomeDoItem(p, d.peca as Peca, d.chave)}
              </span>
            </div>
          ))
        ) : (
          <span className="text-text-muted">{dif?.oferecer ? t("Nenhum item muda; só a versão.") : t("Já está na versão mais nova.")}</span>
        )}
      </ModalPequeno>
    </main>
  );
}
