"use client";

/**
 * As etiquetas no cabeçalho da ficha (protótipo `#/contatos/c1`, rodada de
 * fidelidade de 22/12/2026): cada chip com o "×" de tirar, e "+ Etiqueta", que
 * abre um modal pequeno com o MESMO campo de etiquetas do "Editar contato"
 * (`EtiquetasDoContato`: vocabulário curado, busca no servidor, cor para quem
 * pode escrever no vocabulário).
 *
 * As duas escritas passam pelo MESMO PATCH do contato, com a MESMA normalização
 * (`normalizarTags`), então o que se grava aqui é o que o filtro `?tag=` casa.
 * Quem não pode editar vê só os chips.
 */
import { useState } from "react";

import { EtiquetasDoContato } from "@/components/contacts/EtiquetasDoContato";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { useDefinirCorDaEtiqueta } from "@/hooks/tags/useDefinirCorDaEtiqueta";
import { roleAtLeast } from "@/lib/auth/types";
import { normalizarTags } from "@/lib/contacts/tag-normalizada";
import { Plus, X } from "@/lib/ui/icons";

interface Props {
  contactId: string;
  tags: string[];
  podeEditar: boolean;
  vocabulario?: readonly string[] | null;
  canonicalTags?: readonly string[] | null;
}

export function EtiquetasDaFicha({ contactId, tags, podeEditar, vocabulario, canonicalTags }: Props) {
  const t = useT();
  const { activeOrg: org } = useAuth();
  const atualizar = useUpdateContact(contactId);
  const { definirCor } = useDefinirCorDaEtiqueta();
  const podeDefinirCor = roleAtLeast(org?.role, "manager");
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<string[]>(tags);
  const [pendente, setPendente] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const encontradas = useContactTagVocabulary(aberto ? (org?.orgId ?? null) : null, busca.trim());

  function abrir() {
    setRascunho(tags);
    setPendente(null);
    setBusca("");
    setAberto(true);
  }

  function tirar(tag: string) {
    atualizar.mutate({ tags: normalizarTags(tags.filter((x) => x !== tag)) });
  }

  async function salvar() {
    try {
      await atualizar.mutateAsync({
        tags: normalizarTags([...rascunho, ...(pendente ? [pendente] : [])]),
      });
      setAberto(false);
    } catch {
      // `useUpdateContact` já mostra o erro da API.
    }
  }

  return (
    <>
      {tags.map((tag) => (
        <ChipDeEtiqueta key={tag} tag={tag}>
          {podeEditar && (
            <button
              type="button"
              className="-mr-1 grid size-4 place-items-center rounded-sm opacity-70 hover:opacity-100 disabled:opacity-40"
              aria-label={`${t("Tirar etiqueta")} ${tag}`}
              disabled={atualizar.isPending}
              onClick={() => tirar(tag)}
            >
              <X size={12} weight="bold" aria-hidden />
            </button>
          )}
        </ChipDeEtiqueta>
      ))}
      {podeEditar && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-xs"
          onClick={abrir}
          data-testid="ficha-adicionar-etiqueta"
        >
          <Plus size={14} weight="bold" aria-hidden />
          {t("Etiqueta")}
        </Button>
      )}
      {podeEditar && (
        <Dialog open={aberto} onOpenChange={setAberto}>
          <DialogContent className="sm:max-w-[520px]">
            <DialogHeader>
              <DialogTitle>{t("Adicionar etiqueta")}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="ficha-etiquetas">{t("Etiqueta")}</Label>
              <EtiquetasDoContato
                inputId="ficha-etiquetas"
                value={rascunho}
                onChange={setRascunho}
                onPendente={setPendente}
                vocabulario={vocabulario}
                canonicalTags={canonicalTags}
                disabled={atualizar.isPending}
                onDefinirCor={podeDefinirCor ? (tag, cor) => void definirCor(tag, cor) : undefined}
                encontradas={encontradas.data}
                onDigitar={setBusca}
                erroNoVocabulario={encontradas.isError}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAberto(false)}
                disabled={atualizar.isPending}
              >
                {t("Cancelar")}
              </Button>
              <Button type="button" onClick={() => void salvar()} disabled={atualizar.isPending}>
                {atualizar.isPending ? t("Salvando…") : t("Adicionar etiqueta")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
