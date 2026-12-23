"use client";
import Link from "next/link";
import { MenuDaLinhaNoCelular } from "@/components/area/MenuDaLinhaNoCelular";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { ArrowClockwise, DotsThree, PencilSimple, Sparkle, Trash, X } from "@phosphor-icons/react";

import { CONFIGURAR_PROPOSTAS } from "@/components/area/ConfigurarDaArea";
import { CabecalhoDeConfigurar } from "@/components/shell/CabecalhoDeConfigurar";
import { Aviso } from "@/components/ui/aviso";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { ApiSuccess } from "@/lib/api/wrappers";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
interface ModeloListado {
  slug: string;
  nome: string;
  origem: "plataforma" | "personalizado" | "empresa";
  secoes: number;
  version: number;
  oculto?: boolean;
}

const ROTULO_DA_ORIGEM: Record<ModeloListado["origem"], string> = {
  plataforma: "Plataforma",
  personalizado: "Personalizado",
  empresa: "Da empresa",
};

export const CHAVE_DO_MODELO_IMPORTADO = "modelo-importado";

export function ModelosDeProposta() {
  const t = useT();
  const router = useRouter();
  const salvo = useSearchParams().get("salvo");
  const [faixaFechada, setFaixaFechada] = useState(false);
  const [modelos, setModelos] = useState<ModeloListado[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [andamento, setAndamento] = useState<string | null>(null);
  const [nomeNovo, setNomeNovo] = useState("");
  const [recarga, setRecarga] = useState(0);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [propostasDesligadas, setPropostasDesligadas] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  const [uploadAberto, setUploadAberto] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<ModeloListado[]>>("/api/v1/settings/proposal-templates", { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setModelos(res.data))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        // Com as propostas desligadas na organização, a rota responde 404
        // `not_found` (lib/propostas/porta.ts): a tela mora num local que a
        // empresa não habilitou. Em vez do toast cru e do "Carregando…"
        // infinito, um estado próprio com o caminho para ligar.
        if (e instanceof ApiError && e.code === "not_found") {
          setPropostasDesligadas(true);
          return;
        }
        showApiError(e);
      });
    return () => controller.abort();
  }, [recarga]);

  async function acao(fn: () => Promise<unknown>) {
    setOcupado(true);
    try {
      await fn();
      setRecarga((n) => n + 1);
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  async function importar(file: File) {
    setOcupado(true);
    setMensagem(null);
    setAndamento(t("Lendo o arquivo…"));
    const avisoDeIa = setTimeout(
      () => setAndamento(t("A IA está montando as seções (pode levar até um minuto)…")),
      3000,
    );
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v1/settings/proposal-templates/importar", { method: "POST", body: form, credentials: "same-origin" });
      // O proxy pode cortar a resposta por tempo e devolver corpo que não é
      // JSON: sem esta guarda o `res.json()` lançava e a tela ficava em
      // silêncio, com o botão preso em "ocupado".
      const corpo = (await res.json().catch(() => null)) as {
        data?: { disponivel: boolean; motivo?: string; modelo?: unknown };
        error?: { message: string };
      } | null;
      if (!corpo) {
        setMensagem(t("A leitura demorou demais e foi interrompida. Tente de novo; se repetir, envie um arquivo menor."));
        return;
      }
      if (!res.ok) {
        setMensagem(corpo.error?.message ?? t("Não consegui ler este arquivo."));
        return;
      }
      if (!corpo.data?.disponivel) {
        setMensagem(corpo.data?.motivo ?? t("A IA não está disponível agora."));
        return;
      }
      if (!corpo.data.modelo) {
        setMensagem(t("A IA não conseguiu montar um modelo com este arquivo."));
        return;
      }
      try {
        window.sessionStorage.setItem(CHAVE_DO_MODELO_IMPORTADO, JSON.stringify(corpo.data.modelo));
      } catch {
        setMensagem(t("O navegador bloqueou o armazenamento temporário; libere e tente de novo."));
        return;
      }
      router.push("/app/settings/tenant/proposals/modelos/novo");
    } finally {
      clearTimeout(avisoDeIa);
      setAndamento(null);
      setOcupado(false);
    }
  }

  if (propostasDesligadas) {
    return (
      <div className="w-full space-y-4 lg:space-y-6">
      <CabecalhoDeConfigurar
        titulo={t("Modelos de proposta")}
        area={t("Propostas")}
        voltarHref="/app/proposals"
        itens={CONFIGURAR_PROPOSTAS}
        atual="/app/settings/tenant/proposals/modelos"
      />
        <Aviso
          tipo="warning"
          acoes={
            <Button asChild variant="outline" size="sm">
              <Link href="/app/settings/tenant/proposals">{t("Ir para Configurações › Propostas")}</Link>
            </Button>
          }
        >
          {t("As propostas estão desligadas para esta organização. Para editar os modelos, ligue as propostas em Configurações › Propostas e salve.")}
        </Aviso>
      </div>
    );
  }

  if (!modelos) return <div className="p-6">{t("Carregando…")}</div>;

  async function criarEmBranco() {
    await acao(async () => {
      const res = await apiClient.post<ApiSuccess<{ slug: string }>>("/api/v1/settings/proposal-templates", { acao: "novo", nome: nomeNovo.trim() });
      setNovoAberto(false);
      router.push(`/app/settings/tenant/proposals/modelos/${res.data.slug}`);
    });
  }

  function confirmarERemover(m: ModeloListado) {
    const pergunta = m.origem === "personalizado"
      ? t("Voltar ao modelo da plataforma? As mudanças da empresa deixam de valer nas próximas propostas.")
      : t("Remover este modelo? As propostas já enviadas não mudam.");
    if (window.confirm(pergunta)) void acao(() => apiClient.delete(`/api/v1/settings/proposal-templates/${m.slug}`));
  }

  // Protótipo #/propostas/configurar/modelos: topo do "Configurar", a linha
  // "Modelos de proposta" com Novo modelo em branco e Criar a partir da
  // proposta que já uso (cada um num modal pequeno), a tabela Modelo / Origem /
  // Em uso com as ações no "⋯", e o aviso informativo embaixo.
  return (
    <div className="w-full space-y-4 lg:space-y-6">
      <CabecalhoDeConfigurar
        titulo={t("Modelos de proposta")}
        area={t("Propostas")}
        voltarHref="/app/proposals"
        itens={CONFIGURAR_PROPOSTAS}
        atual="/app/settings/tenant/proposals/modelos"
      />

      {salvo && !faixaFechada ? (
        <Aviso
          tipo="success"
          role="status"
          acoes={
            <Button type="button" size="sm" variant="ghost" onClick={() => setFaixaFechada(true)}>
              {t("Fechar")}
            </Button>
          }
        >
          {t("Modelo «{nome}» salvo.").replace("{nome}", salvo)}
        </Aviso>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">{t("Modelos de proposta")}</h2>
        <Button variant="outline" disabled={ocupado} onClick={() => setNovoAberto(true)}>
          {t("Novo modelo em branco")}
        </Button>
        <Button disabled={ocupado} onClick={() => setUploadAberto(true)}>
          <Sparkle size={16} aria-hidden />
          {t("Criar a partir da proposta que já uso")}
        </Button>
      </div>

      {ocupado && andamento ? <p role="status" className="text-sm text-muted-foreground">{andamento}</p> : null}
      {mensagem ? <p role="alert" className="text-sm text-error-fg">{mensagem}</p> : null}

      <div className="overflow-x-auto rounded-md border border-border bg-surface">
        <table className={`w-full text-sm ${TABELA_LISTA_NO_CELULAR}`}>
          <thead>
            <tr className="border-b border-border text-left text-xs text-text-muted">
              <th scope="col" className="px-4 py-2.5 font-semibold">{t("Modelo")}</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">{t("Origem")}</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">{t("Em uso")}</th>
              <th scope="col" className="w-12 px-4 py-2.5"><span className="sr-only">{t("Ações")}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {modelos.map((m) => (
              <tr key={m.slug}>
                <td className="px-4 py-3.5">
                  {m.origem === "plataforma" ? (
                    <span>{m.nome}</span>
                  ) : (
                    <Link href={`/app/settings/tenant/proposals/modelos/${m.slug}`} className="font-semibold underline-offset-4 hover:underline">
                      {m.nome}
                    </Link>
                  )}
                  <span className="sr-only"> · {m.secoes} {t("seções")}</span>
                </td>
                <td className="px-4 py-3.5">{t(ROTULO_DA_ORIGEM[m.origem])}</td>
                <td className="px-4 py-3.5">
                  {m.oculto ? (
                    <Badge variant="neutral">{t("Desligado — não aparece para a IA nem no seletor")}</Badge>
                  ) : (
                    <Badge variant="success">{t("Usando")}</Badge>
                  )}
                </td>
                <td className="px-4 py-2 text-right">
                  {/* Celular (regra 621): as MESMAS ações do menu numa folha de baixo. */}
                  <MenuDaLinhaNoCelular
                    titulo={m.nome}
                    opcoes={[
                      m.origem === "plataforma"
                        ? {
                            chave: "personalizar",
                            rotulo: t("Personalizar"),
                            icone: <PencilSimple size={20} aria-hidden />,
                            desabilitada: ocupado,
                            aoEscolher: () =>
                              void acao(async () => {
                                await apiClient.post("/api/v1/settings/proposal-templates", { acao: "personalizar", base_slug: m.slug });
                                router.push(`/app/settings/tenant/proposals/modelos/${m.slug}`);
                              }),
                          }
                        : {
                            chave: "editar",
                            rotulo: t("Editar"),
                            icone: <PencilSimple size={20} aria-hidden />,
                            href: `/app/settings/tenant/proposals/modelos/${m.slug}`,
                          },
                      ...(m.origem === "plataforma" || m.origem === "personalizado"
                        ? [{
                            chave: "usar",
                            rotulo: m.oculto ? t("Usar") : t("Não usar"),
                            icone: <X size={20} aria-hidden />,
                            desabilitada: ocupado,
                            aoEscolher: () =>
                              void acao(() =>
                                apiClient.post("/api/v1/settings/proposal-templates", {
                                  acao: m.oculto ? "mostrar" : "ocultar",
                                  slug: m.slug,
                                }),
                              ),
                          }]
                        : []),
                      ...(m.origem !== "plataforma"
                        ? [{
                            chave: "remover",
                            rotulo: m.origem === "personalizado" ? t("Voltar ao modelo da plataforma") : t("Remover"),
                            icone: m.origem === "personalizado" ? <ArrowClockwise size={20} aria-hidden /> : <Trash size={20} aria-hidden />,
                            perigo: m.origem !== "personalizado",
                            desabilitada: ocupado,
                            aoEscolher: () => confirmarERemover(m),
                          }]
                        : []),
                    ]}
                  />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" size="icon" variant="ghost" disabled={ocupado} aria-label={`${t("Ações")} ${m.nome}`} className="max-lg:hidden">
                        <DotsThree size={20} weight="bold" aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      {m.origem === "plataforma" ? (
                        <DropdownMenuItem
                          onSelect={() =>
                            void acao(async () => {
                              await apiClient.post("/api/v1/settings/proposal-templates", { acao: "personalizar", base_slug: m.slug });
                              router.push(`/app/settings/tenant/proposals/modelos/${m.slug}`);
                            })
                          }
                        >
                          <PencilSimple size={16} aria-hidden />
                          {t("Personalizar")}
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem asChild>
                          <Link href={`/app/settings/tenant/proposals/modelos/${m.slug}`}>
                            <PencilSimple size={16} aria-hidden />
                            {t("Editar")}
                          </Link>
                        </DropdownMenuItem>
                      )}
                      {(m.origem === "plataforma" || m.origem === "personalizado") && (
                        <DropdownMenuItem
                          onSelect={() =>
                            void acao(() =>
                              apiClient.post("/api/v1/settings/proposal-templates", {
                                acao: m.oculto ? "mostrar" : "ocultar",
                                slug: m.slug,
                              }),
                            )
                          }
                        >
                          <X size={16} aria-hidden />
                          {m.oculto ? t("Usar") : t("Não usar")}
                        </DropdownMenuItem>
                      )}
                      {m.origem !== "plataforma" && (
                        <DropdownMenuItem onSelect={() => confirmarERemover(m)}>
                          {m.origem === "personalizado" ? <ArrowClockwise size={16} aria-hidden /> : <Trash size={16} aria-hidden />}
                          {m.origem === "personalizado" ? t("Voltar ao modelo da plataforma") : t("Remover")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Aviso tipo="info">
        <span className="font-semibold">
          {t("Propostas desligadas? Ligue em")}{" "}
          <Link href="/app/settings/tenant/proposals" className="underline underline-offset-4">
            {t("Configurações › Propostas")}
          </Link>
          . {t("Se a IA estiver indisponível ou a leitura demorar, avisamos aqui.")}
        </span>
      </Aviso>

      <Dialog open={novoAberto} onOpenChange={setNovoAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Novo modelo")}</DialogTitle>
          </DialogHeader>
          <label className="space-y-1.5">
            <span className="text-sm font-medium">{t("Nome")}</span>
            <Input value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} placeholder={t("Ex.: Locação por temporada")} />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovoAberto(false)}>{t("Cancelar")}</Button>
            <Button disabled={ocupado || nomeNovo.trim().length < 2} onClick={() => void criarEmBranco()}>
              {t("Criar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={uploadAberto} onOpenChange={setUploadAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Criar a partir da proposta que a empresa já usa")}</DialogTitle>
            <DialogDescription>
              {t("Envie um PDF, .md ou .txt de até 5 MB. A IA divide em seções, troca por campos o que muda de um cliente e de um projeto para outro, e você revisa antes de salvar.")}
            </DialogDescription>
          </DialogHeader>
          <input
            ref={arquivo}
            type="file"
            accept=".pdf,.md,.txt,application/pdf,text/plain,text/markdown"
            aria-label={t("Arquivo da proposta")}
            disabled={ocupado}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setUploadAberto(false);
                void importar(f);
              }
              e.target.value = "";
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadAberto(false)}>{t("Cancelar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
