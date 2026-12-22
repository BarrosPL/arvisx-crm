"use client";

/**
 * O cartão "Links" da ficha do contato (protótipo `#/contatos/c1`, rodada de
 * fidelidade de 22/12/2026): um campo por tipo de link, "Abrir" e "Salvar links".
 *
 * Os links moram em `contacts.custom_fields` (`link_<tipo>`), e o PATCH troca o
 * objeto inteiro: salvar RELÊ a ficha e toca só o link cujo texto mudou
 * (`aplicarLinksAlterados`) — a mesma régua do formulário do Diagnóstico. O que
 * outro caminho gravou enquanto a pessoa digitava, e os campos da organização,
 * voltam como estão no servidor.
 *
 * Quais campos aparecem (decisão do dono, 22/12/2026): só os tipos que já têm
 * valor, como no protótipo. A linha "Adicionar link" abre um modal pequeno com
 * os 9 tipos — nada some, e a gravação é a mesma.
 */
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { Label } from "@/components/ui/label";
import { ListaDeLinks } from "@/components/contacts/ListaDeLinks";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  aplicarLinksAlterados,
  EXEMPLO_DE_LINK,
  lerLinks,
  linksParaExibir,
  TAMANHO_MAXIMO_DO_LINK,
  TIPOS_DE_LINK,
  tiposInvalidos,
  type LinksDoContato,
  type TipoDeLink,
} from "@/lib/leads/links-de-contato";
import { LinkIcon, Plus } from "@/lib/ui/icons";
import type { Contact } from "@/lib/types/contacts";

interface Props {
  contato: Contact;
  /** A mesma régua do Diagnóstico (`podeEditarDiagnostico`). */
  podeEditar: boolean;
}

export function LinksDaFicha({ contato, podeEditar }: Props) {
  const t = useT();
  const atualizar = useUpdateContact(contato.id);
  const [iniciais] = useState<LinksDoContato>(() => lerLinks(contato.custom_fields));
  const [links, setLinks] = useState<LinksDoContato>(iniciais);
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [relendo, setRelendo] = useState(false);
  const ocupado = relendo || atualizar.isPending;
  const invalidos = new Set<TipoDeLink>(tiposInvalidos(links));
  const gravados = linksParaExibir(contato.custom_fields);

  const tipos = TIPOS_DE_LINK.filter(({ id }) => Boolean(iniciais[id]));
  const [novoAberto, setNovoAberto] = useState(false);
  const [novoTipo, setNovoTipo] = useState<TipoDeLink>(
    () => (TIPOS_DE_LINK.find(({ id }) => !iniciais[id]) ?? TIPOS_DE_LINK[0]!).id,
  );
  const [novoValor, setNovoValor] = useState("");
  const [novoErro, setNovoErro] = useState<string | null>(null);

  if (!podeEditar) {
    return (
      <CartaoDoKit titulo={t("Links")} data-testid="links-da-ficha">
        {gravados.length === 0 ? (
          <p className="text-sm text-text-subtle">—</p>
        ) : (
          <ListaDeLinks links={gravados} />
        )}
      </CartaoDoKit>
    );
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setTentouSalvar(true);
    if (invalidos.size > 0) {
      toast.error(t("Confira os links marcados: só endereços http(s) valem."));
      return;
    }
    await gravar(links);
  }

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const proximos: LinksDoContato = { ...iniciais, [novoTipo]: novoValor };
    if (!novoValor.trim() || tiposInvalidos({ [novoTipo]: novoValor } as LinksDoContato).length > 0) {
      setNovoErro(t("Endereço inválido."));
      return;
    }
    setNovoErro(null);
    if (await gravar(proximos)) setNovoAberto(false);
  }

  /** Relê a ficha e grava só os links cujo texto mudou. `true` quando gravou. */
  async function gravar(alvo: LinksDoContato): Promise<boolean> {
    setRelendo(true);
    try {
      let relido: Contact;
      try {
        relido = (await apiClient.get<{ data: Contact }>(`/api/v1/contacts/${contato.id}`)).data;
      } catch (err) {
        showApiError(err);
        return false;
      }
      await atualizar.mutateAsync({
        custom_fields: aplicarLinksAlterados(relido.custom_fields, iniciais, alvo),
      });
      toast.success(t("Links salvos."));
      return true;
    } catch {
      // `useUpdateContact` já mostra o erro da API.
      return false;
    } finally {
      setRelendo(false);
    }
  }

  return (
    <CartaoDoKit titulo={t("Links")} data-testid="links-da-ficha">
      <form onSubmit={salvar} className="grid gap-4">
        {tipos.map((tipo) => {
          const erro = tentouSalvar && invalidos.has(tipo.id);
          return (
            <div key={tipo.id} className="grid gap-1.5">
              <Label htmlFor={`ficha-link-${tipo.id}`}>{t(tipo.rotulo)}</Label>
              <Input
                id={`ficha-link-${tipo.id}`}
                value={links[tipo.id] ?? ""}
                onChange={(ev) => setLinks((atual) => ({ ...atual, [tipo.id]: ev.target.value }))}
                maxLength={TAMANHO_MAXIMO_DO_LINK}
                placeholder={EXEMPLO_DE_LINK}
                aria-invalid={erro || undefined}
              />
              {erro && <p className="text-[13px] text-error-fg">{t("Endereço inválido.")}</p>}
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-2">
          {gravados.length === 1 ? (
            <Button asChild variant="ghost" size="sm">
              <a href={gravados[0]!.href} target="_blank" rel="noopener noreferrer">
                <LinkIcon size={16} weight="bold" aria-hidden />
                {t("Abrir")}
              </a>
            </Button>
          ) : gravados.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="sm">
                  <LinkIcon size={16} weight="bold" aria-hidden />
                  {t("Abrir")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {gravados.map(({ tipo, href }) => {
                  const definicao = TIPOS_DE_LINK.find((d) => d.id === tipo);
                  return (
                    <DropdownMenuItem key={tipo} asChild className="min-h-11 lg:min-h-0">
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {definicao ? t(definicao.rotulo) : tipo}
                      </a>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {tipos.length > 0 && (
            <Button type="submit" variant="outline" size="sm" disabled={ocupado}>
              {ocupado ? t("Salvando…") : t("Salvar links")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="ficha-adicionar-link"
            onClick={() => {
              setNovoValor("");
              setNovoErro(null);
              setNovoAberto(true);
            }}
          >
            <Plus size={16} weight="bold" aria-hidden />
            {t("Adicionar link")}
          </Button>
        </div>
      </form>
      <Dialog open={novoAberto} onOpenChange={setNovoAberto}>
        <DialogContent className="sm:max-w-[440px]">
          <form onSubmit={adicionar} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t("Adicionar link")}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="ficha-link-novo-tipo">{t("Tipo")}</Label>
              <select
                id="ficha-link-novo-tipo"
                className="h-11 w-full rounded-md border border-border-control bg-surface px-3 text-sm lg:h-10"
                value={novoTipo}
                onChange={(ev) => setNovoTipo(ev.target.value as TipoDeLink)}
              >
                {TIPOS_DE_LINK.map((tipo) => (
                  <option key={tipo.id} value={tipo.id}>
                    {t(tipo.rotulo)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ficha-link-novo-valor">{t("Endereço")}</Label>
              <Input
                id="ficha-link-novo-valor"
                value={novoValor}
                onChange={(ev) => setNovoValor(ev.target.value)}
                maxLength={TAMANHO_MAXIMO_DO_LINK}
                placeholder={EXEMPLO_DE_LINK}
                aria-invalid={novoErro ? true : undefined}
              />
              {iniciais[novoTipo] && (
                <p className="text-[13px] text-text-subtle">
                  {t("Este tipo já tem um link; salvar troca o endereço.")}
                </p>
              )}
              {novoErro && (
                <p role="alert" className="text-[13px] text-error-fg">
                  {novoErro}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setNovoAberto(false)} disabled={ocupado}>
                {t("Cancelar")}
              </Button>
              <Button type="submit" disabled={ocupado}>
                {ocupado ? t("Salvando…") : t("Salvar")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </CartaoDoKit>
  );
}
