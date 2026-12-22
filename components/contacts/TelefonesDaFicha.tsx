"use client";

import type * as React from "react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ItemDaLista, ListaDoKit } from "@/components/crm-b2b/kit-da-ficha";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, PencilSimple, Plus, Trash } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { useAdicionarTelefone } from "@/hooks/contacts/useAdicionarTelefone";
import { useEditarTelefone } from "@/hooks/contacts/useEditarTelefone";
import { useEditarTelefonePrincipal } from "@/hooks/contacts/useEditarTelefonePrincipal";
import { useRemoverTelefone } from "@/hooks/contacts/useRemoverTelefone";
import { useTornarTelefonePrincipal } from "@/hooks/contacts/useTornarTelefonePrincipal";
import { ApiError } from "@/lib/api/types";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import type {
  Contact,
  TelefoneExtra,
  TipoDeTelefone,
  WhatsappDoTelefone,
} from "@/lib/types/contacts";

/**
 * Um extra como a API o devolve no GET da ficha, com o `id` que as rotas de
 * editar, remover e tornar principal usam no caminho.
 */
export type TelefoneExtraDaFicha = TelefoneExtra & { id: string };

/**
 * Rótulos do tipo e do WhatsApp de um telefone (Spec 31, B1). Cada ramo traz o
 * `t("...")` LITERAL: o guardião de espanhol só enxerga texto escrito na tela, e
 * `t(variavel)` escapa dele.
 */
export function textoDoTipoDoTelefone(
  tipo: string | null | undefined,
  t: (texto: string) => string,
): string | null {
  if (tipo === "fixo") return t("Fixo");
  if (tipo === "celular") return t("Celular");
  if (tipo === "outro") return t("Outro");
  return null;
}

export function textoDoWhatsappDoTelefone(
  whatsapp: string | null | undefined,
  t: (texto: string) => string,
): string | null {
  if (whatsapp === "sim") return t("Tem WhatsApp");
  if (whatsapp === "nao") return t("Sem WhatsApp");
  if (whatsapp === "nao_sei") return t("WhatsApp: não sabemos");
  return null;
}

/**
 * A mensagem que a API manda, na tela — e ela vem PRIMEIRO (#4242).
 *
 * O servidor é a única fonte que conhece o país da organização: numa ficha de
 * Portugal a frase `Telefone deve estar em formato E.164 (+351...)` é o que
 * ensina o formato certo, e a tela trocava isso por um texto local que falava
 * em DDD — palavra que Portugal não tem. Por isso: mensagem do servidor quando
 * existe; o texto local só como recurso, quando a resposta não traz nada (ou
 * traz só o código, que é o que `ApiError` guarda sem mensagem).
 *
 * Os textos locais também não contradizem o E.164: o do `invalid_phone` fala em
 * formato internacional, sem DDD, porque a tela não sabe o país de quem está
 * olhando — quem sabe é o servidor, e é ele quem fala primeiro.
 */
export function mensagemDeErro(err: unknown, t: (texto: string) => string): string {
  if (err instanceof ApiError) {
    const doServidor = err.message?.trim();
    // Sem `t()`: a frase já veio no idioma de quem opera (o servidor traduz com
    // `user.idioma`) e pode citar o exemplo E.164 do país — traduzir de novo por
    // chave não acharia entrada nenhuma. Ela é exibida como veio.
    if (doServidor && doServidor !== err.code) return doServidor;
    if (err.code === "phone_in_use") return t("Este número já está em outra ficha.");
    if (err.code === "primary_phone_has_extras")
      return t("Torne outro número principal antes de remover este.");
    if (err.code === "invalid_phone")
      return t("Número inválido. Informe o telefone no formato E.164, com o código do país.");
    return t("Erro inesperado. Tente novamente.");
  }
  return t("Erro inesperado. Tente novamente.");
}

type Edicao = { modo: "adicionar" } | { modo: "principal" } | { modo: "extra"; id: string };

interface Rascunho {
  numero: string;
  tipo: TipoDeTelefone;
  whatsapp: WhatsappDoTelefone;
  rotulo: string;
}

const RASCUNHO_VAZIO: Rascunho = { numero: "", tipo: "celular", whatsapp: "nao_sei", rotulo: "" };

function SeletorDeTipo({
  id,
  valor,
  onChange,
}: {
  id: string;
  valor: TipoDeTelefone;
  onChange: (v: TipoDeTelefone) => void;
}) {
  const t = useT();
  return (
    <Select value={valor} onValueChange={(v) => onChange(v as TipoDeTelefone)}>
      <SelectTrigger id={id} aria-label={t("Tipo")} className="w-full sm:w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="celular">{t("Celular")}</SelectItem>
        <SelectItem value="fixo">{t("Fixo")}</SelectItem>
        <SelectItem value="outro">{t("Outro")}</SelectItem>
      </SelectContent>
    </Select>
  );
}

function SeletorDeWhatsapp({
  id,
  valor,
  onChange,
}: {
  id: string;
  valor: WhatsappDoTelefone;
  onChange: (v: WhatsappDoTelefone) => void;
}) {
  const t = useT();
  return (
    <Select value={valor} onValueChange={(v) => onChange(v as WhatsappDoTelefone)}>
      <SelectTrigger id={id} aria-label={t("WhatsApp")} className="w-full sm:w-52">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="sim">{t("Tem WhatsApp")}</SelectItem>
        <SelectItem value="nao">{t("Sem WhatsApp")}</SelectItem>
        <SelectItem value="nao_sei">{t("WhatsApp: não sabemos")}</SelectItem>
      </SelectContent>
    </Select>
  );
}

/**
 * O bloco de telefones da ficha (Spec 31, B2, tela). Sem extra mostra a linha
 * "Telefone" de sempre, com o tipo ao lado do número; com extra, "Telefones" com
 * o principal e cada extra. Quem tem papel `agent` ou acima edita: adiciona,
 * muda tipo/WhatsApp/rótulo, remove e torna principal. Quem só lê vê a lista.
 */
export function TelefonesDaFicha({
  contato,
  podeEditar,
}: {
  contato: Contact;
  podeEditar: boolean;
}) {
  const t = useT();
  const contactId = contato.id;
  const extras = (contato.additional_phones ?? []) as TelefoneExtraDaFicha[];
  const temExtra = extras.length > 0;

  const adicionar = useAdicionarTelefone(contactId);
  const editarExtra = useEditarTelefone(contactId);
  const editarPrincipal = useEditarTelefonePrincipal(contactId);
  const removerExtra = useRemoverTelefone(contactId);
  const tornarPrincipal = useTornarTelefonePrincipal(contactId);

  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho>(RASCUNHO_VAZIO);
  const [erro, setErro] = useState<string | null>(null);

  const ocupado =
    adicionar.isPending ||
    editarExtra.isPending ||
    editarPrincipal.isPending ||
    removerExtra.isPending ||
    tornarPrincipal.isPending;

  function fecharEdicao() {
    setEdicao(null);
    setRascunho(RASCUNHO_VAZIO);
    setErro(null);
  }

  function abrirAdicionar() {
    setErro(null);
    setRascunho(RASCUNHO_VAZIO);
    setEdicao({ modo: "adicionar" });
  }

  function abrirEdicaoDoPrincipal() {
    setErro(null);
    setRascunho({
      numero: "",
      tipo: (contato.phone_type ?? "celular") as TipoDeTelefone,
      whatsapp: (contato.phone_whatsapp ?? "nao_sei") as WhatsappDoTelefone,
      rotulo: "",
    });
    setEdicao({ modo: "principal" });
  }

  function abrirEdicaoDoExtra(extra: TelefoneExtraDaFicha) {
    setErro(null);
    setRascunho({
      numero: "",
      tipo: extra.type,
      whatsapp: extra.whatsapp,
      rotulo: extra.label ?? "",
    });
    setEdicao({ modo: "extra", id: extra.id });
  }

  async function salvar() {
    if (!edicao) return;
    setErro(null);
    try {
      if (edicao.modo === "adicionar") {
        if (!rascunho.numero.trim()) {
          setErro(t("Digite o número do telefone."));
          return;
        }
        await adicionar.mutateAsync({
          phone_number: rascunho.numero.trim(),
          type: rascunho.tipo,
          whatsapp: rascunho.whatsapp,
          label: rascunho.rotulo.trim() || undefined,
        });
      } else if (edicao.modo === "extra") {
        await editarExtra.mutateAsync({
          phoneId: edicao.id,
          type: rascunho.tipo,
          whatsapp: rascunho.whatsapp,
          label: rascunho.rotulo.trim() || null,
        });
      } else {
        await editarPrincipal.mutateAsync({
          phone_type: rascunho.tipo,
          phone_whatsapp: rascunho.whatsapp,
        });
      }
      fecharEdicao();
    } catch (err) {
      setErro(mensagemDeErro(err, t));
    }
  }

  async function remover(id: string) {
    setErro(null);
    try {
      await removerExtra.mutateAsync(id);
    } catch (err) {
      setErro(mensagemDeErro(err, t));
    }
  }

  /**
   * "Tornar principal" de um extra troca direto: desde a 9354 o rótulo acompanha
   * o número nos dois sentidos (`contacts.phone_label`), então não há perda
   * para avisar (#4242).
   */
  async function tornarPrincipalDoExtra(id: string) {
    setErro(null);
    try {
      await tornarPrincipal.mutateAsync(id);
    } catch (err) {
      setErro(mensagemDeErro(err, t));
    }
  }

  const tituloDoModal =
    edicao?.modo === "adicionar" ? t("Adicionar telefone") : t("Telefone");
  const comRotulo = edicao !== null && edicao.modo !== "principal";

  /** Tipo · rótulo · WhatsApp · origem: a linha de baixo do `.list__item`. */
  function detalhes(partes: {
    tipo: string | null | undefined;
    rotulo: string | null | undefined;
    whatsapp: string | null | undefined;
    daFusao?: boolean;
  }) {
    const itens: React.ReactNode[] = [];
    const tipo = textoDoTipoDoTelefone(partes.tipo, t);
    if (tipo) itens.push(tipo);
    if (partes.rotulo) itens.push(partes.rotulo);
    const whatsapp = textoDoWhatsappDoTelefone(partes.whatsapp, t);
    if (whatsapp)
      itens.push(
        partes.whatsapp === "sim" ? (
          <Badge key="wa" variant="success" className="align-middle">
            {whatsapp}
          </Badge>
        ) : (
          whatsapp
        ),
      );
    if (partes.daFusao) itens.push(t("Veio da junção de fichas"));
    return itens.map((item, i) => (
      <span key={i}>
        {i > 0 && " · "}
        {item}
      </span>
    ));
  }

  return (
    <CartaoDoKit
      titulo={t("Telefones")}
      data-testid="telefones-da-ficha"
      acao={
        podeEditar ? (
          <Button type="button" variant="outline" size="sm" onClick={abrirAdicionar} disabled={ocupado}>
            <Plus size={16} weight="bold" aria-hidden />
            {t("Adicionar telefone")}
          </Button>
        ) : null
      }
    >
      {!contato.phone_number && !temExtra ? (
        <p className="text-sm text-text-subtle">—</p>
      ) : (
        <ListaDoKit>
          {contato.phone_number && (
            <ItemDaLista
              icone="phone"
              titulo={
                <>
                  <span>{phoneForDisplay(contato.phone_number)}</span>
                  <Badge variant="info">{t("Principal")}</Badge>
                </>
              }
              sub={detalhes({
                tipo: contato.phone_type,
                // #4242, item 2: o rótulo que veio do extra promovido.
                rotulo: contato.phone_label,
                whatsapp: contato.phone_whatsapp,
              })}
              direita={
                podeEditar ? (
                  <AcoesDoTelefone>
                    <DropdownMenuItem
                      className="min-h-11 lg:min-h-0"
                      disabled={ocupado}
                      onSelect={abrirEdicaoDoPrincipal}
                    >
                      <PencilSimple size={16} weight="bold" aria-hidden />
                      {t("Editar")}
                    </DropdownMenuItem>
                    {temExtra && (
                      <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
                        <span className="flex items-center gap-2">
                          <Trash size={16} weight="bold" aria-hidden />
                          {t("Remover")}
                        </span>
                        <span className="text-xs text-text-subtle">
                          {t("Torne outro número principal antes de remover este.")}
                        </span>
                      </DropdownMenuItem>
                    )}
                  </AcoesDoTelefone>
                ) : null
              }
            />
          )}
          {extras.map((extra) => (
            <ItemDaLista
              key={extra.id}
              icone="phone"
              titulo={<span>{phoneForDisplay(extra.phone_number)}</span>}
              sub={detalhes({
                tipo: extra.type,
                rotulo: extra.label,
                whatsapp: extra.whatsapp,
                daFusao: extra.origin === "fusao",
              })}
              direita={
                podeEditar ? (
                  <AcoesDoTelefone>
                    <DropdownMenuItem
                      className="min-h-11 lg:min-h-0"
                      disabled={ocupado}
                      onSelect={() => abrirEdicaoDoExtra(extra)}
                    >
                      <PencilSimple size={16} weight="bold" aria-hidden />
                      {t("Editar")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="min-h-11 lg:min-h-0"
                      disabled={ocupado}
                      onSelect={() => void tornarPrincipalDoExtra(extra.id)}
                    >
                      <Check size={16} weight="bold" aria-hidden />
                      {t("Tornar principal")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="min-h-11 text-error-fg focus:text-error-fg lg:min-h-0"
                      disabled={ocupado}
                      onSelect={() => void remover(extra.id)}
                    >
                      <Trash size={16} weight="bold" aria-hidden />
                      {t("Remover")}
                    </DropdownMenuItem>
                  </AcoesDoTelefone>
                ) : null
              }
            />
          ))}
        </ListaDoKit>
      )}

      {erro && edicao === null && (
        <p role="alert" className="text-sm text-error-fg">
          {erro}
        </p>
      )}

      {/* Adicionar e editar num modal pequeno sobre a ficha (protótipo `ct-telefone`). */}
      <Dialog open={edicao !== null} onOpenChange={(aberto) => !aberto && fecharEdicao()}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{tituloDoModal}</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void salvar();
            }}
          >
            {edicao?.modo === "adicionar" && (
              <div className="grid gap-1.5">
                <Label htmlFor="telefone-novo-numero">{t("Número")}</Label>
                <Input
                  id="telefone-novo-numero"
                  type="tel"
                  autoComplete="tel"
                  value={rascunho.numero}
                  onChange={(e) => setRascunho({ ...rascunho, numero: e.target.value })}
                />
                <p className="text-xs text-text-subtle">{t("Digite o número do telefone.")}</p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="telefone-tipo">{t("Tipo")}</Label>
                <SeletorDeTipo
                  id="telefone-tipo"
                  valor={rascunho.tipo}
                  onChange={(tipo) => setRascunho({ ...rascunho, tipo })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="telefone-whatsapp">{t("WhatsApp")}</Label>
                <SeletorDeWhatsapp
                  id="telefone-whatsapp"
                  valor={rascunho.whatsapp}
                  onChange={(whatsapp) => setRascunho({ ...rascunho, whatsapp })}
                />
              </div>
            </div>
            {comRotulo && (
              <div className="grid gap-1.5">
                <Label htmlFor="telefone-rotulo">{t("Rótulo (opcional)")}</Label>
                <Input
                  id="telefone-rotulo"
                  maxLength={60}
                  value={rascunho.rotulo}
                  onChange={(e) => setRascunho({ ...rascunho, rotulo: e.target.value })}
                />
              </div>
            )}
            {erro && (
              <p role="alert" className="text-sm text-error-fg">
                {erro}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={fecharEdicao} disabled={ocupado}>
                {t("Cancelar")}
              </Button>
              <Button type="submit" disabled={ocupado}>
                {t("Salvar")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </CartaoDoKit>
  );
}

/** O "⋯" de cada telefone (`K.more` "Ações do telefone"). */
function AcoesDoTelefone({ children }: { children: React.ReactNode }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("Ações do telefone")}
          className="shrink-0 lg:size-8"
        >
          <IconeDoMenu nome="more" className="text-text-muted" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
