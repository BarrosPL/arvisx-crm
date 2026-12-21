"use client";

/**
 * AS ETIQUETAS AO LADO DO NOME, NO CABEÇALHO DA CONVERSA (decisão de 21/12/2026).
 *
 * O dono aprovou a "Opção 2 · Ao lado do nome" (estilo Kommo), protótipo em
 * `analise-vix/tags-no-chat` (`assets/tags-demo.js`):
 *
 *  - chips logo depois do nome, na MESMA linha; o nome trunca com reticências;
 *  - mostra o que couber (até 3; 1 no celular) e o resto vira "+N", que abre a
 *    lista inteira; sem espaço nenhum, só o contador (o "+" mora dentro dele);
 *  - o "+" abre a busca para pôr ou criar, escolhendo "Contato" (vale em todas
 *    as conversas, `contacts.tags`) ou "Só esta conversa" (`conversations.tags`);
 *  - chip CHEIO = etiqueta do contato; chip com contorno TRACEJADO = só da
 *    conversa.
 *
 * As duas caixas são as MESMAS do painel do contato (topo "Tags do contato" e a
 * seção "Tags da conversa"), gravadas pelas MESMAS mutações
 * (`useUpdateContact`, `useUpdateConversationTags`), que invalidam as leituras
 * de conversa: pôr ou tirar aqui reflete no painel, e vice-versa.
 *
 * A altura do cabeçalho não muda: tudo cabe na linha do nome, e quem cede é o
 * número de chips, nunca o nome (que fica com pelo menos ~130px quando trunca).
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { useT } from "@/hooks/i18n/useT";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useConversationTagVocabulary, useUpdateConversationTags } from "@/hooks/inbox/useConversationTags";
import {
  chaveDeComparacaoDeEtiqueta,
  etiquetaParaGravar,
  opcaoDeCriar,
} from "@/lib/contacts/etiquetas";
import { normalizarTags, TAMANHO_MAXIMO_DA_TAG } from "@/lib/contacts/tag-normalizada";
import { Check, MagnifyingGlass, Plus, Tag, X } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

type Caixa = "contato" | "conversa";

/** O teto das duas rotas (`PATCH` de contato e de conversa): 20 etiquetas. */
const TETO = 20;
/** Quantos chips à vista no máximo: 3 no computador, 1 no celular (protótipo). */
const MAXIMO_LARGO = 3;
const MAXIMO_CELULAR = 1;
/** Abaixo disto o nome truncado já não se lê: os chips cedem antes. */
const NOME_MINIMO_PX = 130;

function ehCelular(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 639px)").matches
    : false;
}

/**
 * Quais chips ficam à vista com `n` vagas: alterna contato e conversa (o
 * contato primeiro), como o protótipo, para que nenhuma das duas caixas suma.
 */
export function chipsVisiveis(contato: string[], conversa: string[], n: number): Array<[string, Caixa]> {
  let kc = 0;
  let kv = 0;
  while (kc + kv < n && (kc < contato.length || kv < conversa.length)) {
    if (kc < contato.length && (kc <= kv || kv >= conversa.length)) kc++;
    else kv++;
  }
  return [
    ...contato.slice(0, kc).map((t) => [t, "contato"] as [string, Caixa]),
    ...conversa.slice(0, kv).map((t) => [t, "conversa"] as [string, Caixa]),
  ];
}

export function EtiquetasNoCabecalho({
  conversationId,
  orgId,
  contactId,
  tagsDoContato,
  tagsDaConversa,
  primeiroNome,
  linhaRef,
  nomeRef,
}: {
  conversationId: string;
  orgId: string;
  /** `null` em grupo ou sem contato: aí só existe a caixa da conversa. */
  contactId: string | null;
  tagsDoContato: string[];
  tagsDaConversa: string[];
  /** Para a dica "Vale em todas as conversas de Fulana". */
  primeiroNome: string;
  /** A linha do nome: é ela que não pode transbordar. */
  linhaRef: RefObject<HTMLElement | null>;
  /** O elemento do nome que trunca. */
  nomeRef: RefObject<HTMLElement | null>;
}) {
  const t = useT();
  const contato = contactId ? tagsDoContato : [];
  const conversa = tagsDaConversa;
  const total = contato.length + conversa.length;

  const [maximo, setMaximo] = useState(MAXIMO_LARGO);
  const [vagas, setVagas] = useState(MAXIMO_LARGO);
  const [soContador, setSoContador] = useState(false);
  // Cada mudança de largura vira uma nova rodada de medida, mesmo quando o
  // número de vagas já era o máximo (aí nenhum outro estado mudaria).
  const [rodada, setRodada] = useState(0);

  // As etiquetas mudaram: recomeça a medida do máximo (ajuste durante o
  // render, sem efeito: https://react.dev/learn/you-might-not-need-an-effect).
  const assinatura = JSON.stringify([contato, conversa]);
  const [assinaturaMedida, setAssinaturaMedida] = useState(assinatura);
  if (assinaturaMedida !== assinatura) {
    setAssinaturaMedida(assinatura);
    setVagas(maximo);
    setSoContador(false);
  }

  // A largura da linha mudou (janela, painel do contato abrindo, divisória
  // arrastada): recomeça do máximo e mede de novo.
  const ultimaLargura = useRef<number | null>(null);
  useEffect(() => {
    const alvo = linhaRef.current?.parentElement;
    if (!alvo || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const largura = alvo.clientWidth;
      if (ultimaLargura.current === largura) return;
      ultimaLargura.current = largura;
      const max = ehCelular() ? MAXIMO_CELULAR : MAXIMO_LARGO;
      setMaximo(max);
      setVagas(max);
      setSoContador(false);
      setRodada((r) => r + 1);
    });
    ro.observe(alvo);
    return () => ro.disconnect();
  }, [linhaRef]);

  // A medida: enquanto a linha transborda (ou o nome ficou ilegível), cede um
  // chip; sem chip nenhum que caiba, fica só o contador. Medir o DOM e ajustar
  // é o caso legítimo de estado dentro de efeito de layout (antes da pintura).
  useLayoutEffect(() => {
    const linha = linhaRef.current;
    const nome = nomeRef.current;
    if (!linha || !nome) return;
    const transborda = linha.scrollWidth > linha.clientWidth + 1;
    const truncado = nome.scrollWidth > nome.clientWidth + 1;
    const nomeIlegivel = truncado && nome.clientWidth < NOME_MINIMO_PX;
    if (!transborda && !nomeIlegivel) return;
    if (vagas > 0) setVagas((v) => Math.max(0, v - 1));
    else if (!soContador) setSoContador(true);
  }, [linhaRef, nomeRef, vagas, soContador, maximo, rodada, assinatura]);

  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<"lista" | "editar">("editar");
  const [alvo, setAlvo] = useState<Caixa>(contactId ? "contato" : "conversa");
  const [busca, setBusca] = useState("");

  const daPessoa = useUpdateContact(contactId ?? "");
  const daConversa = useUpdateConversationTags();
  const pendente = daPessoa.isPending || daConversa.isPending;

  function gravar(caixa: Caixa, proximas: string[]) {
    if (caixa === "contato") {
      if (!contactId) return;
      daPessoa.mutate({ tags: proximas });
    } else {
      daConversa.mutate({ conversation_id: conversationId, tags: proximas });
    }
  }
  function tirar(caixa: Caixa, tag: string) {
    const atuais = caixa === "contato" ? contato : conversa;
    gravar(caixa, atuais.filter((v) => v !== tag));
  }

  const visiveis = soContador ? [] : chipsVisiveis(contato, conversa, Math.min(vagas, maximo));
  const resto = total - visiveis.length;
  const celular = maximo === MAXIMO_CELULAR;

  function abrir(m: "lista" | "editar") {
    if (aberto && modo === m) {
      setAberto(false);
      return;
    }
    setModo(m);
    setBusca("");
    setAberto(true);
  }

  // O "+" fica DENTRO do "+N" quando só cabe o contador, e no celular quando há etiquetas.
  const mostrarMais = !((soContador || celular) && total > 0);

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverAnchor asChild>
        <span
          role="group"
          aria-label={t("Etiquetas")}
          data-testid="etiquetas-no-cabecalho"
          className="inline-flex flex-none items-center gap-1"
        >
          {visiveis.map(([tag, caixa]) => (
            <ChipNoCabecalho
              key={`${caixa}:${tag}`}
              tag={tag}
              caixa={caixa}
              desabilitado={pendente}
              onTirar={() => tirar(caixa, tag)}
            />
          ))}
          {resto > 0 && (
            <button
              type="button"
              data-testid="etiquetas-mais"
              aria-haspopup="dialog"
              aria-expanded={aberto && modo === "lista"}
              aria-label={
                visiveis.length === 0
                  ? `${t("Ver as etiquetas")} (${resto})`
                  : `${t("Ver todas as etiquetas")} (+${resto})`
              }
              title={t("Ver todas as etiquetas")}
              onClick={() => abrir("lista")}
              className={BOTAO_PEQUENO}
            >
              {visiveis.length === 0 ? (
                <>
                  <Tag size={12} aria-hidden />
                  {resto}
                </>
              ) : (
                `+${resto}`
              )}
            </button>
          )}
          {mostrarMais && (
            <button
              type="button"
              data-testid="etiquetas-adicionar"
              aria-haspopup="dialog"
              aria-expanded={aberto && modo === "editar"}
              aria-label={t("Adicionar etiqueta")}
              title={t("Adicionar etiqueta")}
              onClick={() => abrir("editar")}
              className={cn(BOTAO_PEQUENO, "w-[18px] border-dashed px-0")}
            >
              <Plus size={12} aria-hidden />
            </button>
          )}
        </span>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="grid w-[300px] max-w-[calc(100vw-16px)] gap-2 p-2.5"
        aria-label={modo === "lista" ? t("Todas as etiquetas") : t("Adicionar etiqueta")}
        data-testid="etiquetas-popover"
      >
        <div className="flex items-center justify-between text-sm font-[650]">
          <span>{t("Etiquetas")}</span>
          <button
            type="button"
            aria-label={t("Fechar")}
            onClick={() => setAberto(false)}
            className="grid h-7 w-7 place-items-center rounded-sm text-text-muted hover:bg-surface-elevated hover:text-text focus-visible:outline-2 focus-visible:outline-offset-1"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
        {modo === "lista" ? (
          <ListaDeEtiquetas
            contato={contactId ? contato : null}
            conversa={conversa}
            desabilitado={pendente}
            onTirar={tirar}
            onAdicionar={() => {
              setModo("editar");
              setBusca("");
            }}
          />
        ) : (
          <EditorDeEtiquetas
            orgId={orgId}
            podeContato={contactId != null}
            alvo={alvo}
            onAlvo={setAlvo}
            busca={busca}
            onBusca={setBusca}
            primeiroNome={primeiroNome}
            atuais={alvo === "contato" ? contato : conversa}
            desabilitado={pendente}
            onGravar={(proximas) => gravar(alvo, proximas)}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

const BOTAO_PEQUENO =
  "relative inline-flex h-[18px] min-w-[18px] flex-none items-center justify-center gap-[3px] rounded-[5px] border border-border bg-surface px-[5px] text-[11px] leading-none font-semibold whitespace-nowrap text-text-muted hover:bg-surface-elevated hover:text-text focus-visible:outline-2 focus-visible:outline-offset-1 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-[5px] pointer-coarse:after:-inset-y-[11px] pointer-coarse:after:content-['']";

function ChipNoCabecalho({
  tag,
  caixa,
  desabilitado,
  onTirar,
  noPopover = false,
}: {
  tag: string;
  caixa: Caixa;
  desabilitado: boolean;
  onTirar: () => void;
  noPopover?: boolean;
}) {
  const t = useT();
  return (
    <ChipDeEtiqueta
      tag={tag}
      data-caixa={caixa}
      title={caixa === "conversa" ? t("Etiqueta desta conversa") : t("Etiqueta do contato (vale em todas as conversas)")}
      className={cn(
        "flex-none gap-[3px] font-semibold",
        noPopover ? "h-[22px] max-w-full px-1.5 text-xs" : "h-[18px] max-w-[132px] min-h-0 px-[5px] text-[11px] leading-none",
        caixa === "conversa" && "border-dashed border-border-strong",
      )}
    >
      <span className="sr-only">{caixa === "conversa" ? `, ${t("da conversa")}` : `, ${t("do contato")}`}</span>
      <button
        type="button"
        disabled={desabilitado}
        aria-label={`${t("Tirar etiqueta")} ${tag}`}
        onClick={onTirar}
        className={cn(
          "relative shrink-0 rounded-[3px] hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-1",
          // No celular, no cabeçalho, o chip não mostra o "x": tirar fica no "+N" e no painel.
          !noPopover && "max-sm:hidden",
        )}
      >
        <X size={11} weight="bold" aria-hidden />
      </button>
    </ChipDeEtiqueta>
  );
}

function ListaDeEtiquetas({
  contato,
  conversa,
  desabilitado,
  onTirar,
  onAdicionar,
}: {
  contato: string[] | null;
  conversa: string[];
  desabilitado: boolean;
  onTirar: (caixa: Caixa, tag: string) => void;
  onAdicionar: () => void;
}) {
  const t = useT();
  const grupo = (titulo: string, caixa: Caixa, tags: string[]) => (
    <div className="grid gap-1.5">
      <span className="text-xs text-text-muted">{titulo}</span>
      <div className="flex flex-wrap gap-1.5">
        {tags.length > 0 ? (
          tags.map((tag) => (
            <ChipNoCabecalho
              key={tag}
              tag={tag}
              caixa={caixa}
              desabilitado={desabilitado}
              onTirar={() => onTirar(caixa, tag)}
              noPopover
            />
          ))
        ) : (
          <span className="text-xs text-text-muted">{t("Nenhuma")}</span>
        )}
      </div>
    </div>
  );
  return (
    <>
      {contato && grupo(t("Do contato · vale em todas as conversas"), "contato", contato)}
      {grupo(t("Desta conversa"), "conversa", conversa)}
      <div className="border-t border-border pt-2">
        <button
          type="button"
          onClick={onAdicionar}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2 text-sm font-medium hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-1"
        >
          <Plus size={14} aria-hidden />
          {t("Adicionar etiqueta")}
        </button>
      </div>
    </>
  );
}

function EditorDeEtiquetas({
  orgId,
  podeContato,
  alvo,
  onAlvo,
  busca,
  onBusca,
  primeiroNome,
  atuais,
  desabilitado,
  onGravar,
}: {
  orgId: string;
  podeContato: boolean;
  alvo: Caixa;
  onAlvo: (c: Caixa) => void;
  busca: string;
  onBusca: (s: string) => void;
  primeiroNome: string;
  atuais: string[];
  desabilitado: boolean;
  onGravar: (proximas: string[]) => void;
}) {
  const t = useT();
  const termo = busca.trim();
  // O vocabulário de cada caixa: as mais usadas primeiro (a ordem da rota) e,
  // com texto, o que a busca no vocabulário inteiro achou (#2855).
  const vocContato = useContactTagVocabulary(podeContato && alvo === "contato" ? orgId : null);
  const achadasContato = useContactTagVocabulary(podeContato && alvo === "contato" && termo ? orgId : null, termo);
  const vocConversa = useConversationTagVocabulary(alvo === "conversa" ? orgId : null);
  const achadasConversa = useConversationTagVocabulary(alvo === "conversa" && termo ? orgId : null, termo);
  const vocabulario = alvo === "contato" ? vocContato : vocConversa;
  const achadas = alvo === "contato" ? achadasContato : achadasConversa;
  const erro = vocabulario.isError || achadas.isError;

  const conhecidas = normalizarTags([...(vocabulario.data ?? []), ...(termo ? (achadas.data ?? []) : [])]);
  const k = chaveDeComparacaoDeEtiqueta(busca);
  const jaTem = new Set(atuais.map(chaveDeComparacaoDeEtiqueta));
  // As já aplicadas também entram na lista (com o ✓), para tirar por aqui.
  const vistas = new Set<string>();
  const itens = [...atuais, ...conhecidas]
    .filter((tag) => {
      const ck = chaveDeComparacaoDeEtiqueta(tag);
      if (ck === "" || vistas.has(ck)) return false;
      vistas.add(ck);
      return k === "" || ck.includes(k);
    })
    .slice(0, 30);
  const nova = opcaoDeCriar({ conhecidas, selecionadas: atuais, digitado: busca });
  const cheio = atuais.length >= TETO;

  function alternar(tag: string) {
    const ck = chaveDeComparacaoDeEtiqueta(tag);
    if (jaTem.has(ck)) onGravar(atuais.filter((v) => chaveDeComparacaoDeEtiqueta(v) !== ck));
    else if (!cheio) onGravar([...atuais, tag]);
  }
  function criarOuAplicar() {
    const tag = etiquetaParaGravar({ conhecidas, selecionadas: atuais, digitado: busca });
    if (!tag || cheio) return;
    onGravar([...atuais, tag]);
    onBusca("");
  }

  return (
    <>
      {podeContato && (
        <div role="group" aria-label={t("Onde colocar a etiqueta")} className="flex rounded-md border border-border p-0.5">
          {(["contato", "conversa"] as const).map((caixa) => (
            <button
              key={caixa}
              type="button"
              aria-pressed={alvo === caixa}
              onClick={() => onAlvo(caixa)}
              className={cn(
                "min-h-[30px] flex-1 rounded-[5px] text-[13px] font-medium text-text-muted focus-visible:outline-2 focus-visible:outline-offset-1",
                alvo === caixa && "bg-surface-elevated text-text shadow-xs",
              )}
            >
              {caixa === "contato" ? t("Contato") : t("Só esta conversa")}
            </button>
          ))}
        </div>
      )}
      <p className="m-0 text-xs text-text-muted">
        {alvo === "contato"
          ? `${t("Vale em todas as conversas de")} ${primeiroNome}. ${t("Fica com fundo cheio.")}`
          : `${t("Vale só neste atendimento.")}${podeContato ? ` ${t("Fica com contorno tracejado.")}` : ""}`}
      </p>
      <div className="relative">
        <MagnifyingGlass size={14} aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-muted" />
        <Input
          type="search"
          autoFocus
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              criarOuAplicar();
            }
          }}
          maxLength={TAMANHO_MAXIMO_DA_TAG}
          placeholder={t("Buscar ou criar etiqueta")}
          aria-label={t("Buscar ou criar etiqueta")}
          autoComplete="off"
          disabled={desabilitado}
          className="h-9 pl-8"
          data-testid="etiquetas-busca"
        />
      </div>
      {erro && (
        <p role="alert" className="m-0 text-xs text-destructive">
          {t("Não foi possível carregar as tags.")}
        </p>
      )}
      <div role="menu" aria-label={t("Etiquetas disponíveis")} className="grid max-h-60 gap-0.5 overflow-auto">
        {itens.map((tag) => {
          const marcada = jaTem.has(chaveDeComparacaoDeEtiqueta(tag));
          return (
            <button
              key={tag}
              type="button"
              role="menuitemcheckbox"
              aria-checked={marcada}
              disabled={desabilitado || (!marcada && cheio)}
              onClick={() => alternar(tag)}
              className="flex min-h-[34px] items-center justify-between gap-2 rounded-sm px-2 text-sm hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              <ChipDeEtiqueta
                tag={tag}
                className={cn(
                  "pointer-events-none h-[18px] min-h-0 px-[5px] text-[11px] leading-none",
                  alvo === "conversa" && "border-dashed border-border-strong",
                )}
              />
              {marcada && <Check size={16} aria-hidden className="shrink-0 text-ouro-texto" />}
            </button>
          );
        })}
        {nova !== null && (
          <button
            type="button"
            role="menuitem"
            disabled={desabilitado || cheio}
            onClick={criarOuAplicar}
            className="flex min-h-[34px] items-center gap-2 rounded-sm px-2 text-left text-sm hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-1"
          >
            <Plus size={14} aria-hidden />
            <span className="min-w-0 truncate">
              {t("Criar etiqueta")} “{nova}”
            </span>
          </button>
        )}
        {itens.length === 0 && nova === null && (
          <span className="px-2.5 py-1.5 text-xs text-text-muted">{t("Nenhuma etiqueta.")}</span>
        )}
      </div>
    </>
  );
}
