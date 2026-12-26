"use client";

import { BuscaDoKit, CabecalhoDaTela } from "@/components/operacao/kit";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CaretLeft,
  DotsThree,
  DownloadSimple,
  Eye,
  EyeSlash,
  ImageSquare,
  PencilSimple,
  Plus,
  UploadSimple,
} from "@/lib/ui/icons";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { queryDaTela } from "@/lib/catalogo/busca-da-tela";
import { quantidadeDoFormulario } from "@/lib/catalogo/edicao-do-produto";
import { MAXIMO_DE_FOTOS } from "@/lib/catalogo/fotos";
import { formatCents } from "@/lib/money";
import { precoParaCentavos, type Produto } from "@/lib/schemas/produtos";

import { EdicaoDoProduto } from "./_edicao";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";

interface Textos {
  titulo: string;
  subtitulo: string;
  vazio: string;
  vazioDica: string;
}

interface ResumoDaImportacao {
  total_linhas: number;
  criados: number;
  atualizados: number;
  /** Quantos produtos tiveram a descrição escrita pela planilha. */
  descricoes?: number;
  erros: Array<{ linha: number; motivo: string }>;
  colunas_ignoradas: string[];
}

interface Rascunho {
  codigo: string;
  nome: string;
  marca: string;
  categoria: string;
  capacidade: string;
  preco: string;
  custo: string;
  quantidade: string;
  controla_estoque: boolean;
  descricao: string;
}

const VAZIO: Rascunho = {
  codigo: "",
  nome: "",
  marca: "",
  categoria: "",
  capacidade: "",
  preco: "",
  custo: "",
  quantidade: "0",
  controla_estoque: true,
  descricao: "",
};

function doRascunho(
  r: Rascunho,
  t: (s: string) => string,
): Record<string, unknown> | { erro: string } {
  const preco_cents = precoParaCentavos(r.preco);
  if (preco_cents === null) return { erro: t("Preço inválido. Escreva assim: 5.499,00") };
  const custo_cents = r.custo.trim() === "" ? null : precoParaCentavos(r.custo);
  if (r.custo.trim() !== "" && custo_cents === null) return { erro: t("Custo inválido.") };

  const quantidade = r.controla_estoque ? quantidadeDoFormulario(r.quantidade, t) : 0;
  if (typeof quantidade !== "number") return quantidade;

  return {
    codigo: r.codigo.trim(),
    nome: r.nome.trim(),
    ...(r.marca.trim() ? { marca: r.marca.trim() } : {}),
    ...(r.categoria.trim() ? { categoria: r.categoria.trim() } : {}),
    ...(r.capacidade.trim() ? { capacidade: r.capacidade.trim() } : {}),
    preco_cents,
    custo_cents,
    controla_estoque: r.controla_estoque,
    quantidade,
    ...(r.descricao.trim() ? { descricao: r.descricao.trim() } : {}),
  };
}

/**
 * As fotos de UM produto: pôr, tirar e trocar a ordem. A primeira é a capa, e é
 * na ordem daqui que o atendente de IA as manda ao cliente.
 *
 * Toda mudança vai ao servidor e volta pelo `router.refresh()`: as URLs são
 * assinadas pela página, e a lista que vale é a do banco.
 */
function FotosDoProduto({ produto, urls }: { produto: Produto; urls: Record<string, string> }) {
  const t = useT();
  const router = useRouter();
  const [ocupado, setOcupado] = React.useState(false);
  const entradaRef = React.useRef<HTMLInputElement>(null);
  const fotos = produto.fotos ?? [];

  async function subir(arquivo: File) {
    setOcupado(true);
    try {
      const form = new FormData();
      form.append("file", arquivo);
      const res = await fetch(`/api/v1/products/${produto.id}/fotos`, { method: "POST", body: form });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        toast.error(json?.error?.message ?? t("Não consegui enviar a foto."));
        return;
      }
      toast.success(t("Foto adicionada"));
      router.refresh();
    } catch {
      toast.error(t("Não consegui enviar a foto."));
    } finally {
      setOcupado(false);
      if (entradaRef.current) entradaRef.current.value = "";
    }
  }

  async function gravarOrdem(nova: string[], aviso: string) {
    setOcupado(true);
    try {
      await apiClient.put(`/api/v1/products/${produto.id}/fotos`, { fotos: nova });
      toast.success(aviso);
      router.refresh();
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  function mover(i: number, delta: -1 | 1) {
    const nova = [...fotos];
    [nova[i], nova[i + delta]] = [nova[i + delta]!, nova[i]!];
    void gravarOrdem(nova, t("Ordem das fotos salva"));
  }

  return (
    <div className="border-t bg-muted/30 p-3" data-testid={`fotos-${produto.codigo}`}>
      <p className="mb-2 text-xs text-muted-foreground">
        {t("A primeira foto é a capa. O atendente de IA manda as fotos nesta ordem quando apresenta o produto.")}
      </p>
      <ul className="flex flex-wrap gap-3">
        {fotos.map((caminho, i) => (
          <li key={caminho} className="w-28" data-testid="foto-do-produto">
            {urls[caminho] ? (
              // URL assinada e curta, de outro host: `next/image` exigiria allowlist no build.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={urls[caminho]}
                alt={`${produto.nome} — ${t("foto")} ${i + 1}`}
                className="h-28 w-28 rounded-md border object-cover"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-md border text-xs text-muted-foreground">
                {t("Sem prévia")}
              </div>
            )}
            <div className="mt-1 flex justify-between">
              <Button
                variant="ghost"
                size="sm"
                disabled={ocupado || i === 0}
                onClick={() => mover(i, -1)}
                aria-label={t("Mover a foto para a esquerda")}
              >
                ←
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={ocupado}
                onClick={() => void gravarOrdem(fotos.filter((c) => c !== caminho), t("Foto removida"))}
                aria-label={t("Remover a foto")}
                data-testid="remover-foto"
              >
                ✕
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={ocupado || i === fotos.length - 1}
                onClick={() => mover(i, 1)}
                aria-label={t("Mover a foto para a direita")}
              >
                →
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <input
        ref={entradaRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        data-testid="arquivo-foto"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void subir(f);
        }}
      />
      <div className="mt-3 flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={ocupado || fotos.length >= MAXIMO_DE_FOTOS}
          onClick={() => entradaRef.current?.click()}
          data-testid="adicionar-foto"
        >
          {t(ocupado ? "Salvando…" : "Adicionar foto")}
        </Button>
        <span className="text-xs text-muted-foreground">
          {t("JPG ou PNG, até 5 MB. No máximo 5 fotos.")}
        </span>
      </div>
    </div>
  );
}

export function ProdutosClient({
  inicial,
  total,
  pagina,
  porPagina,
  buscaInicial,
  urlsDasFotos,
  podeEditar,
  capacidadeLigada = false,
  apresentacaoLigada = false,
  fonteDoFeed = null,
  textos,
}: {
  /** A página atual, já filtrada no servidor (ver `lib/catalogo/busca-da-tela.ts`). */
  inicial: Produto[];
  /** Quantos produtos casam com a busca no catálogo INTEIRO, não só nesta página. */
  total: number;
  pagina: number;
  porPagina: number;
  buscaInicial: string;
  urlsDasFotos: Record<string, string>;
  podeEditar: boolean;
  /** A chave da empresa (`capacidade_do_produto`). Desligada, o campo não aparece. */
  capacidadeLigada?: boolean;
  apresentacaoLigada?: boolean;
  /** A seção do módulo `catalogo_por_feed`; `null` com o módulo desligado. */
  fonteDoFeed?: React.ReactNode;
  textos: Textos;
}) {
  const t = useT();
  const router = useRouter();
  const [busca, setBusca] = React.useState(buscaInicial);
  const [carregando, iniciarNavegacao] = React.useTransition();

  // A URL pode mudar sem passar pela caixa: Voltar/Avançar do navegador, ou um
  // link. A página não remonta quando só as searchParams mudam, então a caixa
  // precisa acompanhar — senão o debounce abaixo via a caixa diferente da URL e
  // mandava de volta para a busca antiga. Quando a URL muda POR CAUSA da caixa
  // (o termo já é o mesmo, sem os espaços das pontas), nada a fazer: reescrever
  // a caixa tiraria o espaço que a pessoa acabou de digitar.
  const [buscaDaUrl, setBuscaDaUrl] = React.useState(buscaInicial);
  if (buscaInicial !== buscaDaUrl) {
    setBuscaDaUrl(buscaInicial);
    if (busca.trim() !== buscaInicial) setBusca(buscaInicial);
  }
  const [criando, setCriando] = React.useState(false);
  const [rascunho, setRascunho] = React.useState<Rascunho>(VAZIO);
  const [salvando, setSalvando] = React.useState(false);
  const [importando, setImportando] = React.useState(false);
  const [resumo, setResumo] = React.useState<ResumoDaImportacao | null>(null);
  const arquivoRef = React.useRef<HTMLInputElement>(null);
  const [fotosAbertas, setFotosAbertas] = React.useState<string | null>(null);
  const [editando, setEditando] = React.useState<string | null>(null);
  const [importarAberto, setImportarAberto] = React.useState(false);

  // A busca vai à URL — e a URL, ao servidor, que procura no catálogo INTEIRO.
  // Antes ela filtrava no navegador só os 500 que a página tinha trazido.
  const irPara = React.useCallback(
    (termo: string, novaPagina: number) => {
      const destino = queryDaTela(termo, novaPagina) || "?";
      iniciarNavegacao(() => router.replace(destino, { scroll: false }));
    },
    [router],
  );

  React.useEffect(() => {
    if (busca.trim() === buscaInicial) return;
    // Espera a pessoa parar de digitar: cada consulta conta o catálogo inteiro.
    const timer = window.setTimeout(() => irPara(busca, 1), 350);
    return () => window.clearTimeout(timer);
  }, [busca, buscaInicial, irPara]);

  const primeiro = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ultimo = Math.min(pagina * porPagina, total);

  async function salvar() {
    const corpo = doRascunho(rascunho, t);
    if ("erro" in corpo) {
      toast.error(corpo.erro as string);
      return;
    }
    setSalvando(true);
    try {
      await apiClient.post("/api/v1/products", corpo);
      toast.success(t("Produto cadastrado"));
      setRascunho(VAZIO);
      setCriando(false);
      router.refresh();
    } catch (e) {
      showApiError(e);
    } finally {
      setSalvando(false);
    }
  }

  async function importar(arquivo: File) {
    setImportando(true);
    setResumo(null);
    try {
      const form = new FormData();
      form.append("file", arquivo);
      const res = await fetch("/api/v1/products/import", { method: "POST", body: form });
      const json = (await res.json()) as
        | { data: ResumoDaImportacao }
        | { error?: { message?: string } };
      if (!res.ok || !("data" in json)) {
        const msg = "error" in json ? json.error?.message : undefined;
        toast.error(msg ?? t("Não consegui ler essa planilha."));
        return;
      }
      // O resumo fica NA TELA, não num toast que some em 4 segundos: quem
      // importou 300 produtos precisa ler quais linhas foram recusadas e por quê.
      setResumo(json.data);
      router.refresh();
    } catch {
      toast.error(t("Não consegui enviar o arquivo."));
    } finally {
      setImportando(false);
      if (arquivoRef.current) arquivoRef.current.value = "";
    }
  }

  async function alternarAtivo(p: Produto) {
    try {
      await apiClient.patch(`/api/v1/products/${p.id}`, { ativo: !p.ativo });
      toast.success(t(p.ativo ? "Produto desativado" : "Produto reativado"));
      router.refresh();
    } catch (e) {
      showApiError(e);
    }
  }

  return (
    // Protótipo `#/produtos`: cabeçalho com Importar planilha e Novo produto,
    // a busca do kit, a tabela (Produto · Código · Marca · Preço · Estoque · ⋯),
    // a paginação e, por último, o cartão "Catálogo por feed".
    <div className="w-full space-y-6" data-testid="tela-produtos">
      <CabecalhoDaTela
        titulo={textos.titulo}
        subtitulo={textos.subtitulo}
        acoes={
          podeEditar ? (
            <>
              <input
                ref={arquivoRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                data-testid="arquivo-planilha"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setImportarAberto(false);
                    void importar(f);
                  }
                }}
              />
              <AcaoPrincipalNoCelular testId="rodape-dos-produtos" par>
                <Button
                  variant="outline"
                  disabled={importando}
                  onClick={() => setImportarAberto(true)}
                  data-testid="importar-planilha"
                >
                  <UploadSimple aria-hidden />
                  {t(importando ? "Importando…" : "Importar planilha")}
                </Button>
                <Button onClick={() => setCriando((v) => !v)} data-testid="novo-produto">
                  {criando ? null : <Plus aria-hidden />}
                  {t(criando ? "Cancelar" : "Novo produto")}
                </Button>
              </AcaoPrincipalNoCelular>
            </>
          ) : null
        }
      />

      {/* `produtos-importar` do protótipo: o modelo e a regra da coluna foto
          moram na janela de importar, não soltos na tela. */}
      <Dialog open={importarAberto} onOpenChange={setImportarAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("Importar planilha de produtos")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            {/* Rota de API que devolve o arquivo com `content-disposition:
                attachment` — é download, não navegação de página. */}
            <a
              href="/api/v1/products/import"
              download="modelo-catalogo.csv"
              className="inline-flex items-center gap-2 justify-self-start rounded-sm px-2 py-1 text-[13px] font-semibold text-text hover:bg-surface-elevated"
              data-testid="modelo-planilha"
            >
              <DownloadSimple size={16} aria-hidden />
              {t("Baixar planilha modelo")}
            </a>
            <p className="text-[13px] font-semibold">{t("Planilha (CSV)")}</p>
            <p className="break-words text-[13px] text-text-subtle" data-testid="formato-da-foto">
              {t(
                "Na coluna foto, cole o link da imagem (JPG ou PNG, até 5 MB). Para até 5 fotos, separe os links com | — a primeira é a capa.",
              )}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportarAberto(false)}>
              {t("Cancelar")}
            </Button>
            <Button disabled={importando} onClick={() => arquivoRef.current?.click()}>
              {t("Importar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BuscaDoKit
        rotulo={t("Buscar por nome, código ou marca")}
        valor={busca}
        aoMudar={setBusca}
        testId="busca-produto"
      />

      {resumo ? (
        <div className="mb-6 rounded-lg border p-4 text-sm" data-testid="resumo-importacao">
          <p className="font-medium">
            {resumo.criados} {t("novos")} · {resumo.atualizados} {t("atualizados")} ·{" "}
            {resumo.total_linhas} {t("linhas na planilha")}
          </p>
          {resumo.descricoes ? (
            <p className="mt-1 text-muted-foreground" data-testid="resumo-descricoes">
              {t("Descrição escrita pela planilha em {quantidade} produto(s).").replace(
                "{quantidade}",
                String(resumo.descricoes),
              )}
            </p>
          ) : null}
          {resumo.colunas_ignoradas.length > 0 ? (
            <p className="mt-2 text-muted-foreground">
              {t("Não usei estas colunas:")} {resumo.colunas_ignoradas.join(", ")}.
            </p>
          ) : null}
          {resumo.erros.length > 0 ? (
            <div className="mt-3">
              <p className="font-medium">{t("Linhas que não entraram:")}</p>
              <ul className="mt-1 space-y-0.5 wrap-anywhere text-muted-foreground">
                {resumo.erros.slice(0, 20).map((e) => (
                  <li key={`${e.linha}-${e.motivo}`}>
                    {t("Linha")} {e.linha}: {e.motivo}
                  </li>
                ))}
              </ul>
              {resumo.erros.length > 20 ? (
                <p className="mt-1 text-muted-foreground">
                  {t("…e mais")} {resumo.erros.length - 20}.
                </p>
              ) : null}
            </div>
          ) : null}
          <button className="mt-3 text-xs underline" onClick={() => setResumo(null)}>
            {t("Fechar")}
          </button>
        </div>
      ) : null}

      {criando && podeEditar ? (
        <div className="mb-6 rounded-lg border p-4" data-testid="form-produto">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              {t("Código")}
              <input
                value={rascunho.codigo}
                onChange={(e) => setRascunho({ ...rascunho, codigo: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border px-3"
                data-testid="produto-codigo"
              />
            </label>
            <label className="text-sm">
              {t("Nome")}
              <input
                value={rascunho.nome}
                onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border px-3"
                data-testid="produto-nome"
              />
            </label>
            <label className="text-sm">
              {t("Marca")}
              <input
                value={rascunho.marca}
                onChange={(e) => setRascunho({ ...rascunho, marca: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border px-3"
              />
            </label>
            <label className="text-sm">
              {t("Categoria")}
              <input
                value={rascunho.categoria}
                onChange={(e) => setRascunho({ ...rascunho, categoria: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border px-3"
              />
            </label>
            {capacidadeLigada ? (
              <label className="text-sm">
                {t("Capacidade")} <span className="text-muted-foreground">{t("(opcional)")}</span>
                <input
                  value={rascunho.capacidade}
                  onChange={(e) => setRascunho({ ...rascunho, capacidade: e.target.value })}
                  placeholder={t("Ex.: 128GB")}
                  maxLength={60}
                  className="mt-1 h-9 w-full rounded-md border px-3"
                  data-testid="produto-capacidade"
                />
              </label>
            ) : null}
            <label className="text-sm">
              {t("Preço de venda")}
              <input
                value={rascunho.preco}
                onChange={(e) => setRascunho({ ...rascunho, preco: e.target.value })}
                placeholder="5.499,00"
                className="mt-1 h-9 w-full rounded-md border px-3"
                data-testid="produto-preco"
              />
            </label>
            <label className="text-sm">
              {t("Custo")} <span className="text-muted-foreground">{t("(opcional)")}</span>
              <input
                value={rascunho.custo}
                onChange={(e) => setRascunho({ ...rascunho, custo: e.target.value })}
                placeholder="4.100,00"
                className="mt-1 h-9 w-full rounded-md border px-3"
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                {t("Serve para o atendente saber até onde pode negociar. Não aparece para o cliente.")}
              </span>
            </label>
          </div>

          <label className="mt-3 block text-sm">
            {t("Descrição")} <span className="text-muted-foreground">{t("(opcional)")}</span>
            <textarea
              value={rascunho.descricao}
              onChange={(e) => setRascunho({ ...rascunho, descricao: e.target.value })}
              maxLength={2000}
              rows={3}
              className="mt-1 w-full rounded-md border px-3 py-2"
              data-testid="produto-descricao"
            />
            <span className="mt-1 block text-xs text-muted-foreground">
              {t("É o que o atendente de IA conta ao cliente: para que serve, medidas, materiais, diferenciais. Ele repete o que estiver aqui — e não inventa o que faltar.")}
            </span>
          </label>

          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rascunho.controla_estoque}
              onChange={(e) => setRascunho({ ...rascunho, controla_estoque: e.target.checked })}
              data-testid="produto-controla-estoque"
            />
            {t("Controlar estoque deste produto")}
          </label>
          {rascunho.controla_estoque ? (
            <label className="mt-2 block text-sm">
              {t("Quantidade")}
              <input
                value={rascunho.quantidade}
                onChange={(e) => setRascunho({ ...rascunho, quantidade: e.target.value })}
                className="mt-1 h-9 w-32 rounded-md border px-3"
              />
            </label>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              {t(
                "Sem controle de estoque, este produto sempre aparece como disponível para o atendente — é o certo para item sob encomenda ou fracionado.",
              )}
            </p>
          )}

          <div className="mt-4">
            <Button onClick={salvar} disabled={salvando} data-testid="salvar-produto">
              {t(salvando ? "Salvando…" : "Salvar produto")}
            </Button>
          </div>
        </div>
      ) : null}

      {inicial.length === 0 && buscaInicial !== "" ? (
        <div className="rounded-lg border border-dashed p-8 text-center" data-testid="produtos-busca-vazia">
          <p className="font-medium">{t("Nenhum produto encontrado para essa busca")}</p>
        </div>
      ) : inicial.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center" data-testid="produtos-vazio">
          <p className="font-medium">{textos.vazio}</p>
          <p className="mt-1 text-sm text-muted-foreground">{textos.vazioDica}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-border bg-surface">
          {/* `K.table` do protótipo: cabeçalho 12px/600 e linhas de 13–14px. */}
          <div
            aria-hidden
            className={`hidden items-center gap-4 border-b border-border px-4 py-3 text-xs font-semibold text-text-subtle lg:grid ${GRADE_DA_TABELA}`}
          >
            <span>{t("Produto")}</span>
            <span>{t("Código")}</span>
            <span>{t("Marca")}</span>
            <span className="text-right">{t("Preço")}</span>
            <span>{t("Estoque")}</span>
            <span className="w-8" />
          </div>
        <ul
          className={`divide-y divide-border ${carregando ? "opacity-60" : ""}`}
          aria-busy={carregando}
          data-testid="lista-produtos"
        >
          {inicial.map((p) => {
            const capa = p.fotos?.[0] ? urlsDasFotos[p.fotos[0]] : undefined;
            const nFotos = p.fotos?.length ?? 0;
            return (
            <li key={p.id} data-testid={`produto-${p.codigo}`}>
            {/* No celular (abaixo de `lg`) a linha empilha: produto e ações em
                cima, código, marca, preço e estoque embaixo. */}
            <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-sm ${GRADE_DA_LINHA_LG}`}>
              <div className="flex min-w-0 items-center gap-3">
                {capa ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={capa} alt="" className="size-9 shrink-0 rounded-md object-cover" />
                ) : (
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted">
                    <ImageSquare size={16} />
                  </span>
                )}
                <div className="min-w-0">
                  <p className={`truncate font-semibold ${p.ativo ? "" : "text-text-subtle line-through"}`}>
                    {p.nome}
                  </p>
                  {/* Sem descrição, o atendente de IA só sabe nome e preço: a lista diz onde falta. */}
                  {p.descricao?.trim() ? null : (
                    <p className="text-[13px] text-text-subtle">{t("sem descrição")}</p>
                  )}
                  {capacidadeLigada && p.capacidade ? (
                    <p className="text-[13px] text-text-subtle">{p.capacidade}</p>
                  ) : null}
                  <p className="text-[13px] text-text-subtle">
                    {nFotos > 0 ? `${nFotos} ${t("foto")}` : t("Sem prévia")}
                  </p>
                </div>
              </div>
              <span className="col-start-1 font-mono text-[13px] max-lg:row-start-2 lg:col-start-auto">{p.codigo}</span>
              <span className="truncate max-lg:hidden">{p.marca ?? "—"}</span>
              <span className="tabular-nums max-lg:col-start-1 max-lg:row-start-3 lg:text-right">
                {formatCents(p.preco_cents, p.moeda)}
              </span>
              <span className="text-[13px] max-lg:col-start-1 max-lg:row-start-4">
                {p.controla_estoque ? `${p.quantidade} ${t("em estoque")}` : t("sem controle de estoque")}
              </span>
              {podeEditar ? (
                // O "⋯" do protótipo (`K.more`): Editar, Fotos e Desativar — as
                // ações que antes ficavam soltas na linha.
                <div className="max-lg:col-start-2 max-lg:row-start-1">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("Ações")}
                        data-testid={`acoes-${p.codigo}`}
                      >
                        <DotsThree weight="bold" aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => setEditando((v) => (v === p.id ? null : p.id))}
                        aria-expanded={editando === p.id}
                        data-testid={`editar-${p.codigo}`}
                      >
                        <PencilSimple size={16} aria-hidden />
                        {t("Editar")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setFotosAbertas((v) => (v === p.id ? null : p.id))}
                        aria-expanded={fotosAbertas === p.id}
                        data-testid={`abrir-fotos-${p.codigo}`}
                      >
                        <ImageSquare size={16} aria-hidden />
                        {t("Fotos")} ({nFotos})
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => void alternarAtivo(p)}
                        data-testid={`alternar-${p.codigo}`}
                      >
                        {p.ativo ? <EyeSlash size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                        {t(p.ativo ? "Desativar" : "Reativar")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <span className="max-lg:hidden" />
              )}
            </div>
            {podeEditar && fotosAbertas === p.id ? (
              <FotosDoProduto produto={p} urls={urlsDasFotos} />
            ) : null}
            {podeEditar && editando === p.id ? (
              // `key` porque o painel fica na MESMA posição do DOM ao trocar de
              // produto: sem ela o React reaproveita o estado e o formulário
              // abriria preenchido com o produto anterior.
              <EdicaoDoProduto
                key={p.id}
                produto={p}
                capacidadeLigada={capacidadeLigada}
                urlsDasFotos={urlsDasFotos}
                apresentacaoLigada={apresentacaoLigada}
                aoFechar={() => setEditando(null)}
              />
            ) : null}
            </li>
            );
          })}
        </ul>
        </div>
      )}

      {total > 0 ? (
        // `.pager` do protótipo: a contagem à esquerda, os botões à direita.
        <nav aria-label={t("Páginas")} className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-text-subtle" data-testid="paginacao-produtos">
          <span className="tabular-nums" data-testid="contagem-produtos">
            {primeiro}–{ultimo} {t("de")} {total}
          </span>
          {total > porPagina ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagina <= 1 || carregando}
                onClick={() => irPara(busca, pagina - 1)}
                data-testid="pagina-anterior"
              >
                <CaretLeft aria-hidden />
                {t("Página anterior")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={ultimo >= total || carregando}
                onClick={() => irPara(busca, pagina + 1)}
                data-testid="proxima-pagina"
              >
                {t("Próxima página")}
              </Button>
            </div>
          ) : null}
        </nav>
      ) : null}

      {fonteDoFeed}
      {podeEditar ? null : <p className="text-[13px] text-text-subtle">{t("Só gerentes editam.")}</p>}
    </div>
  );
}

/** As colunas da tabela do protótipo: Produto · Código · Marca · Preço · Estoque · ⋯ */
const GRADE_DA_TABELA =
  "grid-cols-[minmax(0,371fr)_minmax(0,98fr)_minmax(0,140fr)_minmax(0,92fr)_minmax(0,248fr)_3.25rem]";
/** A mesma grade, só de `lg` para cima (escrita por extenso para o Tailwind achar a classe). */
const GRADE_DA_LINHA_LG =
  "lg:grid-cols-[minmax(0,371fr)_minmax(0,98fr)_minmax(0,140fr)_minmax(0,92fr)_minmax(0,248fr)_3.25rem]";
