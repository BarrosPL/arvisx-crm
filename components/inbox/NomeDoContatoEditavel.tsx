"use client";

/**
 * O NOME DO CONTATO, EDITÁVEL ALI MESMO NO PAINEL DO INBOX (21/12/2026).
 *
 * Antes, renomear um lead era sair da conversa: Ver contato › Editar › Nome ›
 * Salvar. O dono do produto pediu a edição direto no inbox, como no Kommo, e que
 * o título do negócio no funil acompanhe (`sincronizar_negocios`, ver
 * `lib/contacts/sincronizar-titulo-dos-negocios.ts`). É o único desvio
 * aprovado do protótipo "Órbita" no painel do contato.
 *
 * Regras da edição:
 *  - o campo começa com `contact.name` CRU, nunca com o rótulo de reserva (o
 *    telefone ou o nome da agenda não viram nome cadastrado por um Enter);
 *  - Enter ou o botão de salvar gravam; Esc ou o X cancelam;
 *  - SAIR DO CAMPO (blur) sem ter mudado nada fecha a edição; com mudança, o
 *    campo FICA aberto com o texto digitado. Salvar no blur gravaria um clique
 *    fora sem querer; descartar no blur perderia o que foi digitado. Quem
 *    decide é o Enter ou o Esc;
 *  - vazio ou só espaços não grava (o servidor também recusa, `trim().min(1)`).
 *
 * O elemento do nome é configurável (`elemento`) para o redesign que usa
 * `<h2>`: o nome acessível do título continua sendo o nome da pessoa, porque o
 * botão não tem `aria-label` (o "Editar nome" vai na descrição).
 */
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { Check, CircleNotch, PencilSimple, X } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

const NOME_MAX = 200;

export function NomeDoContatoEditavel({
  contactId,
  nome,
  rotulo,
  podeEditar,
  onSalvo,
  elemento: Elemento = "p",
  className,
}: {
  contactId: string;
  /** `contacts.name` cru: o valor inicial do campo. */
  nome: string | null | undefined;
  /** O que a equipe vê (`rotuloParaAEquipe`): texto exibido e placeholder. */
  rotulo: string;
  /** `agent`+, fora do suporte somente leitura e contato não anonimizado. */
  podeEditar: boolean;
  /** Depois de gravar: o painel relê o negócio (o título pode ter mudado). */
  onSalvo?: () => void;
  elemento?: "p" | "h2" | "h3";
  className?: string;
}) {
  const t = useT();
  const atualizar = useUpdateContact(contactId);
  const descricaoId = useId();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const inicial = useRef("");

  const classeDoNome = cn("truncate text-sm font-semibold", className);

  if (!podeEditar) {
    return (
      <Elemento className={classeDoNome} title={rotulo}>
        {rotulo}
      </Elemento>
    );
  }

  function abrir() {
    inicial.current = nome ?? "";
    setTexto(nome ?? "");
    setErro(null);
    setEditando(true);
  }

  function cancelar() {
    setEditando(false);
    setErro(null);
  }

  async function salvar() {
    const limpo = texto.trim();
    if (limpo === "") {
      setErro(t("Informe o nome."));
      return;
    }
    if (limpo === (nome ?? "").trim()) {
      cancelar();
      return;
    }
    setErro(null);
    try {
      await atualizar.mutateAsync({ name: limpo, sincronizar_negocios: true });
      toast.success(t("Nome atualizado."));
      setEditando(false);
      onSalvo?.();
    } catch {
      // o hook já mostrou o erro; o campo fica aberto com o texto digitado
    }
  }

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void salvar();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancelar();
    }
  }

  if (editando) {
    const salvando = atualizar.isPending;
    return (
      <div className="space-y-1" data-testid="inbox-nome-editando">
        <div className="flex items-center gap-1">
          <Input
            autoFocus
            data-testid="inbox-nome-input"
            aria-label={t("Nome do contato")}
            aria-describedby={descricaoId}
            aria-invalid={erro ? true : undefined}
            className="h-7 text-sm font-semibold"
            maxLength={NOME_MAX}
            placeholder={rotulo}
            value={texto}
            disabled={salvando}
            onChange={(e) => {
              setTexto(e.target.value);
              setErro(null);
            }}
            onKeyDown={aoTeclar}
            onBlur={() => {
              if (!salvando && texto === inicial.current) cancelar();
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0"
            data-testid="inbox-nome-salvar"
            aria-label={t("Salvar nome")}
            title={t("Salvar nome")}
            disabled={salvando}
            // `mousedown` não tira o foco do campo: o blur não fecha a edição
            // antes de o clique chegar.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void salvar()}
          >
            {salvando ? (
              <CircleNotch
                size={14}
                weight="bold"
                className="motion-safe:animate-spin"
                aria-hidden
              />
            ) : (
              <Check size={14} aria-hidden />
            )}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0"
            data-testid="inbox-nome-cancelar"
            aria-label={t("Cancelar")}
            title={t("Cancelar")}
            disabled={salvando}
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancelar}
          >
            <X size={14} aria-hidden />
          </Button>
        </div>
        {erro ? (
          <p id={descricaoId} className="text-[10px] text-error-fg" role="alert">
            {erro}
          </p>
        ) : (
          <p id={descricaoId} className="text-[10px] text-muted-foreground">
            {t("Enter salva, Esc cancela.")}
          </p>
        )}
      </div>
    );
  }

  // A descrição fica FORA do título: dentro dele, "Editar nome" entraria no
  // nome acessível do heading.
  return (
    <>
      <Elemento className={classeDoNome}>
        <button
          type="button"
          data-testid="inbox-nome-editar"
          className="group inline-flex max-w-full items-center gap-1 rounded-sm text-left hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
          title={t("Editar nome")}
          aria-describedby={descricaoId}
          onClick={abrir}
        >
          <span className="truncate">{rotulo}</span>
          <PencilSimple
            size={12}
            data-testid="inbox-nome-lapis"
            className="shrink-0 text-muted-foreground group-hover:text-primary"
            aria-hidden
          />
        </button>
      </Elemento>
      <span id={descricaoId} className="sr-only">
        {t("Editar nome")}
      </span>
    </>
  );
}
