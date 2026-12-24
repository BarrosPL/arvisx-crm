"use client";

/**
 * AS CATEGORIAS DE PERDA DO FUNIL (#4437) — o cadastro que a tela de Funis
 * edita: acrescentar, renomear e esconder.
 *
 * ─── Por que isto existe ────────────────────────────────────────────────────
 *
 * A lista era do PRODUTO (`CATEGORIAS_DE_PERDA`: Cliente, Concorrência, Mérito,
 * Nós, Ausência), fixa no código. Uma clínica não perde por "Concorrência" e uma
 * loja precisa de "Risco"; e quem tinha uma categoria fora da lista — o
 * "Possível fraude" com "Risco", gravado à mão antes desta tela existir — via a
 * categoria sumir no primeiro rename, porque o menu só oferecia a lista fixa
 * somada à categoria atual daquele motivo.
 *
 * ─── As três operações, e o que cada uma NÃO faz ───────────────────────────
 *
 * - ACRESCENTAR só põe o nome na lista. Nada é atribuído automaticamente: quem
 *   decide qual motivo é de qual categoria é o menu de cada motivo.
 * - RENOMEAR troca o nome e o pai reescreve a categoria dos motivos que usavam
 *   o nome antigo (`aoRenomear`). Sem isso, renomear a categoria órfãva todos os
 *   motivos que apontavam para ela — o mesmo defeito do rename de motivo, um
 *   nível acima.
 * - ESCONDER é remover da lista, e SÓ isso. O `categoria` gravado no motivo não
 *   é tocado: quem já era "Mérito" continua agrupado como "Mérito" no relatório
 *   e continua vendo "Mérito" no próprio menu. O que muda é que a categoria
 *   deixa de ser oferecida aos OUTROS motivos — que é o que "não uso" significa.
 *   Por isso o contador "em uso" aparece na linha: esconder uma categoria em uso
 *   é decisão com consequência visível, não um clique silencioso.
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Eye, PencilSimple, Plus, Tag } from "@/lib/ui/icons";
import { SecaoDoForm } from "./_form";
import { useT } from "@/hooks/i18n/useT";
import {
  MAX_CARACTERES_DA_CATEGORIA_DE_PERDA,
  MAX_CATEGORIAS_DE_PERDA,
} from "@/lib/schemas/leads";

export interface CategoriasDePerdaProps {
  /** As categorias declaradas, na ordem da tela. */
  categorias: string[];
  /** Quantos motivos usam cada categoria — a consequência de esconder. */
  emUso: Record<string, number>;
  aoMudar: (proximas: string[]) => void;
  /** Renomear categoria carrega os motivos que a usavam. */
  aoRenomear: (de: string, para: string) => void;
}

export function CategoriasDePerda({
  categorias,
  emUso,
  aoMudar,
  aoRenomear,
}: CategoriasDePerdaProps) {
  const t = useT();
  const [erro, setErro] = useState<string | null>(null);

  const nomeLimpo = (valor: string) => valor.trim();

  const esconder = (alvo: string) => {
    setErro(null);
    aoMudar(categorias.filter((c) => c !== alvo));
  };

  /** O diálogo `cat-perda` do protótipo: renomear (com o nome antigo) ou criar. */
  const [dialogo, setDialogo] = useState<{ de: string | null; valor: string } | null>(null);

  const salvarDialogo = () => {
    if (!dialogo) return;
    if (dialogo.de === null) {
      const nome = nomeLimpo(dialogo.valor);
      if (!nome) return;
      if (nome.length > MAX_CARACTERES_DA_CATEGORIA_DE_PERDA) {
        setErro(t("Categoria longa demais."));
        return;
      }
      if (categorias.includes(nome)) {
        setErro(t("Esta categoria já existe neste funil."));
        return;
      }
      if (categorias.length >= MAX_CATEGORIAS_DE_PERDA) {
        setErro(t("Limite de categorias deste funil atingido."));
        return;
      }
      setErro(null);
      aoMudar([...categorias, nome]);
      setDialogo(null);
      return;
    }
    const de = dialogo.de;
    const para = nomeLimpo(dialogo.valor);
    if (para === de) {
      setDialogo(null);
      return;
    }
    if (!para || para.length > MAX_CARACTERES_DA_CATEGORIA_DE_PERDA) {
      setErro(t("Categoria vazia ou longa demais."));
      return;
    }
    if (categorias.includes(para)) {
      setErro(t("Esta categoria já existe neste funil."));
      return;
    }
    setErro(null);
    aoMudar(categorias.map((c) => (c === de ? para : c)));
    aoRenomear(de, para);
    setDialogo(null);
  };

  return (
    <SecaoDoForm
      data-testid="categorias-de-perda"
      titulo={t("Categorias de perda deste funil")}
      subtitulo={t(
        "Agrupa o relatório de perdas e o filtro do quadro. Esconder uma categoria não tira do grupo o motivo que já a usa.",
      )}
    >
      <ul className="m-0 list-none p-0">
        {categorias.map((categoria) => (
          <li
            key={categoria}
            data-testid={`categoria-${categoria}`}
            className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3"
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted"
              aria-hidden
            >
              <Tag size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{categoria}</div>
              <div className="text-[13px] text-text-subtle">
                {emUso[categoria]
                  ? `${emUso[categoria]} ${emUso[categoria] === 1 ? t("motivo") : t("motivos")}`
                  : t("sem uso")}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 lg:size-8"
              aria-label={`${t("Renomear categoria")} ${categoria}`}
              title={t("Renomear categoria")}
              onClick={() => {
                setErro(null);
                setDialogo({ de: categoria, valor: categoria });
              }}
            >
              <PencilSimple size={16} aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 lg:size-8"
              aria-label={`${t("Esconder categoria")} ${categoria}`}
              title={t("Esconder categoria")}
              onClick={() => esconder(categoria)}
            >
              <Eye size={16} aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setErro(null);
            setDialogo({ de: null, valor: "" });
          }}
        >
          <Plus size={16} aria-hidden />
          {t("Nova categoria")}
        </Button>
      </div>
      {erro && !dialogo ? <p className="text-[13px] text-error-fg">{erro}</p> : null}
      <Dialog open={dialogo !== null} onOpenChange={(aberto) => !aberto && setDialogo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Categoria de perda")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <label className="text-[13px] font-semibold" htmlFor="categoria-de-perda-nome">
              {dialogo?.de === null ? t("Nova categoria") : t("Renomear categoria")}
            </label>
            <Input
              id="categoria-de-perda-nome"
              autoFocus
              value={dialogo?.valor ?? ""}
              onChange={(e) => setDialogo((d) => (d ? { ...d, valor: e.target.value } : d))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  salvarDialogo();
                }
              }}
            />
          </div>
          {erro ? <p className="text-[13px] text-error-fg">{erro}</p> : null}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDialogo(null)}>
              {t("Cancelar")}
            </Button>
            <Button type="button" data-testid="salvar-categoria" onClick={salvarDialogo}>
              {t("Salvar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SecaoDoForm>
  );
}
