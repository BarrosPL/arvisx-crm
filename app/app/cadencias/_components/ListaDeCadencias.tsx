"use client";

import { CabecalhoDaTela, GradeDeItens, ItemDaGrade } from "@/components/operacao/kit";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useCadencias } from "@/hooks/cadencias/useCadencias";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import type { Cadencia, StatusDaCadencia } from "@/lib/cadencias/tipos";
import { DotsThree, EnvelopeSimple, Info, Plus, Trash } from "@/lib/ui/icons";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";

const VARIANTE: Record<StatusDaCadencia, "success" | "warning" | "neutral"> = {
  ativa: "success",
  pausada: "warning",
  rascunho: "neutral",
};
const ROTULO: Record<StatusDaCadencia, string> = {
  ativa: "Ativa",
  pausada: "Pausada",
  // Protótipo `#/cadencias`: a cadência que não está no ar nem pausada aparece
  // como "DESATIVADA" (as etiquetas de estado vêm em caixa alta).
  rascunho: "Desativada",
};

export function ListaDeCadencias() {
  const t = useT();
  const idioma = useTagDeIdioma();
  const router = useRouter();
  const { lista, criar, excluir, carregando, erro, recarregar, carregarMais, temMais, carregandoMais, erroMais } = useCadencias();
  const [novaAberta, setNovaAberta] = useState(false);
  const [paraExcluir, setParaExcluir] = useState<Cadencia | null>(null);

  return (
    <div className="space-y-6">
      <CabecalhoDaTela
        titulo={t("Cadências")}
        subtitulo={t("Sequências de e-mail com inscrição manual, janela de envio e descadastro.")}
        acoes={
          <AcaoPrincipalNoCelular testId="rodape-das-cadencias">
            <Button onClick={() => setNovaAberta(true)} data-testid="nova-cadencia">
              <Plus size={14} aria-hidden /> {t("Nova cadência")}
            </Button>
          </AcaoPrincipalNoCelular>
        }
      />

      {/* `.notice` (info) do protótipo. */}
      <div className="flex items-start gap-3 rounded-md border border-info-fg/30 bg-info-bg px-4 py-3 text-[13px] text-text">
        <Info size={18} aria-hidden className="mt-px shrink-0 text-info-fg" />
        <span>
          {t("O envio usa o e-mail da instalação. Respostas e devoluções ainda precisam ser acompanhadas pela equipe.")}
        </span>
      </div>

      {erro ? (
        <div role="alert" className="space-y-3 rounded-md border border-border bg-error-bg p-5 text-error-fg">
          <p>{t("Não foi possível carregar as cadências.")}</p>
          <Button variant="outline" size="sm" onClick={recarregar}>{t("Tentar novamente")}</Button>
        </div>
      ) : carregando ? (
        <GradeDeItens min={300}>
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </GradeDeItens>
      ) : lista.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-text-muted">
            <EnvelopeSimple size={24} aria-hidden />
          </span>
          <p className="font-medium">{t("Nenhuma cadência ainda")}</p>
          <p className="max-w-md text-sm text-text-muted">
            {t("Crie uma cadência para cada segmento que você prospecta — por exemplo, papel e celulose.")}
          </p>
          <Button className="mt-2" onClick={() => setNovaAberta(true)}>
            <Plus size={14} aria-hidden /> {t("Nova cadência")}
          </Button>
        </Card>
      ) : (
        // `.kgrid` de `.kitem` do protótipo `#/cadencias`: estado e segmento
        // como etiquetas, "Editada em" no rodapé e Excluir no menu "⋯".
        <GradeDeItens min={300}>
          {lista.map((c) => (
            <ItemDaGrade
              key={c.id}
              className="relative transition-colors hover:border-border-strong"
              icone={<EnvelopeSimple />}
              titulo={
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/app/cadencias/${c.id}`}
                    className="min-w-0 after:absolute after:inset-0 after:content-[''] hover:underline"
                  >
                    {c.nome}
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="relative z-10 -my-2 shrink-0 lg:size-8"
                        aria-label={t("Ações de {nome}").replace("{nome}", c.nome)}
                      >
                        <DotsThree weight="bold" aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem className="text-error-fg" onSelect={() => setParaExcluir(c)}>
                        <Trash size={16} aria-hidden />
                        {t("Excluir cadência")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              }
              etiquetas={
                <>
                  <Badge variant={VARIANTE[c.status]} className="uppercase">{t(ROTULO[c.status])}</Badge>
                  {c.configuracao.tagDoSegmento ? (
                    <Badge variant="info">{c.configuracao.tagDoSegmento}</Badge>
                  ) : (
                    <Badge variant="neutral">{t("Sem segmento")}</Badge>
                  )}
                </>
              }
              meta={
                <span>
                  {t("Editada em")}{" "}
                  {new Date(c.atualizadaEm).toLocaleDateString(idioma, { day: "2-digit", month: "2-digit" })}
                </span>
              }
            />
          ))}
        </GradeDeItens>
      )}

      {erroMais && <p role="alert">{t("Não foi possível carregar mais cadências.")}</p>}
      {temMais && <Button variant="outline" size="sm" disabled={carregandoMais} onClick={() => void carregarMais()}>{t("Carregar mais cadências")}</Button>}

      <NovaCadenciaDialog
        aberto={novaAberta}
        onFechar={() => setNovaAberta(false)}
        onCriar={async (nome, tag) => {
          try {
            const nova = await criar(nome, tag);
            router.push(`/app/cadencias/${nova.id}`);
          } catch (erro) {
            toast.error(erro instanceof Error ? erro.message : t("Não foi possível criar a cadência."));
          }
        }}
      />

      <AlertDialog open={paraExcluir !== null} onOpenChange={(o) => !o && setParaExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Excluir esta cadência?")}</AlertDialogTitle>
            <AlertDialogDescription>{paraExcluir?.nome}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (paraExcluir) {
                  try {
                    await excluir(paraExcluir.id);
                  } catch (erro) {
                    toast.error(erro instanceof Error ? erro.message : t("Não foi possível excluir a cadência."));
                  }
                }
                setParaExcluir(null);
              }}
            >
              {t("Excluir")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function NovaCadenciaDialog({
  aberto,
  onFechar,
  onCriar,
}: {
  aberto: boolean;
  onFechar: () => void;
  onCriar: (nome: string, tag: string) => void;
}) {
  const t = useT();
  const [nome, setNome] = useState("");
  const [tag, setTag] = useState("");
  const tagFormatada = tag
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!nome.trim()) return;
            onCriar(nome.trim(), tagFormatada);
            setNome("");
            setTag("");
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>{t("Nova cadência")}</DialogTitle>
            <DialogDescription>
              {t("Dê um nome e diga qual segmento ela atende. Os passos você monta em seguida.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="nome-nova">{t("Nome")}</Label>
            <Input
              id="nome-nova"
              autoFocus
              value={nome}
              placeholder={t("Ex.: Papel e celulose — primeira abordagem")}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tag-nova">{t("Segmento (tag)")}</Label>
            <Input
              id="tag-nova"
              value={tag}
              placeholder={t("Ex.: Papel e celulose")}
              onChange={(e) => setTag(e.target.value)}
            />
            {tagFormatada && (
              <p className="text-xs text-text-muted">
                {t("Tag:")}{" "}
                <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 font-mono text-accent">{tagFormatada}</span>
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!nome.trim()} data-testid="criar-cadencia">
              {t("Criar e montar os passos")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
