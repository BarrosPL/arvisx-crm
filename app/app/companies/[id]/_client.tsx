"use client";

import { PencilSimple, Plus, Trash } from "@/lib/ui/icons";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import {
  ItemDaLista,
  ListaDoKit,
  MaisAcoesDoKit,
  ParesDoKit,
  VoltarPara,
} from "@/components/crm-b2b/kit-da-ficha";
import { telefoneLegivel } from "@/lib/channels/phone-variants";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { BuscarEEscolher, mensagemDeErro, type Opcao } from "@/components/crm-b2b/BuscarEEscolher";
import { CamposDoVinculo, VINCULO_VAZIO, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
import { AdicionarPessoaComContato } from "@/components/crm-b2b/AdicionarPessoaComContato";
import { EditarVinculo, type VinculoEmEdicao } from "@/components/crm-b2b/EditarVinculo";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { ROLE_RANK } from "@/lib/auth/types";

interface Props {
  id: string;
}

/**
 * Campos editáveis da empresa (issue #1937). O backend já aceitava PATCH desde
 * o início — o que faltava era uma ação na tela. CNPJ entra aqui porque a
 * correção de edição também cobre o formato: o handler normaliza e devolve
 * com máscara.
 */
const CAMPOS = [
  "legal_name",
  "trade_name",
  "cnpj",
  "email",
  "phone",
  "street",
  "number",
  "complement",
  "district",
  "city",
  "state",
  "zip_code",
] as const;

type Campo = (typeof CAMPOS)[number];
type Formulario = Record<Campo, string>;

function opcaoDePessoa(linha: Record<string, unknown>): Opcao {
  return {
    id: linha.id as string,
    titulo: linha.full_name as string,
    detalhe:
      (Array.isArray(linha.emails) ? (linha.emails as string[]).join(" · ") : null) ||
      (linha.email as string) ||
      null,
  };
}

function formularioVazio(): Formulario {
  return Object.fromEntries(CAMPOS.map((c) => [c, ""])) as Formulario;
}

function formularioDaEmpresa(empresa: Record<string, unknown>): Formulario {
  const f = formularioVazio();
  for (const campo of CAMPOS) {
    const valor = empresa[campo];
    f[campo] = typeof valor === "string" ? valor : "";
  }
  return f;
}

export function CompanyDetailClient({ id }: Props) {
  const t = useT();
  const router = useRouter();
  const { user, activeOrg } = useAuth();
  const [data, setData] = useState<{
    company: Record<string, unknown>;
    people: Array<Record<string, unknown>>;
    contacts: Array<Record<string, unknown>>;
    direct_contacts?: Array<Record<string, unknown>>;
  } | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<Formulario>(formularioVazio);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Celular (protótipo `mobile-novo`, `#/empresas/e1`): Enriquecer e Editar em
  // coluna, e o Excluir no "⋯" da barra da sub-tela.
  const celular = useTelaDeCelular();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pessoaAberto, setPessoaAberto] = useState(false);
  const [contatoAberto, setContatoAberto] = useState(false);
  const [vinculo, setVinculo] = useState<Vinculo>(VINCULO_VAZIO);
  const [erroDasPessoas, setErroDasPessoas] = useState<string | null>(null);
  const [emEdicao, setEmEdicao] = useState<VinculoEmEdicao | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/v1/companies/${id}`);
    const json = await res.json();
    if (res.ok) setData(json.data);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function enrich() {
    setEnriching(true);
    await fetch(`/api/v1/companies/${id}/enrich`, { method: "POST" });
    setEnriching(false);
    void load();
  }

  function abrirEdicao() {
    if (!data) return;
    setForm(formularioDaEmpresa(data.company));
    setEditError(null);
    setEditOpen(true);
  }

  async function salvar() {
    setSaving(true);
    setEditError(null);
    // `""` não passa pelo schema (`min(1)`): o valor vazio vira null, que o
    // handler grava como coluna nula.
    const body: Record<string, unknown> = {};
    for (const campo of CAMPOS) body[campo] = form[campo] === "" ? null : form[campo];
    const res = await fetch(`/api/v1/companies/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) {
      const dica = json?.error?.details?.dica;
      setEditError([json?.error?.message, dica].filter(Boolean).join(" ") || t("Não foi possível salvar."));
      return;
    }
    setEditOpen(false);
    void load();
  }

  async function excluir() {
    setDeleting(true);
    setDeleteError(null);
    const res = await fetch(`/api/v1/companies/${id}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    setDeleting(false);
    if (!res.ok) {
      // O motivo vem do servidor: 409 é vínculo que impede a exclusão, 403 é
      // papel insuficiente. A tela não inventa frase para isso.
      setDeleteError(json?.error?.message || t("Não foi possível excluir."));
      return;
    }
    setDeleteOpen(false);
    router.push("/app/companies");
  }

  // Mesmos degraus de app/app/contacts/[id]: `agent` para editar, `manager`
  // para excluir — o mesmo piso de requireRole() nas rotas.
  const podeEditar =
    Boolean(user.is_platform_admin && !user.support) ||
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);
  const podeExcluir =
    Boolean(user.is_platform_admin && !user.support) ||
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager);

  // Desfazer o vínculo é o DELETE company-people/:id, piso `agent` desde a
  // migration 9740. Excluir a EMPRESA segue `manager` (podeExcluir).
  const podeDesligarPessoa =
    Boolean(user.is_platform_admin && !user.support) ||
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);

  // Corrigir cargo/decisor é o PATCH company-people/:id, piso `agent`.
  const podeEditarVinculo =
    Boolean(user.is_platform_admin && !user.support) ||
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);

  async function ligarPessoa(pessoa: Opcao) {
    const res = await fetch("/api/v1/company-people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: id,
        person_id: pessoa.id,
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

  /** Cadastra a pessoa já ligada a esta empresa: o POST de pessoas aceita `company_id`. */
  async function criarPessoa(nome: string) {
    const res = await fetch("/api/v1/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: nome,
        company_id: id,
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

  async function desligarPessoa(vinculoId: string) {
    setErroDasPessoas(null);
    const res = await fetch(`/api/v1/company-people/${vinculoId}`, { method: "DELETE" });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (falha) setErroDasPessoas(falha);
    void load();
  }

  if (!data) {
    return <div className="p-6 text-muted-foreground">{t("Carregando…")}</div>;
  }

  const c = data.company;
  const nomeDaEmpresa = (c.trade_name as string) || (c.legal_name as string) || t("Empresa");

  // "Av. Cândido de Abreu, 470 — Centro Cívico, Curitiba/PR", como o protótipo.
  const rua = [c.street, c.number].filter(Boolean).join(", ");
  const cidade = [c.city, c.state].filter(Boolean).join("/");
  const lugar = [c.district, cidade].filter(Boolean).join(", ");
  const endereco = [rua, lugar].filter(Boolean).join(" — ");
  const cep = c.zip_code ? `CEP ${c.zip_code as string}` : "";

  const abertura = c.opened_at
    ? new Date(`${c.opened_at as string}T12:00:00`).toLocaleDateString(undefined, {
        month: "2-digit",
        year: "numeric",
      })
    : "—";
  const capital =
    typeof c.share_capital === "number" || typeof c.share_capital === "string"
      ? Number(c.share_capital).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
          maximumFractionDigits: 0,
        })
      : "—";
  const situacao = c.registration_status as string | null;

  // Telefones e e-mails: um item por telefone ou e-mail, com o dono embaixo.
  const itensDeContato: Array<{
    chave: string;
    icone: "phone" | "mail";
    texto: string;
    href: string;
    dono: string;
    /** O texto de baixo quando não é o padrão ("dono · da ficha da pessoa"). */
    sub?: string;
  }> = [];
  for (const p of data.people) {
    const person = p.people as { id: string; full_name: string; email?: string } | null;
    if (!person) continue;
    const dela = data.contacts.filter((ct) => ct.person_id === person.id);
    for (const ct of dela) {
      if (ct.phone_number)
        itensDeContato.push({
          chave: `${ct.id as string}-tel`,
          icone: "phone",
          texto: telefoneLegivel(ct.phone_number as string),
          href: `/app/contacts/${ct.id as string}`,
          dono: person.full_name,
        });
      if (ct.email)
        itensDeContato.push({
          chave: `${ct.id as string}-mail`,
          icone: "mail",
          texto: ct.email as string,
          href: `/app/contacts/${ct.id as string}`,
          dono: person.full_name,
        });
    }
    // O e-mail que está só na ficha da pessoa (ainda não é contato): leva à
    // ficha dela, onde "Juntar ao contato" o passa para o telefone.
    if (
      person.email &&
      !dela.some((ct) => String(ct.email ?? "").toLowerCase() === person.email!.toLowerCase())
    )
      itensDeContato.push({
        chave: `${person.id}-ficha`,
        icone: "mail",
        texto: person.email,
        href: `/app/people/${person.id}`,
        dono: person.full_name,
      });
  }
  // Contatos ligados direto à empresa, sem pessoa no meio.
  for (const ct of data.direct_contacts ?? []) {
    const nome =
      (ct.display_name as string) ||
      (ct.name as string) ||
      (ct.phone_number as string) ||
      (ct.email as string) ||
      "—";
    const sub = `${nome} · ${t("Ligado direto à empresa")}`;
    if (ct.phone_number)
      itensDeContato.push({
        chave: `${ct.id as string}-direto-tel`,
        icone: "phone",
        texto: telefoneLegivel(ct.phone_number as string),
        href: `/app/contacts/${ct.id as string}`,
        dono: nome,
        sub,
      });
    if (ct.email)
      itensDeContato.push({
        chave: `${ct.id as string}-direto-mail`,
        icone: "mail",
        texto: ct.email as string,
        href: `/app/contacts/${ct.id as string}`,
        dono: nome,
        sub,
      });
  }

  return (
    // Fidelidade (`#/empresas/e1`): "‹ Empresas", cabeçalho com "Empresa ·
    // razão social · CNPJ" e as três ações; Dados cadastrais e Enriquecimento
    // lado a lado; Pessoas / decisores (cada vínculo com o "⋯") e Telefones e
    // e-mails lado a lado.
    <div className="flex flex-col gap-6">
      <CabecalhoDaPagina
        antes={<VoltarPara href="/app/companies" rotulo={t("Empresas")} />}
        voltar={{ href: "/app/companies", rotulo: t("Empresas") }}
        menuDoCelular={
          podeExcluir ? (
            <ItemDoMenuDaSubtela
              perigo
              icone="trash"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              {t("Excluir empresa")}
            </ItemDoMenuDaSubtela>
          ) : undefined
        }
        titulo={nomeDaEmpresa}
        sub={[t("Empresa"), c.legal_name as string | null, c.cnpj as string | null]
          .filter(Boolean)
          .join(" · ")}
        acoes={
          celular ? undefined : <>
            <Button variant="outline" onClick={() => void enrich()} disabled={enriching}>
              <IconeDoMenu nome="sparkle" />
              {enriching ? t("Enriquecendo…") : t("Enriquecer CNPJ")}
            </Button>
            {podeEditar ? (
              <Button variant="outline" onClick={abrirEdicao}>
                <PencilSimple className="size-5" aria-hidden />
                {t("Editar empresa")}
              </Button>
            ) : null}
            {podeExcluir ? (
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
              >
                <Trash className="size-5" aria-hidden />
                {t("Excluir empresa")}
              </Button>
            ) : null}
          </>
        }
      />
      {celular && (
        <div className="-mt-3 grid gap-2">
          <Button variant="outline" className="w-full" onClick={() => void enrich()} disabled={enriching}>
            {enriching ? t("Enriquecendo…") : t("Enriquecer CNPJ")}
          </Button>
          {podeEditar ? (
            <Button variant="outline" className="w-full" onClick={abrirEdicao}>
              {t("Editar empresa")}
            </Button>
          ) : null}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <CartaoDoKit titulo={t("Dados cadastrais")}>
          <ParesDoKit
            pares={[
              [t("Razão social"), (c.legal_name as string) || "—"],
              [
                t("Situação"),
                situacao ? (
                  <Badge variant={situacao.toUpperCase() === "ATIVA" ? "success" : "error"}>
                    {situacao.charAt(0).toUpperCase() + situacao.slice(1).toLowerCase()}
                  </Badge>
                ) : (
                  "—"
                ),
              ],
              [t("Porte"), (c.company_size as string) || "—"],
              [t("Endereço"), [endereco, cep].filter(Boolean).join(" · ") || "—"],
            ]}
          />
        </CartaoDoKit>
        <CartaoDoKit titulo={t("Enriquecimento")}>
          <ParesDoKit
            pares={[
              [
                t("Atividade"),
                <span key="cnae" title={(c.main_cnae_code as string) || undefined}>
                  {(c.main_cnae_description as string) || (c.main_cnae_code as string) || "—"}
                </span>,
              ],
              [t("Abertura"), abertura],
              [t("Capital social"), capital],
            ]}
          />
          {/* O estado da consulta à Receita, só quando ela não terminou bem. */}
          {c.enrichment_status === "pending" || c.enrichment_status === "processing" ? (
            <p className="text-[13px] text-text-subtle" role="status">
              {t("Consultando…")}
            </p>
          ) : c.enrichment_status === "failed" ? (
            <p className="text-[13px] text-error-fg" role="status">
              {t("Consulta falhou")}
              {c.enrichment_error ? `: ${c.enrichment_error as string}` : ""}
            </p>
          ) : null}
        </CartaoDoKit>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <CartaoDoKit titulo={t("Pessoas / decisores")}>
          {erroDasPessoas ? (
            <p className="text-sm text-destructive" role="alert">
              {erroDasPessoas}
            </p>
          ) : null}
          {data.people.length === 0 ? (
            <p className="text-sm text-text-muted">{t("Nenhuma pessoa vinculada.")}</p>
          ) : (
            <ListaDoKit>
              {data.people.map((p) => {
                const person = p.people as { id: string; full_name: string; email?: string } | null;
                const nome = person?.full_name ?? "";
                const itens = [
                  ...(podeEditarVinculo
                    ? [
                        {
                          rotulo: t("Editar vínculo"),
                          icone: <PencilSimple className="size-4" aria-hidden />,
                          aoEscolher: () =>
                            setEmEdicao({
                              id: p.id as string,
                              nome,
                              job_title: (p.job_title as string | null) ?? null,
                              is_decision_maker: Boolean(p.is_decision_maker),
                            }),
                        },
                      ]
                    : []),
                  ...(podeDesligarPessoa
                    ? [
                        {
                          rotulo: t("Remover"),
                          icone: <Trash className="size-4" aria-hidden />,
                          perigo: true,
                          aoEscolher: () => void desligarPessoa(p.id as string),
                        },
                      ]
                    : []),
                ];
                return (
                  <ItemDaLista
                    key={p.id as string}
                    icone="user"
                    titulo={
                      <>
                        {person ? (
                          <Link className="underline underline-offset-2" href={`/app/people/${person.id}`}>
                            {person.full_name}
                          </Link>
                        ) : (
                          "—"
                        )}
                        {p.is_decision_maker ? (
                          <Badge className="border-transparent bg-ouro-fundo text-ouro-texto">
                            {t("Decisor")}
                          </Badge>
                        ) : null}
                      </>
                    }
                    sub={(p.job_title as string) || undefined}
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
          {/* Piso `agent` para ADICIONAR (migration 9370); remover o vínculo segue `manager`. */}
          {podeEditarVinculo ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setPessoaAberto(true)}>
                <Plus className="size-5" aria-hidden />
                {t("Adicionar pessoa")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setContatoAberto(true)}>
                <Plus className="size-5" aria-hidden />
                {t("Adicionar pessoa com contato")}
              </Button>
            </div>
          ) : null}
        </CartaoDoKit>

        {/* Telefones e e-mails das pessoas da empresa, cada um com o dono
            embaixo (issue #3198: dava para não saber de quem era o número). */}
        <CartaoDoKit titulo={t("Telefones e e-mails")}>
          {itensDeContato.length === 0 ? (
            <p className="text-sm text-text-muted">
              {t("Nenhum telefone ligado às pessoas desta empresa.")}
            </p>
          ) : (
            <ListaDoKit>
              {itensDeContato.map((it) => (
                <ItemDaLista
                  key={it.chave}
                  icone={it.icone}
                  titulo={
                    <Link href={it.href} className="hover:underline">
                      {it.texto}
                    </Link>
                  }
                  sub={it.sub ?? `${it.dono} · ${t("da ficha da pessoa")}`}
                />
              ))}
            </ListaDoKit>
          )}
        </CartaoDoKit>
      </div>

      <BuscarEEscolher
        aberto={pessoaAberto}
        onAbertoChange={(a) => {
          setPessoaAberto(a);
          if (!a) setVinculo(VINCULO_VAZIO);
        }}
        titulo={t("Adicionar pessoa")}
        endpoint="/api/v1/people"
        mapear={opcaoDePessoa}
        ocultar={data.people
          .map((p) => (p.people as { id: string } | null)?.id)
          .filter((x): x is string => Boolean(x))}
        placeholder={t("Buscar pessoa por nome ou e-mail")}
        rotuloConfirmar={t("Adicionar")}
        onConfirmar={ligarPessoa}
        criarNovo={{ rotulo: t("Criar nova pessoa"), acao: criarPessoa }}
      >
        <CamposDoVinculo valor={vinculo} onChange={setVinculo} />
      </BuscarEEscolher>

      <AdicionarPessoaComContato
        empresaId={id}
        aberto={contatoAberto}
        onAbertoChange={setContatoAberto}
        onSalvo={() => void load()}
      />

      <EditarVinculo
        key={emEdicao ? `vinculo|${emEdicao.id}` : "vinculo-fechado"}
        vinculo={emEdicao}
        onFechar={() => setEmEdicao(null)}
        onSalvo={() => void load()}
      />

      <Dialog
        open={editOpen}
        onOpenChange={(aberto) => {
          setEditOpen(aberto);
          if (!aberto) setEditError(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Editar empresa")}</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto py-2 pr-1">
            <div className="grid gap-1.5">
              <Label>{t("Razão social")}</Label>
              <Input
                value={form.legal_name}
                maxLength={500}
                onChange={(e) => setForm({ ...form, legal_name: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("Nome fantasia")}</Label>
              <Input
                value={form.trade_name}
                maxLength={500}
                onChange={(e) => setForm({ ...form, trade_name: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>CNPJ</Label>
              <Input
                value={form.cnpj}
                placeholder="00.000.000/0000-00"
                maxLength={32}
                onChange={(e) => setForm({ ...form, cnpj: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>{t("E-mail")}</Label>
                <Input
                  type="email"
                  value={form.email}
                  maxLength={254}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("Telefone")}</Label>
                <Input
                  value={form.phone}
                  maxLength={40}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="grid gap-1.5">
                <Label>{t("Rua")}</Label>
                <Input
                  value={form.street}
                  maxLength={300}
                  onChange={(e) => setForm({ ...form, street: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("Número")}</Label>
                <Input
                  value={form.number}
                  maxLength={40}
                  onChange={(e) => setForm({ ...form, number: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>{t("Complemento")}</Label>
                <Input
                  value={form.complement}
                  maxLength={120}
                  onChange={(e) => setForm({ ...form, complement: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("Bairro")}</Label>
                <Input
                  value={form.district}
                  maxLength={120}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_5rem_9rem]">
              <div className="grid gap-1.5">
                <Label>{t("Cidade")}</Label>
                <Input
                  value={form.city}
                  maxLength={120}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>UF</Label>
                <Input
                  value={form.state}
                  maxLength={2}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>CEP</Label>
                <Input
                  value={form.zip_code}
                  maxLength={16}
                  onChange={(e) => setForm({ ...form, zip_code: e.target.value })}
                />
              </div>
            </div>
            {editError ? (
              <p className="text-sm text-destructive" role="alert">
                {editError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              {t("Cancelar")}
            </Button>
            <Button onClick={() => void salvar()} disabled={saving}>
              {saving ? t("Salvando…") : t("Salvar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteOpen}
        onOpenChange={(aberto) => {
          setDeleteOpen(aberto);
          if (!aberto) setDeleteError(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Excluir empresa")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <p>
              {t(
                "A exclusão apaga o cadastro da empresa. Se houver pessoas vinculadas, a exclusão é recusada e a tela mostra o motivo; nada é apagado.",
              )}
            </p>
            <p className="font-medium">
              {(c.legal_name as string) || (c.trade_name as string) || t("Empresa")}
              {c.cnpj ? ` — ${c.cnpj as string}` : ""}
            </p>
            {deleteError ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive" role="alert">
                {deleteError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              {t("Cancelar")}
            </Button>
            <Button variant="destructive" onClick={() => void excluir()} disabled={deleting}>
              {deleting ? t("Excluindo…") : t("Excluir")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
