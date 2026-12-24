"use client";

/**
 * O cartão "Campos personalizados" da ficha do contato (protótipo
 * `#/contatos/c1`, rodada de fidelidade de 22/12/2026): os campos do escopo
 * `contato` editáveis no próprio cartão, como no protótipo.
 *
 * A gravação é a MESMA do "Editar contato": o mesmo editor
 * (`CustomFieldsEditor`, modo `contact`), o mesmo portão do padrão
 * (`recusasDePadrao` sobre `camposQueMudaram`) e o mesmo PATCH de
 * `custom_fields`. Como o PATCH SUBSTITUI o objeto inteiro — e nele moram
 * também os links e o diagnóstico —, salvar RELÊ a ficha e aplica só as chaves
 * que a pessoa mudou aqui; o resto volta como está no servidor.
 *
 * Quem não pode editar vê a leitura de sempre (`CamposPersonalizadosDaFicha`).
 * O "Editar contato" continua editando os mesmos campos.
 */
import { useState } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CamposPersonalizadosDaFicha } from "@/components/contacts/CamposPersonalizadosDaFicha";
import { ComoCriarCamposDoContato } from "@/components/contacts/ComoCriarCamposDoContato";
import { CustomFieldsEditor } from "@/components/contacts/CustomFieldsEditor";
import { Button } from "@/components/ui/button";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { camposQueMudaram, mensagemDaRecusa, recusasDePadrao } from "@/lib/leads/padrao-do-campo";
import type { CustomFieldDef } from "@/lib/schemas/settings";
import type { Contact } from "@/lib/types/contacts";

interface Props {
  contato: Contact;
  /** As definições do escopo `contato`, na ordem do funil. */
  campos: readonly CustomFieldDef[];
  moeda: string;
  podeEditar: boolean;
  /** Nome do funil, para "Como criar campos do contato" (só administrador). */
  nomeDoFunilParaCriar: string | null;
}

/** Só as chaves dos campos deste cartão. */
function soOsCampos(
  valores: Record<string, unknown> | null | undefined,
  campos: readonly CustomFieldDef[],
): Record<string, unknown> {
  const chaves = new Set(campos.map((c) => c.key));
  const out: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(valores ?? {})) {
    if (chaves.has(chave)) out[chave] = valor;
  }
  return out;
}

export function CamposDaFicha({ contato, campos, moeda, podeEditar, nomeDoFunilParaCriar }: Props) {
  const t = useT();
  const atualizar = useUpdateContact(contato.id);
  const [iniciais] = useState(() => soOsCampos(contato.custom_fields, campos));
  const [rascunho, setRascunho] = useState<Record<string, unknown>>(iniciais);
  const [erro, setErro] = useState<string | null>(null);
  const [relendo, setRelendo] = useState(false);
  const ocupado = relendo || atualizar.isPending;

  const comoCriar = nomeDoFunilParaCriar ? (
    <details>
      <summary className="cursor-pointer text-[13px] font-semibold">
        {t("Como criar campos do contato")}
      </summary>
      <div className="mt-2">
        <ComoCriarCamposDoContato embutido nomeDoFunil={nomeDoFunilParaCriar} />
      </div>
    </details>
  ) : null;

  if (campos.length === 0) {
    return comoCriar ? <CartaoDoKit titulo={t("Campos personalizados")}>{comoCriar}</CartaoDoKit> : null;
  }

  if (!podeEditar) {
    return (
      <CamposPersonalizadosDaFicha campos={[...campos]} valores={contato.custom_fields} moeda={moeda} />
    );
  }

  const mudadas = camposQueMudaram(rascunho, iniciais);
  const apagadas = Object.keys(iniciais).filter((chave) => !(chave in rascunho));
  const mudou = Object.keys(mudadas).length > 0 || apagadas.length > 0;

  async function salvar() {
    setErro(null);
    const recusas = recusasDePadrao([...campos], mudadas);
    if (recusas.length > 0) {
      setErro(mensagemDaRecusa(recusas[0]!, t));
      return;
    }
    setRelendo(true);
    try {
      let relido: Contact;
      try {
        relido = (await apiClient.get<{ data: Contact }>(`/api/v1/contacts/${contato.id}`)).data;
      } catch (err) {
        showApiError(err);
        return;
      }
      const proximo: Record<string, unknown> = { ...(relido.custom_fields ?? {}), ...mudadas };
      for (const chave of apagadas) delete proximo[chave];
      await atualizar.mutateAsync({ custom_fields: proximo });
      toast.success(t("Contato atualizado"));
    } catch {
      // `useUpdateContact` já mostra o erro da API.
    } finally {
      setRelendo(false);
    }
  }

  return (
    <CartaoDoKit titulo={t("Campos personalizados")} data-testid="campos-personalizados">
      <CustomFieldsEditor
        fields={[...campos]}
        mode="contact"
        dataNoIdioma
        value={rascunho}
        onChange={(next) => setRascunho(soOsCampos(next, campos))}
        disabled={ocupado}
      />
      {erro && (
        <p role="alert" className="text-sm text-error-fg">
          {erro}
        </p>
      )}
      {mudou && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => void salvar()} disabled={ocupado}>
            {ocupado ? t("Salvando…") : t("Salvar")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={ocupado}
            onClick={() => {
              setRascunho(iniciais);
              setErro(null);
            }}
          >
            {t("Cancelar")}
          </Button>
        </div>
      )}
      {comoCriar}
    </CartaoDoKit>
  );
}
