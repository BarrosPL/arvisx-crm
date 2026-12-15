"use client";

/**
 * A fila de aprovação do agente de comentários (PR 5 da spec
 * `docs/arvisx/specs/agente-de-comentarios.md`, seção 9.2).
 *
 *   modo "aprovar"  sub-tela `/app/inbox/comentarios/aprovar`: as sugestões
 *                   abertas, da mais antiga, com o prazo da privada em destaque;
 *   modo "equipe"   sub-tela `/app/inbox/comentarios/equipe`: os comentários
 *                   passados para a equipe, com o motivo.
 *
 * A tela NÃO decide nada: lista e age pelas rotas
 * `/api/v1/social-comments/sugestoes`, e quem confere revisão, prazo, ações
 * ligadas e avisos do texto é `lib/comentarios/agentes/aprovacao.ts`. As regras
 * puras que a tela usa para não oferecer o que o servidor recusaria vêm de
 * `lib/comentarios/agentes/fila.ts` — a mesma régua dos dois lados.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { channelLabel, useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  TETO_DO_TEXTO_DA_SUGESTAO,
  problemaDaEscolha,
  type AvisoDaEdicao,
  type ResultadoDaAcao,
  type Sugestao,
} from "@/lib/comentarios/agentes/fila";
import { ROTULO_DA_ACAO, ROTULO_DA_CLASSE, ROTULO_DO_VETO } from "@/lib/comentarios/agentes/tela";
import type { AcaoDoAgenteDeComentarios } from "@/lib/comentarios/agentes/vocabulario";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";
import { tagDeIdioma } from "@/lib/i18n/datas";
import { FacebookLogo, InstagramLogo } from "@/lib/ui/icons";

const ROTA = "/api/v1/social-comments/sugestoes";

interface Pagina {
  data: Sugestao[];
  meta?: { has_more?: boolean };
}

function codigoDoErro(e: unknown): string | null {
  const codigo = (e as { code?: unknown } | null)?.code;
  return typeof codigo === "string" ? codigo : null;
}

function avisosDoErro(e: unknown): AvisoDaEdicao[] {
  const detalhes = (e as { details?: { avisos?: unknown } } | null)?.details;
  return Array.isArray(detalhes?.avisos) ? (detalhes.avisos as AvisoDaEdicao[]) : [];
}

function IconeDaRede({ rede }: { rede: Sugestao["comentario"]["rede"] }) {
  const t = useT();
  return rede === "facebook" ? (
    <FacebookLogo size={18} weight="fill" style={{ color: "var(--color-canal-messenger)" }} aria-label={t("Facebook")} />
  ) : (
    <InstagramLogo size={18} weight="fill" style={{ color: "var(--color-canal-instagram)" }} aria-label={t("Instagram")} />
  );
}

/** As frases dos avisos do texto editado (P10: aviso, não bloqueio). */
function fraseDoAviso(a: AvisoDaEdicao): string {
  if (a.tipo === "dado_pessoal") return "A resposta pública tem um dado pessoal (telefone, e-mail, documento ou endereço).";
  return a.campo === "texto_publico" ? "A resposta pública tem uma palavra imprópria." : "A mensagem privada tem uma palavra imprópria.";
}

/** O que dizer depois de aprovar, a partir do que cada ação fez. */
function resumoDoResultado(resultados: readonly ResultadoDaAcao[]): { ok: boolean; frase: string } {
  const falha = resultados.find((r) => !r.ok && !r.pulada);
  if (falha) return { ok: false, frase: falha.mensagem ?? "Uma das ações não foi executada." };
  if (resultados.some((r) => r.simulada)) return { ok: true, frase: "Aprovada. A conexão está em modo de registro: nada foi publicado." };
  return { ok: true, frase: "Aprovada e executada." };
}

function CartaoDaSugestao({
  sugestao,
  nomeDoCanal,
  data,
  modo,
  aoMudar,
}: {
  sugestao: Sugestao;
  nomeDoCanal: string;
  data: (iso: string) => string;
  modo: "aprovar" | "equipe";
  aoMudar: () => Promise<void>;
}) {
  const t = useT();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [acoes, setAcoes] = useState<AcaoDoAgenteDeComentarios[]>(sugestao.acoes);
  const [textoPublico, setTextoPublico] = useState(sugestao.texto_publico ?? "");
  const [textoPrivado, setTextoPrivado] = useState(sugestao.texto_privado ?? "");
  const [avisos, setAvisos] = useState<AvisoDaEdicao[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultados, setResultados] = useState<ResultadoDaAcao[] | null>(null);

  const c = sugestao.comentario;
  const vencidaNaDecisao = sugestao.privada_vencida && sugestao.acoes.includes("chamar_no_privado");
  const problema = editando
    ? problemaDaEscolha({
        acoes,
        texto_publico: textoPublico,
        texto_privado: textoPrivado,
        permitidas: sugestao.acoes_permitidas,
        vencida: sugestao.privada_vencida,
      })
    : null;

  function alternar(acao: AcaoDoAgenteDeComentarios, marcada: boolean) {
    setAvisos([]);
    setAcoes((atuais) => {
      if (acao === "sem_acao") return marcada ? ["sem_acao"] : [];
      const sem = atuais.filter((a) => a !== "sem_acao" && a !== acao);
      return marcada ? [...sem, acao] : sem;
    });
  }

  function abrirEdicao() {
    setErro(null);
    setAvisos([]);
    // Prazo da privada vencido: a edição já abre sem ela (a tela oferece só o resto).
    setAcoes(sugestao.privada_vencida ? sugestao.acoes.filter((a) => a !== "chamar_no_privado") : sugestao.acoes);
    setEditando(true);
  }

  async function aprovar(confirmarAvisos = false) {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    try {
      const corpo = {
        revision: sugestao.revision,
        ...(editando
          ? {
              edicao: {
                acoes,
                texto_publico: acoes.includes("responder_publico") ? textoPublico : null,
                texto_privado: acoes.includes("chamar_no_privado") ? textoPrivado : null,
              },
            }
          : {}),
        ...(confirmarAvisos ? { confirmar_avisos: true } : {}),
      };
      const r = await apiClient.post<{ data: { resultados: ResultadoDaAcao[] } }>(`${ROTA}/${sugestao.id}/aprovar`, corpo);
      const resumo = resumoDoResultado(r.data.resultados);
      if (resumo.ok) {
        toast.success(t(resumo.frase));
        await aoMudar();
      } else {
        // A falha de uma ação não some num toast: o cartão mostra o que saiu e o
        // que não saiu até a pessoa recarregar.
        setResultados(r.data.resultados);
        toast.error(t(resumo.frase));
      }
    } catch (e) {
      const codigo = codigoDoErro(e);
      if (codigo === "avisos_na_edicao") {
        setAvisos(avisosDoErro(e));
      } else {
        setErro(e instanceof Error ? e.message : t("Não foi possível aprovar a sugestão."));
        if (["sugestao_alterada", "sugestao_fechada", "sugestao_vencida", "sugestao_invalidada"].includes(codigo ?? "")) {
          await aoMudar();
        }
      }
    } finally {
      setOcupado(false);
    }
  }

  async function descartar(depois?: () => void) {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    try {
      await apiClient.post(`${ROTA}/${sugestao.id}/descartar`, { revision: sugestao.revision });
      if (depois) depois();
      else toast.success(t("Sugestão descartada. O comentário voltou para a equipe."));
      await aoMudar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : t("Não foi possível descartar a sugestão."));
      if (["sugestao_alterada", "sugestao_fechada"].includes(codigoDoErro(e) ?? "")) await aoMudar();
    } finally {
      setOcupado(false);
    }
  }

  const linkDaTelaDeHoje = `/app/inbox/comentarios?canal=${c.channel_session_id}`;

  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="sugestao" data-estado={sugestao.estado}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <IconeDaRede rede={c.rede} />
        <span className="font-medium">{c.autor ?? t("Autor desconhecido")}</span>
        <span className="text-muted-foreground">· {nomeDoCanal}</span>
        <span className="text-muted-foreground">· {data(c.comentado_em)}</span>
        {c.anuncio && <Badge variant="neutral">{t("Anúncio")}</Badge>}
        <Badge variant="default">{t(ROTULO_DA_CLASSE[sugestao.classe] ?? sugestao.classe)}</Badge>
      </div>

      <p className="whitespace-pre-wrap break-words">{c.texto ?? t("(sem texto)")}</p>

      {sugestao.publicacao && (sugestao.publicacao.legenda || sugestao.publicacao.link) && (
        <div className="rounded-md bg-muted/50 p-2 text-sm text-muted-foreground">
          {sugestao.publicacao.legenda && <p className="line-clamp-2">{sugestao.publicacao.legenda}</p>}
          {sugestao.publicacao.link && (
            <a className="text-primary underline underline-offset-4" href={sugestao.publicacao.link} target="_blank" rel="noreferrer">
              {t("Ver a publicação")}
            </a>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">
          {t("Agente")}: {sugestao.agente.nome ?? t("Agente removido")}
        </span>
        {(modo === "equipe" ? c.motivo_da_equipe ?? sugestao.motivo : sugestao.motivo) && (
          <span>
            <span className="text-muted-foreground">{t("Motivo")}: </span>
            {modo === "equipe" ? (c.motivo_da_equipe ?? sugestao.motivo) : sugestao.motivo}
          </span>
        )}
      </div>

      {sugestao.veto && (
        <p className="rounded-md border border-warning bg-warning-bg p-2 text-sm text-warning-fg" data-testid="veto">
          {t(ROTULO_DO_VETO[sugestao.veto] ?? "Um guardrail barrou a resposta do agente.")}
        </p>
      )}

      {modo === "aprovar" && vencidaNaDecisao && (
        <p className="rounded-md border border-warning bg-warning-bg p-2 text-sm text-warning-fg" data-testid="privada-vencida">
          {t("O prazo da resposta privada (7 dias) já passou. Edite para aprovar só o resto.")}
        </p>
      )}
      {modo === "aprovar" && !sugestao.privada_vencida && sugestao.acoes.includes("chamar_no_privado") && (
        <p className="text-sm font-medium" data-testid="prazo-da-privada">
          {t("Resposta privada até")} {data(sugestao.prazo_da_privada)}
        </p>
      )}

      {modo === "aprovar" && !editando && (
        <>
          <div className="flex flex-wrap gap-1.5" aria-label={t("Ações sugeridas")}>
            {sugestao.acoes.map((a) => (
              <Badge key={a} variant="neutral" data-testid="acao-sugerida">
                {t(ROTULO_DA_ACAO[a])}
              </Badge>
            ))}
          </div>
          {sugestao.texto_publico && (
            <div className="text-sm">
              <p className="font-medium">{t("Resposta pública")}</p>
              <p className="whitespace-pre-wrap break-words text-muted-foreground">{sugestao.texto_publico}</p>
            </div>
          )}
          {sugestao.texto_privado && (
            <div className="text-sm">
              <p className="font-medium">{t("Mensagem privada")}</p>
              <p className="whitespace-pre-wrap break-words text-muted-foreground">{sugestao.texto_privado}</p>
            </div>
          )}
        </>
      )}

      {modo === "aprovar" && editando && (
        <div className="flex flex-col gap-3" data-testid="edicao-da-sugestao">
          <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-1 text-sm font-medium">{t("Ações")}</legend>
            {sugestao.acoes_permitidas.map((a) => (
              <Label key={a} className="flex items-center gap-2 text-sm font-normal">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={acoes.includes(a)}
                  onChange={(e) => alternar(a, e.target.checked)}
                />
                {t(ROTULO_DA_ACAO[a])}
              </Label>
            ))}
          </fieldset>
          {acoes.includes("responder_publico") && (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`publico-${sugestao.id}`}>{t("Resposta pública")}</Label>
              <Textarea
                id={`publico-${sugestao.id}`}
                value={textoPublico}
                maxLength={TETO_DO_TEXTO_DA_SUGESTAO}
                onChange={(e) => {
                  setTextoPublico(e.target.value);
                  setAvisos([]);
                }}
              />
            </div>
          )}
          {acoes.includes("chamar_no_privado") && (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`privado-${sugestao.id}`}>{t("Mensagem privada")}</Label>
              <Textarea
                id={`privado-${sugestao.id}`}
                value={textoPrivado}
                maxLength={TETO_DO_TEXTO_DA_SUGESTAO}
                onChange={(e) => {
                  setTextoPrivado(e.target.value);
                  setAvisos([]);
                }}
              />
            </div>
          )}
          {problema && <p className="text-sm text-muted-foreground">{t(problema.mensagem)}</p>}
        </div>
      )}

      {avisos.length > 0 && (
        <div className="rounded-md border border-warning bg-warning-bg p-2 text-sm text-warning-fg" data-testid="avisos-da-edicao">
          <ul className="list-disc pl-4">
            {avisos.map((a) => (
              <li key={`${a.campo}-${a.tipo}`}>{t(fraseDoAviso(a))}</li>
            ))}
          </ul>
          <Button className="mt-2" size="sm" variant="outline" disabled={ocupado} onClick={() => void aprovar(true)}>
            {t("Aprovar assim mesmo")}
          </Button>
        </div>
      )}

      {resultados && (
        <ul className="rounded-md border p-2 text-sm" data-testid="resultados-da-aprovacao">
          {resultados.map((r) => (
            <li key={r.acao}>
              {t(ROTULO_DA_ACAO[r.acao])}:{" "}
              {r.ok ? t(r.simulada ? "registrada (nada saiu)" : "feito") : r.pulada ? t("não executada") : (r.mensagem ?? t("falhou"))}
            </li>
          ))}
        </ul>
      )}

      {erro && (
        <p className="text-sm text-error-fg" role="alert">
          {erro}
        </p>
      )}

      {modo === "aprovar" && !resultados && (
        <div className="flex flex-wrap gap-2">
          {editando ? (
            <>
              <Button disabled={ocupado || problema !== null} onClick={() => void aprovar()}>
                {t("Salvar e aprovar")}
              </Button>
              <Button variant="ghost" disabled={ocupado} onClick={() => setEditando(false)}>
                {t("Cancelar edição")}
              </Button>
            </>
          ) : (
            <>
              <Button disabled={ocupado || vencidaNaDecisao} onClick={() => void aprovar()}>
                {t("Aprovar")}
              </Button>
              <Button variant="outline" disabled={ocupado} onClick={abrirEdicao}>
                {t("Editar")}
              </Button>
              <Button variant="outline" disabled={ocupado} onClick={() => void descartar()}>
                {t("Descartar")}
              </Button>
              <Button
                variant="ghost"
                disabled={ocupado}
                onClick={() => void descartar(() => router.push(linkDaTelaDeHoje))}
              >
                {t("Responder eu mesmo")}
              </Button>
            </>
          )}
        </div>
      )}
      {modo === "equipe" && (
        <div>
          <Button asChild variant="outline" size="sm">
            <Link href={linkDaTelaDeHoje}>{t("Responder na lista de comentários")}</Link>
          </Button>
        </div>
      )}
    </Card>
  );
}

export function FilaDeSugestoes({ modo }: { modo: "aprovar" | "equipe" }) {
  const t = useT();
  const idioma = useIdioma();
  const cache = useQueryClient();
  const { data: sessoes } = useChannelSessions();
  const lista = useQuery({
    queryKey: ["social-comments", "sugestoes", modo],
    queryFn: () => apiClient.get<Pagina>(`${ROTA}?fila=${modo}&limite=50`),
  });
  const sugestoes = lista.data?.data ?? [];
  const data = (iso: string) => new Date(iso).toLocaleString(tagDeIdioma(idioma));
  const nomeDoCanal = (id: string) => {
    const s = (sessoes ?? []).find((c) => c.id === id);
    return s ? channelLabel(s, t) : t("Conexão removida");
  };
  const recarregar = () => cache.invalidateQueries({ queryKey: ["social-comments"] });

  if (lista.isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  }
  if (lista.isError) {
    return (
      <Card className="p-4 text-sm" role="alert">
        {lista.error instanceof Error ? lista.error.message : t("Não foi possível ler as sugestões.")}
      </Card>
    );
  }
  if (sugestoes.length === 0) {
    return (
      <Card className="p-6 text-sm text-muted-foreground" data-testid="fila-vazia">
        {modo === "aprovar"
          ? t("Nenhuma sugestão do agente esperando aprovação.")
          : t("Nenhum comentário foi passado para a equipe.")}
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {sugestoes.map((s) => (
        <CartaoDaSugestao
          key={`${s.id}-${s.revision}`}
          sugestao={s}
          nomeDoCanal={nomeDoCanal(s.comentario.channel_session_id)}
          data={data}
          modo={modo}
          aoMudar={recarregar}
        />
      ))}
      {lista.data?.meta?.has_more && (
        <p className="text-sm text-muted-foreground">{t("Mostrando as 50 mais antigas. Resolva estas para ver as próximas.")}</p>
      )}
    </div>
  );
}
