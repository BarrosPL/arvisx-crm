"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { apiClient } from "@/lib/api/client";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import type { Contact } from "@/lib/types/contacts";
import type { contactPatchSchemaDoPais } from "@/lib/schemas/contacts";

type ContactPatch = z.output<ReturnType<typeof contactPatchSchemaDoPais>>;

export function useUpdateContact(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: ContactPatch) =>
      apiClient.patch<{ data: Contact }>(`/api/v1/contacts/${id}`, patch),
    onError: showApiError,
    onSuccess: (_res, patch) => {
      qc.invalidateQueries({ queryKey: ["contact", id] });
      qc.invalidateQueries({ queryKey: ["contacts"] });
      // O Inbox (CRMSidePanel) lê o contato via conversation.contacts, não via
      // ["contact", id] — sem isto, editar tags/nome do contato por aqui não
      // refletia na tela até trocar de conversa (parecia "não fez nada").
      qc.invalidateQueries({ queryKey: ["conversations"] });
      // O cabeçalho da conversa aberta lê `["conversation", id]`: o nome novo
      // aparece nele sem recarregar a página.
      qc.invalidateQueries({ queryKey: ["conversation"] });
      // As tags do contato ALIMENTAM a lista de sugestões do editor
      // (`useContactTagVocabulary`, staleTime de 5min). Sem isto, a tag criada
      // digitando só virava sugestão para os outros contatos até cinco minutos
      // depois, e o chip recém-aplicado sumia da tela pelo filtro local, não
      // porque a lista tivesse sido relida. Sem `orgId`: casa por prefixo.
      qc.invalidateQueries({ queryKey: ["contact-tag-vocabulary"] });
      // A edição do nome pelo inbox também renomeia o título dos negócios
      // abertos no servidor: o quadro e as listas de negócio releem.
      if (patch.sincronizar_negocios) {
        qc.invalidateQueries({ queryKey: ["board"] });
        qc.invalidateQueries({ queryKey: ["leads"] });
        qc.invalidateQueries({ queryKey: ["lead"] });
      }
    },
  });
}
