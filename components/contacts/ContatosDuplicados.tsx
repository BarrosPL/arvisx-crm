"use client";
/**
 * ContatosDuplicados — juntar contatos duplicados, pela tela.
 *
 * Fidelidade (22/12/2026): era o diálogo `MergeDialog` aberto por cima de
 * Contatos; o protótipo aprovado (`#/contatos/duplicados`) é uma PÁGINA com
 * "‹ Contatos", um cartão por grupo ("Agrupados por: …", os cadastros em
 * cartões de rádio, "Juntar") e o cartão "Parecidos — confira". A função é a
 * mesma, inteira: escolher quem fica, juntar com confirmação nomeada, dispensar
 * o parecido (gestor), o teto da varredura e a sugestão por nome desligada.
 *
 * Este arquivo era andaime morto: ele lia `merge_queue` (uma tabela que nunca
 * teve produtor), o botão de ação nascia `disabled` e o texto mandava o operador
 * "mesclar via SQL". Ninguém o importava. Agora ele é a porta do recurso: lê
 * `GET /api/v1/contacts/duplicates` e chama `POST /api/v1/contacts/merge`.
 *
 * ─── Por que a escolha do principal é EXPLÍCITA ─────────────────────────────
 * A fusão não tem desfazer. O produto SUGERE um vencedor (`principal_sugerido`
 * — o de atividade mais recente), mas quem decide é quem opera, com o rádio na
 * frente e os dois cadastros lado a lado. Aplicar a sugestão sozinha economiza
 * um clique e cobra o preço de um cadastro errado que ninguém volta atrás.
 *
 * ─── E por que o "Juntar" pergunta antes ────────────────────────────────────
 * Este botão chamava a API DIRETO. Medido pela tela em 2026-09-04: um clique
 * disparava `POST /contacts/merge` em 253 ms, sem nenhum passo intermediário —
 * a única ação sem desfazer do produto era também a única sem porteiro. A
 * EXCLUSÃO de um contato, que é a ação menos grave das duas (some com um
 * cadastro; a fusão reescreve o histórico de dois), já abria um `AlertDialog`
 * em `ContactsTable`. O aviso de irreversibilidade que já existia aqui é
 * parágrafo de leitura: ele informa, mas não intercepta o clique errado — e o
 * rádio fica a poucos pixels do botão, então errar o alvo é barato.
 *
 * A confirmação NOMEIA quem fica e quem é absorvido, em vez de perguntar "tem
 * certeza?": o erro que ela precisa pegar não é "cliquei sem querer", é
 * "escolhi o vencedor errado", e para esse erro só o nome na frente serve.
 *
 * ─── Parecidos (spec 31, PR A) ──────────────────────────────────────────────
 * Par que só tem NOME parecido não é prova de pessoa repetida: pode ser uma
 * empresa com nome semelhante. Por isso sai dos grupos fortes (telefone, e-mail)
 * e vai para a seção "Parecidos — confira", com os dados lado a lado. Juntar e
 * "Não são a mesma empresa" são de gestor; quem não é gestor só lê.
 *
 * ─── Vocabulário ───────────────────────────────────────────────────────────
 * Nada aqui conhece nicho. "Contato" é contato em e-commerce, clínica,
 * imobiliária e infoproduto; o `vocabulary` do funil renomeia lead/deal, não
 * pessoa.
 */
import { useState } from "react";
import { toast } from "sonner";
import { useT } from "@/hooks/i18n/useT";
import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { roleAtLeast } from "@/lib/auth/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Aviso } from "@/components/ui/aviso";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { VoltarPara } from "@/components/crm-b2b/kit-da-ficha";
import { useCompararFichas } from "@/hooks/contacts/useCompararFichas";
import { Skeleton } from "@/components/ui/skeleton";
import { telefoneLegivel } from "@/lib/channels/phone-variants";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import {
  useContactDuplicates,
  type GrupoDuplicado,
} from "@/hooks/contacts/useContactDuplicates";
import { useMergeContacts } from "@/hooks/contacts/useMergeContacts";
import { useDispensarParecido } from "@/hooks/contacts/useDispensarParecido";
import { ApiError } from "@/lib/api/types";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import type { MotivoDeDuplicidade } from "@/lib/contacts/duplicados";
import { ComparacaoDeFichas } from "@/components/contacts/ComparacaoDeFichas";
import {
  ConfirmarJuncao,
  avisarResultadoDaJuncao,
} from "@/components/contacts/ConfirmarJuncao";

// "Agrupados por: telefone", como o protótipo.
const ROTULO_DO_MOTIVO: Record<MotivoDeDuplicidade, string> = {
  telefone: "telefone",
  email: "e-mail",
  telefone_em_conflito: "telefone que o WhatsApp deixou em conflito",
  cpf: "CPF",
  whatsapp: "conta de WhatsApp",
  nome_parecido: "nome parecido",
};

function GrupoDeDuplicados({
  grupo,
  onFundido,
}: {
  grupo: GrupoDuplicado;
  onFundido: () => void;
}) {
  const t = useT();
  const merge = useMergeContacts();
  const [principal, setPrincipal] = useState(grupo.principal_sugerido);
  const [confirmando, setConfirmando] = useState(false);

  const secundarios = grupo.contatos.map((c) => c.id).filter((id) => id !== principal);
  const contatoPrincipal = grupo.contatos.find((c) => c.id === principal);
  const nomeDeQuemFica = contatoPrincipal ? rotuloDoContato(contatoPrincipal, t) : "";
  const nomesAbsorvidos = grupo.contatos
    .filter((c) => c.id !== principal)
    .map((c) => rotuloDoContato(c, t))
    .join(", ");

  async function juntar() {
    setConfirmando(false);
    try {
      const res = await merge.mutateAsync({
        primary_contact_id: principal,
        secondary_contact_ids: secundarios,
      });
      avisarResultadoDaJuncao(res.data, t);
      onFundido();
    } catch {
      /* showApiError já falou no toast */
    }
  }

  // "5 conversas, 1 lead": a comparação lida para o par (grupo de dois).
  const par = grupo.contatos.length === 2
    ? ([grupo.contatos[0]!.id, grupo.contatos[1]!.id] as [string, string])
    : null;
  const contagens = useCompararFichas(par).data?.data.contatos ?? [];
  const contagemDe = (id: string): string | null => {
    const f = contagens.find((x) => x.id === id);
    if (!f) return null;
    const partes = [f.conversas === 1 ? t("1 conversa") : `${f.conversas} ${t("conversas")}`];
    if (f.negocios > 0) partes.push(f.negocios === 1 ? t("1 lead") : `${f.negocios} ${t("leads")}`);
    return partes.join(", ");
  };

  return (
    <CartaoDoKit
      titulo={`${t("Agrupados por")}: ${grupo.motivos.map((m) => t(ROTULO_DO_MOTIVO[m])).join(", ")}`}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {grupo.contatos.map((c) => {
          const fica = c.id === principal;
          const sub = [
            c.phone_number ? telefoneLegivel(c.phone_number) : c.email,
            contagemDe(c.id),
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <label
              key={c.id}
              className={`flex cursor-pointer items-start gap-2.5 rounded-[10px] border p-3 leading-[1.5] ${
                fica
                  ? "border-cta bg-[color-mix(in_srgb,var(--color-cta)_6%,var(--color-surface))]"
                  : "border-border"
              }`}
            >
              <input
                type="radio"
                name={`principal-${grupo.chave}`}
                className="mt-[3px] accent-cta"
                checked={fica}
                onChange={() => setPrincipal(c.id)}
                aria-label={t("Manter este cadastro")}
              />
              <span className="min-w-0">
                <b className="block truncate">{rotuloDoContato(c, t)}</b>
                {sub ? <span className="block text-[13px] text-text-subtle">{sub}</span> : null}
                {fica ? (
                  <Badge variant="success">{t("Este fica")}</Badge>
                ) : (
                  <Badge className="border-transparent bg-surface-elevated text-text-muted">
                    {t("Será absorvido por quem fica")}
                  </Badge>
                )}
              </span>
            </label>
          );
        })}
      </div>

      <div className="flex">
        <Button
          className="max-lg:w-full"
          onClick={() => setConfirmando(true)}
          disabled={merge.isPending || secundarios.length === 0}
        >
          {merge.isPending ? t("Juntando…") : t("Juntar")}
        </Button>
      </div>

      <ConfirmarJuncao
        aberto={confirmando}
        onAbertoChange={setConfirmando}
        nomeDeQuemFica={nomeDeQuemFica}
        nomesAbsorvidos={nomesAbsorvidos}
        pendente={merge.isPending}
        onConfirmar={() => void juntar()}
      />
    </CartaoDoKit>
  );
}

/**
 * Um par de nome parecido: a comparação lado a lado, e, para gestor, as duas
 * saídas — juntar (mesma confirmação nomeada do grupo forte) ou dizer que não
 * são a mesma empresa.
 */
function GrupoParecido({
  grupo,
  onFundido,
  podeJuntar,
}: {
  grupo: GrupoDuplicado;
  onFundido: () => void;
  podeJuntar: boolean;
}) {
  const t = useT();
  const merge = useMergeContacts();
  const dispensar = useDispensarParecido();
  const [principal, setPrincipal] = useState(grupo.principal_sugerido);
  const [confirmando, setConfirmando] = useState(false);

  const [primeiro, segundo] = grupo.contatos;
  const idA = primeiro?.id ?? "";
  const idB = segundo?.id ?? "";
  const secundario = principal === idA ? idB : idA;
  const contatoPrincipal = grupo.contatos.find((c) => c.id === principal);
  const contatoAbsorvido = grupo.contatos.find((c) => c.id !== principal);
  const nomeDeQuemFica = contatoPrincipal ? rotuloDoContato(contatoPrincipal, t) : "";
  const nomeAbsorvido = contatoAbsorvido ? rotuloDoContato(contatoAbsorvido, t) : "";

  async function juntar() {
    setConfirmando(false);
    try {
      const res = await merge.mutateAsync({
        primary_contact_id: principal,
        secondary_contact_ids: [secundario],
      });
      avisarResultadoDaJuncao(res.data, t);
      onFundido();
    } catch {
      /* showApiError já falou no toast */
    }
  }

  async function naoSaoAMesma() {
    try {
      await dispensar.mutateAsync([idA, idB]);
      toast.success(t("Sugestão dispensada."));
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        toast.warning(t("Só gestor pode dispensar."));
      } else {
        showApiError(err);
      }
    }
  }

  return (
    <div className="grid gap-4">
      <div className="text-[13px]">
        {t("Agrupados por")}: {t(ROTULO_DO_MOTIVO.nome_parecido)}
        {primeiro && segundo ? (
          <>
            {" · "}
            <b>{rotuloDoContato(primeiro, t)}</b> {t("e")} <b>{rotuloDoContato(segundo, t)}</b>
          </>
        ) : null}
      </div>

      <ComparacaoDeFichas
        ids={[idA, idB]}
        principalId={principal}
        onEscolherPrincipal={podeJuntar ? setPrincipal : undefined}
      />

      {podeJuntar ? (
        // No celular (protótipo `mobile-novo`): os dois botões em coluna, de
        // largura toda, com "Não são a mesma empresa" em cima.
        <div className="flex flex-wrap items-center gap-2 max-lg:flex-col-reverse max-lg:items-stretch">
          <Button onClick={() => setConfirmando(true)} disabled={merge.isPending || !secundario}>
            {merge.isPending ? t("Juntando…") : t("Juntar")}
          </Button>
          <Button
            variant="ghost"
            className="max-lg:border max-lg:border-border-control max-lg:bg-surface"
            onClick={() => void naoSaoAMesma()}
            disabled={dispensar.isPending}
          >
            {t("Não são a mesma empresa")}
          </Button>
          <ConfirmarJuncao
            aberto={confirmando}
            onAbertoChange={setConfirmando}
            nomeDeQuemFica={nomeDeQuemFica}
            nomesAbsorvidos={nomeAbsorvido}
            pendente={merge.isPending}
            onConfirmar={() => void juntar()}
          />
        </div>
      ) : null}
    </div>
  );
}

export function ContatosDuplicados() {
  const t = useT();
  const q = useContactDuplicates(true);
  // Juntar e "não são a mesma empresa" são de gestor (o piso de POST /contacts/merge).
  const podeJuntar = roleAtLeast(useActiveOrg()?.role, "manager");
  const grupos = q.data?.data ?? [];
  const fortes = grupos.filter((g) => !g.motivos.includes("nome_parecido"));
  const parecidos = grupos.filter((g) => g.motivos.includes("nome_parecido"));

  return (
    <div className="flex flex-col gap-6" data-testid="contatos-duplicados">
      <CabecalhoDaPagina
        antes={<VoltarPara href="/app/contacts" rotulo={t("Contatos")} />}
        voltar={{ href: "/app/contacts", rotulo: t("Contatos") }}
        titulo={t("Contatos duplicados")}
        sub={t(
          "A mesma pessoa cadastrada duas vezes. Escolha qual cadastro fica; o outro é absorvido sem perder histórico.",
        )}
      />

      {q.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : fortes.length === 0 && parecidos.length === 0 ? (
        <Aviso>{t("Nenhum contato duplicado encontrado.")}</Aviso>
      ) : (
        <>
          {fortes.map((grupo) => (
            <GrupoDeDuplicados
              key={grupo.chave}
              grupo={grupo}
              onFundido={() => void q.refetch()}
            />
          ))}

          {parecidos.length > 0 ? (
            <CartaoDoKit
              titulo={t("Parecidos — confira")}
              subtitulo={t(
                "Fichas com nome parecido. Confira os dados lado a lado antes de juntar: pode ser só uma empresa com nome semelhante.",
              )}
              data-testid="parecidos-confira"
            >
              {parecidos.map((grupo) => (
                <GrupoParecido
                  key={grupo.chave}
                  grupo={grupo}
                  onFundido={() => void q.refetch()}
                  podeJuntar={podeJuntar}
                />
              ))}
            </CartaoDoKit>
          ) : null}
        </>
      )}

      {/*
        O teto da varredura tem VOZ. Sem esta linha, uma base grande mostraria
        os grupos da primeira leva e o silêncio leria como "acabou" — a mesma
        classe de falha de um instrumento que devolve zero quando está cego.
      */}
      {q.data?.meta?.varreu_tudo === false ? (
        <p className="text-[13px] text-text-subtle">
          {t(
            "Mostrando os duplicados entre os contatos mais antigos. Junte estes e reabra para ver os próximos.",
          )}
        </p>
      ) : null}

      {/*
        A OPÇÃO DESLIGADA TAMBÉM TEM VOZ (#4138). A seção "Parecidos — confira"
        simplesmente não vem quando a empresa não ligou a sugestão por nome — e
        quem já a viu antes procuraria o motivo. Quem lê "desligada" sabe onde
        ligar; quem lê nada conclui que a base está limpa.
      */}
      {q.data?.meta?.sugestao_por_nome === false ? (
        <p className="text-[13px] text-text-subtle" data-testid="sugestao-por-nome-desligada">
          {t(
            "A sugestão por nome está desligada. Para ver a seção \"Parecidos — confira\", ligue a opção em Configurações › Atendimento.",
          )}
        </p>
      ) : null}
    </div>
  );
}
