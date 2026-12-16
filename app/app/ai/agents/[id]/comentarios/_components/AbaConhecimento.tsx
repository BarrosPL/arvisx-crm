"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useT } from "@/hooks/i18n/useT";
import { CircleNotch } from "@/lib/ui/icons";

import { fraseDoErro, salvarNoRascunho } from "./salvar";
import type { FonteDaTela, VersaoDaTela } from "./tipos";

/**
 * Aba Conhecimento (seção 9.1): as fontes que o agente consulta, as mesmas da
 * empresa. Vai para o RASCUNHO, como as instruções. O catálogo de produtos não
 * tem chave aqui: o motor sempre o consulta quando o comentário cita um produto,
 * e sem catálogo o preço é vetado (lastro comercial).
 */
export function AbaConhecimento({
  agentId,
  base,
  rascunho,
  fontes,
  somenteLeitura,
}: {
  agentId: string;
  base: VersaoDaTela | null;
  rascunho: VersaoDaTela | null;
  fontes: FonteDaTela[];
  somenteLeitura: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const inicial = base?.knowledge_source_ids ?? [];
  const [marcadas, setMarcadas] = useState<string[]>(inicial);
  const [salvando, setSalvando] = useState(false);
  const mudou = [...marcadas].sort().join(",") !== [...inicial].sort().join(",");

  async function salvar() {
    setSalvando(true);
    try {
      await salvarNoRascunho(agentId, rascunho, base, { knowledge_source_ids: marcadas });
      toast.success(t("Rascunho salvo. Publique para valer nos comentários."));
      router.refresh();
    } catch (erro) {
      toast.error(fraseDoErro(erro, t("Não foi possível salvar. Tente de novo.")));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card className="flex flex-col gap-3 p-4">
        <div>
          <h2 className="text-sm font-medium">{t("O que o agente consulta")}</h2>
          <p className="text-xs text-muted-foreground">
            {t("O agente só afirma o que está nestas fontes, nas instruções ou no catálogo de produtos.")}
          </p>
        </div>
        {fontes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("A empresa ainda não tem fontes de conhecimento.")}{" "}
            <Link href="/app/ai/knowledge/sources" className="text-accent underline-offset-2 hover:underline">
              {t("Adicionar fontes")}
            </Link>
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {fontes.map((f) => (
              <li key={f.id} className="flex items-center gap-2">
                <input
                  id={`fonte-${f.id}`}
                  type="checkbox"
                  className="size-4"
                  checked={marcadas.includes(f.id)}
                  disabled={somenteLeitura || salvando}
                  onChange={(e) =>
                    setMarcadas((m) => (e.target.checked ? [...m, f.id] : m.filter((x) => x !== f.id)))
                  }
                />
                <label htmlFor={`fonte-${f.id}`} className="text-sm">
                  {f.name}
                </label>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-4">
        <h2 className="text-sm font-medium">{t("Catálogo de produtos")}</h2>
        <p className="text-xs text-muted-foreground">
          {t(
            "Quando o comentário cita um produto, o agente procura no catálogo da empresa. Preço que não está no catálogo nem no conhecimento nunca sai na resposta.",
          )}
        </p>
      </Card>
      {!somenteLeitura && (
        <div>
          <Button disabled={!mudou || salvando} onClick={() => void salvar()}>
            {salvando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {t("Salvar")}
          </Button>
        </div>
      )}
    </div>
  );
}
