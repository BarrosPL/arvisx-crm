"use client";

import { LinkIcon, PencilSimple, Plus, Trash } from "@/lib/ui/icons";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import {
  ItemDaLista,
  ListaDoKit,
  MaisAcoesDoKit,
  VoltarPara,
} from "@/components/crm-b2b/kit-da-ficha";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { BuscarEEscolher, mensagemDeErro, type Opcao } from "@/components/crm-b2b/BuscarEEscolher";
import { CamposDoVinculo, VINCULO_VAZIO, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
import { EditarVinculo, type VinculoEmEdicao } from "@/components/crm-b2b/EditarVinculo";
import { NovoContato, type ContatoInicial } from "@/components/crm-b2b/NovoContato";
import { JuntarEmailAoContato } from "@/components/crm-b2b/JuntarEmailAoContato";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { ROLE_RANK } from "@/lib/auth/types";
import { telefoneLegivel } from "@/lib/channels/phone-variants";
import { telefoneOuEmail } from "@/components/crm-b2b/telefone-ou-email";

function opcaoDeEmpresa(linha: Record<string, unknown>): Opcao {
  return {
    id: linha.id as string,
    titulo: (linha.trade_name as string) || (linha.legal_name as string) || (linha.id as string),
    detalhe: (linha.cnpj as string) || null,
  };
}

function opcaoDeContato(linha: Record<string, unknown>): Opcao {
  const telefone = linha.phone_number as string | null;
  const email = linha.email as string | null;
  return {
    id: linha.id as string,
    titulo:
      (linha.display_name as string) ||
      (linha.name as string) ||
      (telefone ? telefoneLegivel(telefone) : email || "—"),
    detalhe: [telefone ? telefoneLegivel(telefone) : null, email].filter(Boolean).join(" · ") || null,
  };
}

export function PersonDetailClient({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const { user, activeOrg } = useAuth();
  const [data, setData] = useState<{
    person: Record<string, unknown>;
    companies: Array<Record<string, unknown>>;
    contacts: Array<Record<string, unknown>>;
  } | null>(null);
  const [empresaAberto, setEmpresaAberto] = useState(false);
  const [contatoAberto, setContatoAberto] = useState(false);
  const [vinculo, setVinculo] = useState<Vinculo>(VINCULO_VAZIO);
  const [erroDaLista, setErroDaLista] = useState<string | null>(null);
  const [emEdicao, setEmEdicao] = useState<VinculoEmEdicao | null>(null);
  const [novoContato, setNovoContato] = useState<ContatoInicial | null>(null);
  const [excluirAberto, setExcluirAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/v1/people/${id}`);
    const json = await res.json();
    if (res.ok) setData(json.data);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Mesmos pisos das rotas (issue #3198): ligar telefone é `agent`
  // (PATCH contacts/:id/person); ligar empresa é `agent` (POST company-people, migration 9370);
  // desligar também é `agent` desde a migration 9740 (DELETE company-people e a RLS de company_people).
  const souAdminDaPlataforma = Boolean(user.is_platform_admin && !user.support);
  const podeLigarContato =
    souAdminDaPlataforma || Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);
  const podeLigarEmpresa =
    souAdminDaPlataforma || Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);
  const podeDesligarEmpresa =
    souAdminDaPlataforma || Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);

  // Excluir a pessoa é `manager`, o piso da rota `DELETE /api/v1/people/:id` e
  // da policy `people_delete` (A33).
  const podeExcluirPessoa =
    souAdminDaPlataforma || Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager);

  async function excluirPessoa() {
    setExcluindo(true);
    setErroDaLista(null);
    const res = await fetch(`/api/v1/people/${id}`, { method: "DELETE" });
    const falha = await mensagemDeErro(res, t("Não foi possível excluir a pessoa."));
    setExcluindo(false);
    if (falha) {
      setExcluirAberto(false);
      setErroDaLista(falha);
      return;
    }
    router.push("/app/people");
  }

  async function ligarEmpresa(empresa: Opcao) {
    const res = await fetch("/api/v1/company-people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: empresa.id,
        person_id: id,
        job_title: vinculo.job_title.trim() || null,
        is_decision_maker: vinculo.is_decision_maker,
      }),
    });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (!falha) {
      setVinculo(VINCULO_VAZIO);
      void load();
    }
    return falha;
  }

  async function desligarEmpresa(vinculoId: string) {
    setErroDaLista(null);
    const res = await fetch(`/api/v1/company-people/${vinculoId}`, { method: "DELETE" });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (falha) setErroDaLista(falha);
    void load();
  }

  async function ligarContato(contato: Opcao) {
    const res = await fetch(`/api/v1/contacts/${contato.id}/person`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: id }),
    });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (!falha) void load();
    return falha;
  }

  /**
   * Telefone ou e-mail que ainda não existe: abre "Novo contato" com o que foi
   * digitado e o e-mail da pessoa (quando nenhum contato dela o usa), para o
   * contato nascer com os dois de uma vez.
   */
  function abrirNovoContato(texto: string) {
    const dado = telefoneOuEmail(texto);
    const emailLivre =
      data?.person.email &&
      !data.contacts.some(
        (c) => String(c.email ?? "").toLowerCase() === String(data.person.email).toLowerCase(),
      )
        ? String(data.person.email)
        : "";
    setNovoContato({
      telefone: dado && "phone_number" in dado ? texto.trim() : "",
      email: dado && "email" in dado ? dado.email : emailLivre,
    });
    return Promise.resolve(null);
  }

  async function desligarContato(contatoId: string) {
    setErroDaLista(null);
    const res = await fetch(`/api/v1/contacts/${contatoId}/person`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: null }),
    });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (falha) setErroDaLista(falha);
    void load();
  }

  if (!data) return <div className="p-6 text-muted-foreground">{t("Carregando…")}</div>;

  // O e-mail da ficha da pessoa, quando nenhum contato dela o tem: aparece no
  // mesmo cartão dos telefones e e-mails, sem link (não é um contato).
  const emailDaFicha =
    typeof data.person.email === "string" &&
    data.person.email &&
    !data.contacts.some(
      (c) => String(c.email ?? "").toLowerCase() === String(data.person.email).toLowerCase(),
    )
      ? (data.person.email as string)
      : null;

  const empresasLigadas = data.companies
    .map((l) => (l.companies as { id: string } | null)?.id)
    .filter((x): x is string => Boolean(x));

  const candidatosAoEmail = data.contacts
    .filter((ct) => !ct.email && ct.phone_number)
    .map((ct) => ({ id: ct.id as string, rotulo: telefoneLegivel(ct.phone_number as string) }));

  return (
    // Fidelidade (`#/pessoas/p1`): "‹ Pessoas", "Pessoa · e-mail", Empresas
    // (cada vínculo com o "⋯" e "Adicionar a uma empresa" embaixo) e Telefones e
    // e-mails (Desvincular na linha; Vincular contato, Criar contato e Juntar ao
    // contato embaixo).
    <div className="flex flex-col gap-6">
      <CabecalhoDaPagina
        antes={<VoltarPara href="/app/people" rotulo={t("Pessoas")} />}
        voltar={{ href: "/app/people", rotulo: t("Pessoas") }}
        titulo={data.person.full_name as string}
        sub={[t("Pessoa"), (data.person.email as string | null) || null].filter(Boolean).join(" · ")}
        acoes={
          podeExcluirPessoa ? (
            <Button size="sm" variant="outline" onClick={() => setExcluirAberto(true)}>
              {t("Excluir pessoa")}
            </Button>
          ) : null
        }
      />

      <AlertDialog open={excluirAberto} onOpenChange={setExcluirAberto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Excluir pessoa?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Isso remove a pessoa e os vínculos dela com empresas. Os contatos, as conversas e os negócios dela continuam, só deixam de estar ligados a esta pessoa. Esta ação não pode ser desfeita.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo}>{t("Cancelar")}</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void excluirPessoa()} disabled={excluindo}>
              {excluindo ? t("Excluindo…") : t("Excluir")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {erroDaLista ? (
        <p className="text-sm text-destructive" role="alert">
          {erroDaLista}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <CartaoDoKit titulo={t("Empresas")}>
          {data.companies.length === 0 ? (
            <p className="text-sm text-text-muted">{t("Sem vínculo empresarial.")}</p>
          ) : (
            <ListaDoKit>
              {data.companies.map((l) => {
                const co = l.companies as {
                  id: string;
                  trade_name?: string;
                  legal_name?: string;
                } | null;
                const nome = co?.trade_name || co?.legal_name || "";
                const itens = [
                  ...(podeLigarContato
                    ? [
                        {
                          rotulo: t("Editar vínculo"),
                          icone: <PencilSimple className="size-4" aria-hidden />,
                          aoEscolher: () =>
                            setEmEdicao({
                              id: l.id as string,
                              nome,
                              job_title: (l.job_title as string | null) ?? null,
                              is_decision_maker: Boolean(l.is_decision_maker),
                            }),
                        },
                      ]
                    : []),
                  ...(podeDesligarEmpresa
                    ? [
                        {
                          rotulo: t("Remover"),
                          icone: <Trash className="size-4" aria-hidden />,
                          perigo: true,
                          aoEscolher: () => void desligarEmpresa(l.id as string),
                        },
                      ]
                    : []),
                ];
                return (
                  <ItemDaLista
                    key={l.id as string}
                    icone="building"
                    titulo={
                      <>
                        {co ? (
                          <Link href={`/app/companies/${co.id}`} className="underline underline-offset-2">
                            {nome || co.id}
                          </Link>
                        ) : (
                          "—"
                        )}
                        {l.is_decision_maker ? (
                          <Badge className="border-transparent bg-ouro-fundo text-ouro-texto">
                            {t("Decisor")}
                          </Badge>
                        ) : null}
                      </>
                    }
                    sub={(l.job_title as string) || undefined}
                    direita={
                      itens.length > 0 ? (
                        <MaisAcoesDoKit rotulo={`${t("Ações de")} ${nome}`} itens={itens} />
                      ) : null
                    }
                  />
                );
              })}
            </ListaDoKit>
          )}
          {podeLigarEmpresa ? (
            <Button
              size="sm"
              variant="outline"
              className="max-lg:w-fit max-lg:[&>svg]:hidden"
              onClick={() => setEmpresaAberto(true)}
            >
              <Plus className="size-5" aria-hidden />
              {t("Adicionar a uma empresa")}
            </Button>
          ) : null}
        </CartaoDoKit>

        <CartaoDoKit titulo={t("Telefones e e-mails")}>
          {data.contacts.length === 0 && !emailDaFicha ? (
            <p className="text-sm text-text-muted">{t("Nenhum contato vinculado.")}</p>
          ) : (
            <ListaDoKit>
              {data.contacts.map((ct) => (
                <ItemDaLista
                  key={ct.id as string}
                  titulo={
                    <Link href={`/app/contacts/${ct.id}`} className="underline underline-offset-2">
                      {ct.phone_number
                        ? telefoneLegivel(ct.phone_number as string)
                        : (ct.email as string) || "—"}
                    </Link>
                  }
                  // Como o protótipo: o e-mail do contato embaixo do telefone; sem
                  // e-mail, a origem ("da ficha da pessoa").
                  sub={
                    ct.phone_number && ct.email ? (ct.email as string) : t("da ficha da pessoa")
                  }
                  direita={
                    podeLigarContato ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="max-lg:border max-lg:border-border-control"
                        onClick={() => void desligarContato(ct.id as string)}
                      >
                        {t("Desvincular")}
                      </Button>
                    ) : null
                  }
                />
              ))}
              {/* O e-mail da ficha que ainda não é contato: sem link. */}
              {emailDaFicha ? (
                <ItemDaLista titulo={emailDaFicha} sub={t("da ficha da pessoa")} />
              ) : null}
            </ListaDoKit>
          )}
          {podeLigarContato ? (
            // No celular (protótipo `mobile-novo`, `#/pessoas/p1`): dois por linha, sem ícone.
            <div className="flex flex-wrap gap-2 max-lg:grid max-lg:grid-cols-2 max-lg:[&_svg]:hidden">
              <Button size="sm" variant="outline" onClick={() => setContatoAberto(true)}>
                <LinkIcon className="size-5" aria-hidden />
                {t("Vincular contato")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setNovoContato({ telefone: "", email: emailDaFicha ?? "" })}
              >
                <Plus className="size-5" aria-hidden />
                {t("Criar contato")}
              </Button>
              {emailDaFicha && candidatosAoEmail.length > 0 ? (
                <JuntarEmailAoContato
                  variante="outline"
                  email={emailDaFicha}
                  candidatos={candidatosAoEmail}
                  onFeito={() => void load()}
                  onErro={setErroDaLista}
                  onCriarContato={() => setNovoContato({ telefone: "", email: emailDaFicha })}
                />
              ) : null}
            </div>
          ) : null}
        </CartaoDoKit>
      </div>

      <BuscarEEscolher
        aberto={empresaAberto}
        onAbertoChange={(a) => {
          setEmpresaAberto(a);
          if (!a) setVinculo(VINCULO_VAZIO);
        }}
        titulo={t("Adicionar a uma empresa")}
        endpoint="/api/v1/companies"
        mapear={opcaoDeEmpresa}
        ocultar={empresasLigadas}
        placeholder={t("Buscar empresa por nome ou CNPJ")}
        rotuloConfirmar={t("Adicionar")}
        onConfirmar={ligarEmpresa}
      >
        <CamposDoVinculo valor={vinculo} onChange={setVinculo} />
      </BuscarEEscolher>

      <BuscarEEscolher
        aberto={contatoAberto}
        onAbertoChange={setContatoAberto}
        titulo={t("Vincular contato")}
        endpoint="/api/v1/contacts"
        mapear={opcaoDeContato}
        ocultar={data.contacts.map((c) => c.id as string)}
        placeholder={t("Buscar contato por nome ou telefone")}
        rotuloConfirmar={t("Vincular")}
        onConfirmar={ligarContato}
        criarNovo={{
          rotulo: t("Criar contato"),
          acao: abrirNovoContato,
          aceita: (texto) => telefoneOuEmail(texto) !== null,
        }}
      />

      <NovoContato
        key={novoContato ? `novo|${novoContato.telefone}|${novoContato.email}` : "novo-fechado"}
        inicial={novoContato}
        personId={id}
        nome={data.person.full_name as string}
        onFechar={() => setNovoContato(null)}
        onCriado={() => void load()}
      />

      <EditarVinculo
        key={emEdicao ? `vinculo|${emEdicao.id}` : "vinculo-fechado"}
        vinculo={emEdicao}
        onFechar={() => setEmEdicao(null)}
        onSalvo={() => void load()}
      />
    </div>
  );
}
