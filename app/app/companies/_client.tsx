"use client";

import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { BuscaDoKit } from "@/components/ui/kit-do-prototipo";
import { VazioDoKit, useDataCurta } from "@/components/crm-b2b/kit-da-ficha";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle, Plus } from "@/lib/ui/icons";
import { FormPessoaComContato } from "@/components/crm-b2b/FormPessoaComContato";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Paginacao } from "@/components/ui/paginacao";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

/** "BAIXADA" (como a Receita devolve) vira "Baixada". */
function situacaoLegivel(bruto: string): string {
  const s = bruto.trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
import { useT } from "@/hooks/i18n/useT";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { ListaDoCadastroNoCelular } from "@/components/crm-celular/ListaDoCadastroNoCelular";

interface CompanyRow {
  id: string;
  trade_name: string | null;
  legal_name: string | null;
  cnpj: string | null;
  city: string | null;
  state: string | null;
  registration_status: string | null;
  enrichment_status: string;
  updated_at: string;
}

export function CompaniesListClient() {
  const t = useT();
  const dataCurta = useDataCurta();
  const router = useRouter();
  const celular = useTelaDeCelular();
  const [rows, setRows] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [total, setTotal] = useState(0);
  const [ordem, setOrdem] = useState<"updated_at" | "legal_name">("updated_at");
  const [direcao, setDirecao] = useState<"asc" | "desc">("desc");
  const [erroLista, setErroLista] = useState(false);
  const sequencia = useRef(0);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [legalName, setLegalName] = useState("");
  const [tradeName, setTradeName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [street, setStreet] = useState("");
  const [number, setNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  // 2º passo do cadastro: a empresa já existe e o diálogo pede a primeira pessoa.
  const [criada, setCriada] = useState<{ id: string; nome: string } | null>(null);
  const [salvandoPessoa, setSalvandoPessoa] = useState(false);
  const [consulting, setConsulting] = useState(false);
  const consultaAtual = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Aviso que NÃO é erro: consulta ok, mas algo o usuário precisa ver. */
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(() => {
      setPagina(1);
      setSearch(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  const load = useCallback(async () => {
    const id = ++sequencia.current;
    await Promise.resolve();
    if (id !== sequencia.current) return;
    setLoading(true);
    setErroLista(false);
    const qs = new URLSearchParams({
      page: String(pagina),
      limit: String(tamanho),
      order_by: ordem,
      order_dir: direcao,
    });
    if (search) qs.set("search", search);
    try {
      const res = await fetch(`/api/v1/companies?${qs.toString()}`);
      if (!res.ok) throw new Error("Falha na lista");
      const json = await res.json();
      if (id !== sequencia.current) return;
      const n = Number(json.meta?.total ?? 0);
      const ultima = Math.max(1, Math.ceil(n / tamanho));
      if (pagina > ultima) {
        setPagina(ultima);
        return;
      }
      setTotal(n);
      setRows(Array.isArray(json.data) ? json.data : []);
    } catch {
      if (id === sequencia.current) setErroLista(true);
    } finally {
      if (id === sequencia.current) setLoading(false);
    }
  }, [search, pagina, tamanho, ordem, direcao]);

  function ordenar(coluna: "updated_at" | "legal_name") {
    setDirecao(ordem === coluna && direcao === "asc" ? "desc" : "asc");
    setOrdem(coluna);
    setPagina(1);
  }

  useEffect(() => {
    void Promise.resolve().then(load);
    return () => { sequencia.current += 1; };
  }, [load]);

  useEffect(() => () => consultaAtual.current?.abort(), []);

  function cancelarConsulta() {
    if (!consultaAtual.current) return;
    consultaAtual.current.abort();
    consultaAtual.current = null;
    setConsulting(false);
  }

  /**
   * Consulta ANTES de criar (#1937): o CNPJ vai pra BrasilAPI, os dados públicos
   * preenchem o formulário e quem cria revisa. Nada é gravado aqui — a rota de
   * lookup só lê.
   */
  async function consultar() {
    if (consultaAtual.current) return;
    const consulta = new AbortController();
    consultaAtual.current = consulta;
    setConsulting(true);
    setError(null);
    setAviso(null);
    try {
      const res = await fetch(`/api/v1/companies/lookup?cnpj=${encodeURIComponent(cnpj)}`, {
        signal: consulta.signal,
      });
      const json = await res.json();
      if (consulta.signal.aborted) return;
      if (!res.ok) {
        const dica = json?.error?.details?.dica;
        setError(
          [json?.error?.message ?? t("Não foi possível consultar o CNPJ."), dica]
            .filter(Boolean)
            .join(" "),
        );
        return;
      }
      const dados = json?.data;
      const f = dados?.fields;
      if (typeof dados?.cnpj !== "string" || !f || typeof f !== "object" || Array.isArray(f)) {
        setError(t("Não foi possível consultar o CNPJ."));
        return;
      }
      setLegalName((atual) => (f.legal_name as string) || atual);
      setTradeName((atual) => (f.trade_name as string) || atual);
      setStreet((f.street as string) || "");
      setNumber((f.number as string) || "");
      setComplement((f.complement as string) || "");
      setDistrict((f.district as string) || "");
      setCity((f.city as string) || "");
      setState((f.state as string) || "");
      setZipCode((f.zip_code as string) || "");
      setEmail((f.email as string) || "");
      setPhone((f.phone as string) || "");
      setCnpj(dados.cnpj);
      setAviso(
        dados.already_registered
          ? t("Já existe uma empresa com este CNPJ nesta organização. Revise antes de criar.")
          : t("Dados públicos preenchidos. Revise antes de criar."),
      );
    } catch {
      if (!consulta.signal.aborted) setError(t("Não foi possível consultar o CNPJ."));
    } finally {
      if (consultaAtual.current === consulta) {
        consultaAtual.current = null;
        if (!consulta.signal.aborted) setConsulting(false);
      }
    }
  }

  async function create() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/v1/companies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        legal_name: legalName || null,
        trade_name: tradeName || null,
        cnpj: cnpj || null,
        street: street || null,
        number: number || null,
        complement: complement || null,
        district: district || null,
        city: city || null,
        state: state || null,
        zip_code: zipCode || null,
        email: email || null,
        phone: phone || null,
        enrich: true,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json.error?.message ?? t("Não foi possível criar."));
      return;
    }
    const nome = tradeName || legalName || cnpj;
    setLegalName("");
    setTradeName("");
    setCnpj("");
    setStreet("");
    setNumber("");
    setComplement("");
    setDistrict("");
    setCity("");
    setState("");
    setZipCode("");
    setEmail("");
    setPhone("");
    setAviso(null);
    // Cadastro seguido: o diálogo NÃO fecha. Vira o 2º passo ("quem fala por ela?")
    // e só depois leva à página da empresa. Os campos do 1º passo foram limpos
    // acima: sem CNPJ não há trava de duplicata, e voltar a um formulário cheio
    // convidaria a criar a mesma empresa duas vezes.
    const novoId = (json?.data as { id?: string } | undefined)?.id;
    if (novoId) {
      setCriada({ id: novoId, nome });
      return;
    }
    setCreateOpen(false);
    void load();
  }

  /** Toda saída do 2º passo (Salvar, Pular, Esc, X) termina na página da empresa. */
  function irParaEmpresa() {
    const id = criada?.id;
    setCreateOpen(false);
    setCriada(null);
    if (id) router.push(`/app/companies/${id}`);
    else void load();
  }

  const novaEmpresa = (
    <Button onClick={() => mudarAbertura(true)}>
      <Plus className="size-4" />
      {t("Nova empresa")}
    </Button>
  );
  function mudarAbertura(aberto: boolean) {
    if (!aberto && criada) {
      if (!salvandoPessoa) irParaEmpresa();
      return;
    }
    if (!aberto) cancelarConsulta();
    setCreateOpen(aberto);
    if (aberto) {
      setError(null);
      setAviso(null);
    }
  }

  return (
    // Fidelidade (`#/empresas`): `.page` com 24px entre os blocos, cabeçalho,
    // a busca do kit e a tabela em cartão; vazio = `APP.empty` com "Nova empresa".
    <div className="flex flex-col gap-6">
      {celular ? (
        <ListaDoCadastroNoCelular
          titulo={t("Empresas")}
          sub={t("Cadastro por CNPJ, com dados da BrasilAPI")}
          atual="empresas"
          rotuloDaBusca={t("Buscar por nome ou CNPJ")}
          busca={searchInput}
          aoBuscar={setSearchInput}
          carregando={loading}
          icone="building"
          vazio={
            <VazioDoKit
              titulo={search ? t("Nada encontrado.") : t("Nenhuma empresa ainda.")}
              acao={<Button onClick={() => mudarAbertura(true)}>{t("Nova empresa")}</Button>}
            />
          }
          itens={rows.map((c) => ({
            id: c.id,
            href: `/app/companies/${c.id}`,
            titulo: c.trade_name || c.legal_name || "—",
            linha: c.legal_name || undefined,
            rodape: (
              <>
                {[c.city, c.state].filter(Boolean).join("/") && (
                  <span>{[c.city, c.state].filter(Boolean).join("/")}</span>
                )}
                {c.registration_status ? (
                  <Badge
                    variant={c.registration_status.toUpperCase() === "ATIVA" ? "success" : "warning"}
                  >
                    {situacaoLegivel(c.registration_status)}
                  </Badge>
                ) : c.enrichment_status === "pending" || c.enrichment_status === "processing" ? (
                  <span>{t("Consultando…")}</span>
                ) : c.enrichment_status === "failed" ? (
                  <span>{t("Consulta falhou")}</span>
                ) : null}
                <span>
                  {t("Atualizado")} {dataCurta(c.updated_at)}
                </span>
              </>
            ),
          }))}
          rotuloDoNovo={t("Nova empresa")}
          aoNovo={() => mudarAbertura(true)}
        />
      ) : (
      <>
      <CabecalhoDaPagina
        titulo={t("Empresas")}
        sub={t("Cadastro por CNPJ, com dados da BrasilAPI.")}
        acoes={novaEmpresa}
      />

      <BuscaDoKit rotulo={t("Buscar por nome ou CNPJ")} valor={searchInput} aoMudar={setSearchInput} />

      {!loading && !erroLista && rows.length === 0 ? (
        <VazioDoKit
          titulo={search ? t("Nada encontrado.") : t("Nenhuma empresa ainda.")}
          acao={
            <Button onClick={() => mudarAbertura(true)}>{t("Nova empresa")}</Button>
          }
        />
      ) : (
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Nome fantasia")}</TableHead>
              <TableHead
                aria-sort={
                  ordem === "legal_name" ? (direcao === "asc" ? "ascending" : "descending") : "none"
                }
              >
                <button type="button" onClick={() => ordenar("legal_name")}>
                  {t("Razão social")}{" "}
                  {ordem === "legal_name" ? (direcao === "asc" ? "↑" : "↓") : "↕"}
                </button>
              </TableHead>
              <TableHead>{t("Cidade/UF")}</TableHead>
              <TableHead>{t("Situação")}</TableHead>
              <TableHead
                aria-sort={
                  ordem === "updated_at" ? (direcao === "asc" ? "ascending" : "descending") : "none"
                }
              >
                <button type="button" onClick={() => ordenar("updated_at")}>
                  {t("Atualizado")} {ordem === "updated_at" ? (direcao === "asc" ? "↑" : "↓") : "↕"}
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {t("Carregando…")}
                </TableCell>
              </TableRow>
            ) : erroLista ? (
              <TableRow>
                <TableCell colSpan={5}>
                  <span role="alert">{t("Não foi possível carregar as empresas.")}</span>{" "}
                  <Button variant="outline" size="sm" onClick={() => void load()}>
                    {t("Tentar novamente")}
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link className="font-semibold underline-offset-2 hover:underline" href={`/app/companies/${c.id}`}>
                      {c.trade_name || c.legal_name || "—"}
                    </Link>
                  </TableCell>
                  <TableCell>{c.legal_name || "—"}</TableCell>
                  <TableCell>
                    {[c.city, c.state].filter(Boolean).join("/") || "—"}
                  </TableCell>
                  {/* A situação na etiqueta do protótipo (Ativa em verde, as
                      demais da Receita em vermelho). */}
                  <TableCell>
                    {c.registration_status ? (
                      <Badge
                        variant={c.registration_status.toUpperCase() === "ATIVA" ? "success" : "error"}
                      >
                        {situacaoLegivel(c.registration_status)}
                      </Badge>
                    ) : (
                      // Sem situação da Receita: o estado da consulta em português
                      // (o código cru, "completed", vazava na tela).
                      <span className="text-text-muted">
                        {c.enrichment_status === "pending" || c.enrichment_status === "processing"
                          ? t("Consultando…")
                          : c.enrichment_status === "failed"
                            ? t("Consulta falhou")
                            : "—"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell title={new Date(c.updated_at).toLocaleString()}>
                    {dataCurta(c.updated_at)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
      )}
      </>
      )}
      {!erroLista && (total > 0 || loading) && (
        <Paginacao
          pagina={pagina}
          totalDePaginas={Math.max(1, Math.ceil(total / tamanho))}
          total={total}
          tamanho={tamanho}
          onPagina={setPagina}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
          carregando={loading}
        />
      )}

      <Dialog open={createOpen} onOpenChange={mudarAbertura}>
        <DialogContent
          onInteractOutside={(e) => criada && e.preventDefault()}
          onEscapeKeyDown={(e) => salvandoPessoa && e.preventDefault()}
        >
          {criada ? (
            <>
              <DialogHeader>
                <DialogTitle>{t("Empresa criada — quem fala por ela?")}</DialogTitle>
                <DialogDescription className="flex items-center gap-2">
                  <CheckCircle className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span role="status">
                    {t("Empresa criada")}
                    {criada.nome ? `: ${criada.nome}` : ""}
                  </span>
                </DialogDescription>
              </DialogHeader>
              <FormPessoaComContato
                key={criada.id}
                empresaId={criada.id}
                rotuloSecundario={t("Pular por agora")}
                onSecundario={irParaEmpresa}
                onSalvandoChange={setSalvandoPessoa}
                onSalvo={irParaEmpresa}
              />
            </>
          ) : (
            <>
          <DialogHeader>
            <DialogTitle>{t("Nova empresa")}</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto py-2 pr-1">
            <div className="grid gap-1.5">
              <Label>CNPJ</Label>
              <div className="flex gap-2">
                <Input
                  value={cnpj}
                  onChange={(e) => {
                    cancelarConsulta();
                    setCnpj(e.target.value);
                    setError(null);
                    setAviso(null);
                  }}
                  placeholder="00.000.000/0000-00"
                  maxLength={32}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void consultar()}
                  disabled={saving || consulting || !cnpj.trim()}
                >
                  {consulting ? t("Consultando…") : t("Consultar CNPJ")}
                </Button>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label>{t("Razão social")}</Label>
              <Input value={legalName} onChange={(e) => setLegalName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>{t("Nome fantasia")}</Label>
              <Input value={tradeName} onChange={(e) => setTradeName(e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>{t("E-mail")}</Label>
                <Input
                  type="email"
                  value={email}
                  maxLength={254}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("Telefone")}</Label>
                <Input value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <div className="grid gap-1.5">
                <Label>{t("Rua")}</Label>
                <Input
                  value={street}
                  maxLength={300}
                  onChange={(e) => setStreet(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("Número")}</Label>
                <Input value={number} maxLength={40} onChange={(e) => setNumber(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>{t("Complemento")}</Label>
                <Input
                  value={complement}
                  maxLength={120}
                  onChange={(e) => setComplement(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("Bairro")}</Label>
                <Input
                  value={district}
                  maxLength={120}
                  onChange={(e) => setDistrict(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_5rem_9rem]">
              <div className="grid gap-1.5">
                <Label>{t("Cidade")}</Label>
                <Input value={city} maxLength={120} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label>UF</Label>
                <Input
                  value={state}
                  maxLength={2}
                  onChange={(e) => setState(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>CEP</Label>
                <Input
                  value={zipCode}
                  maxLength={16}
                  onChange={(e) => setZipCode(e.target.value)}
                />
              </div>
            </div>
            {aviso ? (
              <p
                role="status"
                className="rounded-md border border-warning/40 bg-warning-bg p-3 text-sm text-warning-fg"
              >
                {aviso}
              </p>
            ) : null}
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => mudarAbertura(false)}>
              {t("Cancelar")}
            </Button>
            <Button onClick={() => void create()} disabled={saving || consulting || (!legalName && !tradeName && !cnpj)}>
              {saving ? t("Salvando…") : t("Criar")}
            </Button>
          </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
