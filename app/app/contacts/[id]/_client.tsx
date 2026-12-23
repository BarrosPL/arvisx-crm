"use client";

import Link from "next/link";

import { ConversarDaFicha } from "@/components/contacts/ConversarDaFicha";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import { useT } from "@/hooks/i18n/useT";
import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { ShieldCheck, PencilSimple, LockOpen, AddressBook, DotsThree } from "@/lib/ui/icons";
import { Card } from "@/components/ui/card";
import { FichasDoModulo } from "@/components/modulos/FichasDoModulo";
import { ChipDeEtiqueta } from "@/components/tags/ChipDeEtiqueta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useContact } from "@/hooks/contacts/useContact";
import { useUnblockContact } from "@/hooks/contacts/useUnblockContact";
import {
  useMarkPersonalContact,
  useUnmarkPersonalContact,
} from "@/hooks/contacts/usePersonalContact";
import {
  useMarkAlwaysHumanContact,
  useUnmarkAlwaysHumanContact,
} from "@/hooks/contacts/useAlwaysHumanContact";
import { useDesfazerSemInteresse } from "@/hooks/contacts/useSemInteresse";
import { BotaoMarcarSemInteresse } from "@/components/contacts/BotaoMarcarSemInteresse";
import { recusaRegistrada } from "@/lib/lgpd/recusa-registrada";
import { lerRecusaSemInteresse } from "@/lib/lgpd/sem-interesse";
import { useHierarquiaDoAnuncio } from "@/hooks/contacts/useHierarquiaDoAnuncio";
import { useContactTagVocabulary } from "@/hooks/contacts/useContactTagVocabulary";
import { AvatarDoContato } from "@/components/contacts/AvatarDoContato";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useDefaultPipeline } from "@/hooks/pipelines/useDefaultPipeline";
import { camposDoFunil, camposPorEscopo } from "@/lib/leads/campos-do-funil";
import { canonicalTagsDoFunil } from "@/lib/contacts/etiquetas";
import { ROLE_RANK, roleAtLeast } from "@/lib/auth/types";
import { TimelineView } from "@/components/contacts/TimelineView";
import { EditContactDialog } from "@/components/contacts/EditContactDialog";
import { JuntarComOutraFicha } from "@/components/contacts/JuntarComOutraFicha";
import { CartaoDaCarteira } from "@/components/contacts/CartaoDaCarteira";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { EtiquetasDaFicha } from "./EtiquetasDaFicha";
import { CamposDaFicha } from "./CamposDaFicha";
import { LinksDaFicha } from "./LinksDaFicha";
import { UltimasComprasDaFicha } from "./UltimasComprasDaFicha";
import { AnonymizeDialog } from "@/components/contacts/AnonymizeDialog";
import { NiveisDaOrigem } from "@/components/contacts/NiveisDaOrigem";
import { PropostasDeDado } from "@/components/contacts/PropostasDeDado";
import { RoteirosDoContato } from "@/components/contacts/RoteirosDoContato";
import { nomeDoContato, rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import { ORIGEM_AGENDA_DO_CELULAR, origemDoContato } from "@/lib/leads/origem-do-contato";
import { telefoneLegivel } from "@/lib/channels/phone-variants";
import { TelefonesDaFicha, textoDoTipoDoTelefone } from "@/components/contacts/TelefonesDaFicha";
import { DocumentoDaFicha } from "@/components/contacts/DocumentoDaFicha";
import { PAIS_PADRAO, perfilDoPais } from "@/lib/legal/perfil-do-pais";
import { DialButton } from "@/components/voice/DialButton";
import { ListaDeLinks } from "@/components/contacts/ListaDeLinks";
import { AcessosMcpDoContato } from "@/components/contacts/AcessosMcpDoContato";
import { EmpresaDaProspeccao } from "@/components/crm-b2b/EmpresaDaProspeccao";
import { PessoaDoContato } from "@/components/crm-b2b/PessoaDoContato";
import { linksParaExibir } from "@/lib/leads/links-de-contato";
import { useTiposDeLink } from "@/hooks/leads/useTiposDeLink";
import { MOEDA_PADRAO } from "@/lib/money";
import { DiagnosticoDoContato } from "@/components/contacts/DiagnosticoDoContato";
import { podeEditarDiagnostico } from "@/lib/contacts/diagnostico-do-contato";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { Folha, OpcaoDaFolha } from "@/components/crm-celular/Folha";
import { useCartoesRecolhiveis } from "@/components/crm-celular/useCartoesRecolhiveis";

interface Props {
  contactId: string;
  /** Painéis de módulo de dados que declaram referência a contato. Resolvido no servidor. */
  paineisDeModulo?: { modulo: string; objeto: string }[];
  /** Módulo opcional `mcp_por_agente` ligado (doc 252). Ausente = desligado. */
  acessosMcp?: boolean;
  /** Módulo opcional `crm_b2b` ligado (doc 68, issue #3198). Ausente = desligado. */
  b2b?: boolean;
}

export function ContactDetailClient({
  contactId,
  paineisDeModulo = [],
  acessosMcp = false,
  b2b = false,
}: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const q = useContact(contactId);
  const { user, activeOrg } = useAuth();
  const clientesLigado = activeOrg?.cliente_pela_agenda === true;
  // As DEFINIÇÕES continuam no funil (`crm_pipelines.settings.fields[]`) — só o
  // VALOR mora no contato. `camposDoFunil` é o mesmo leitor que o Kanban usa.
  const pipelineQuery = useDefaultPipeline(Boolean(activeOrg));
  // As duas fontes do autocompletar de etiquetas (issue #2732). Os dois hooks
  // ficam ANTES dos early returns pelo mesmo motivo do `desbloquear` abaixo:
  // chamá-los depois mudaria a ordem dos hooks entre renderizações.
  const vocabularioDeEtiquetas = useContactTagVocabulary(activeOrg?.orgId ?? null);
  const canonicalTags = canonicalTagsDoFunil(pipelineQuery.data?.pipeline.settings ?? null);
  const [editOpen, setEditOpen] = useState(false);
  const [anonOpen, setAnonOpen] = useState(false);
  // Juntar com outra ficha (spec 31, PR A): gestor, mesmo gate da fusão. Fica
  // antes dos early returns pelo mesmo motivo dos hooks acima.
  const podeJuntar = roleAtLeast(activeOrg?.role, "manager");
  /** Qual confirmação do ⋯ do cabeçalho está aberta (uma por vez). */
  const [dialogoDaFicha, setDialogoDaFicha] = useState<
    "desbloquear" | "pessoal" | "sempre-humano" | "sem-interesse" | null
  >(null);
  const [juntarOpen, setJuntarOpen] = useState(false);
  // O desenho do celular (protótipo `mobile-novo`, `#/contatos/c1`): topo com
  // Editar e "⋯" (folha "Mais ações do contato"), foto centrada, as três ações
  // rápidas e os cartões recolhíveis. Só abaixo de `lg`.
  const celular = useTelaDeCelular();
  const [folhaMais, setFolhaMais] = useState(false);
  const corpoDaFicha = useCartoesRecolhiveis(celular && Boolean(q.data), ["visao-geral"]);
  // Desfazer o descadastro é o override da regra W-02 — só admin, e auditado.
  // O hook fica ANTES dos early returns: chamá-lo depois mudaria a ordem dos
  // hooks entre renderizações e o React reprova.
  const desbloquear = useUnblockContact(contactId);
  // Marcar/desmarcar pessoal (spec 21, etapa 15): os hooks ficam aqui pelo
  // mesmo motivo do `desbloquear` acima.
  const marcarPessoal = useMarkPersonalContact(contactId);
  const desmarcarPessoal = useUnmarkPersonalContact(contactId);
  // A marca PERMANENTE "sempre atendimento humano" (issue 2379). Os hooks
  // ficam aqui pelos MESMOS motivos dos de pessoal: ordem de hooks estável e
  // efeito que o Inbox enxerga.
  const marcarSempreHumano = useMarkAlwaysHumanContact(contactId);
  const desmarcarSempreHumano = useUnmarkAlwaysHumanContact(contactId);
  // "Não tem interesse" (decisão D3): o desfazer da aba LGPD. O marcar mora em
  // `BotaoMarcarSemInteresse`, o mesmo do painel da conversa.
  const desfazerSemInteresse = useDesfazerSemInteresse(contactId);

  /*
    Pede o nome da campanha SÓ quando há um anúncio e ainda não há nome.

    Quem chegou pelo site já trouxe os nomes na URL, e quem já foi resolvido uma
    vez tem `campaign_name` no metadata — nos dois casos, perguntar à plataforma
    gastaria cota para receber o que já está na tela. Cota é o recurso escasso
    desta conta, não latência.

    Derivado de `q.data` e não de `contact` porque hook não pode ficar depois de
    um `return` condicional — e os dois `if` de carregamento vêm logo abaixo.
  */
  const metadataDoContato = (q.data?.data.source_metadata ?? {}) as Record<string, unknown>;
  const temAnuncio =
    typeof metadataDoContato.ad_id === "string" && metadataDoContato.ad_id.trim() !== "";
  const jaTemNome = typeof metadataDoContato.campaign_name === "string";
  const origemGoogle = (metadataDoContato.ad_platform ?? q.data?.data.source) === "google_ads";
  const hierarquia = useHierarquiaDoAnuncio(contactId, !origemGoogle && temAnuncio && !jaTemNome);
  // #5128: os tipos que a organização escolheu mostrar. Hook antes dos `return`
  // condicionais (regra dos hooks) e com o catálogo inteiro como fallback.
  const tiposDeLink = useTiposDeLink();

  if (q.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div>
        <Card className="p-6 text-center text-sm text-error-fg">
          {t("Erro ao carregar contato.")}
        </Card>
      </div>
    );
  }

  const contact = q.data.data;
  // O documento do titular é o do PAÍS da organização (CPF, NIF): o rótulo da
  // linha e a máscara saem do perfil, a mesma régua do cadastro.
  const perfilDoPaisDaOrg = perfilDoPais(activeOrg?.country);
  const linksDoContato = linksParaExibir(contact.custom_fields).filter(({ tipo }) =>
    tiposDeLink.includes(tipo),
  );
  // Os campos personalizados do CONTATO (#5256): as MESMAS definições que o
  // diálogo de edição recebe (funil padrão, escopo `contato`, na ordem
  // declarada) — uma derivação só, usada pela leitura e pela edição. O valor
  // mora em `contacts.custom_fields`; a régua de formatação em
  // `lib/contacts/campos-do-contato-em-leitura`.
  const camposDoContato = camposPorEscopo(
    camposDoFunil(pipelineQuery.data?.pipeline.settings ?? null),
    "contato",
  );
  const isAdmin =
    (user.is_platform_admin && !user.support) ||
    (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin);
  // Gerente e dono marcam/desmarcam pessoal (spec 21, decisão 1, D3) — e este
  // gate fica LADO A LADO com o `isAdmin` do desbloquear, cada um com seu
  // motivo: desfazer descadastro reabre um canal que o cliente fechou (só
  // admin, LGPD); pessoal é decisão operacional (gerente pode).
  const podeMarcarPessoal =
    (user.is_platform_admin && !user.support) ||
    (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager);

  // Uma decisão, um lugar (lib/contacts/rotulo-do-contato.ts). Esta tela era
  // uma das DUAS que ignoravam o telefone: contato com número e sem nome
  // aparecia como "Sem nome" aqui e com o número no inbox.
  const displayName = rotuloParaAEquipe(contact, t);

  // A recusa de ofertas, lida do `consent` com a MESMA régua das guardas de envio
  // (`recusaRegistrada`). O botão some quando já há recusa de qualquer origem: gravar
  // outra por cima apagaria a data e a origem da primeira.
  // A forma gravada é lida pelo módulo que a grava (`lerRecusaSemInteresse`), nunca pelo
  // caminho do jsonb aqui na tela.
  const recusaDeOfertas = lerRecusaSemInteresse(contact.consent);
  const semInteresse = recusaDeOfertas !== null;
  const recusouOfertas = recusaRegistrada(contact.consent, "marketing");
  const podeMarcarSemInteresse =
    (user.is_platform_admin && !user.support) ||
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);

  // Os quatro níveis que quem opera tráfego lê. O jsonb já os recebia dos dois
  // caminhos de entrada — site e clique-para-WhatsApp — e nenhuma tela o abria.
  //
  // O que a plataforma respondeu entra COMO SE fosse metadata, e não como um
  // segundo caminho na tela: as três chaves resolvidas (`campaign_name`,
  // `adset_name`, `ad_name`) são exatamente as que `origemDoContato` já lê, no
  // degrau abaixo da UTM. Uma regra de precedência só, e ela já estava escrita.
  const origem = origemDoContato(
    !origemGoogle && hierarquia.data
      ? { ...(contact.source_metadata ?? {}), ...hierarquia.data }
      : contact.source_metadata,
    contact.source,
  );

  // Quem pode mexer na ficha pelos atalhos do cabeçalho e dos cartões (etiquetas,
  // telefones): `agent` para cima, fora do suporte só-leitura, contato não anonimizado.
  const podeEditarAFicha =
    !contact.is_anonymized &&
    user.support?.access_mode !== "support_readonly" &&
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent);

  // "Cliente desde": escondido quando nulo (é "ainda não é cliente") e com a regra
  // "Clientes pela agenda" desligada (a data está congelada).
  const clienteDesde =
    clientesLigado && contact.first_service_at
      ? format(new Date(contact.first_service_at), "dd/MM/yyyy", { locale: localeDaData })
      : null;

  // O subtítulo do protótipo: "Cidade — Bairro · cliente desde dd/mm/aaaa". Só o que
  // o cadastro tem; sem nada, a linha não aparece.
  const lugar = [contact.city, contact.district].filter(Boolean).join(" — ");
  const subtituloDoCabecalho =
    [lugar || null, clienteDesde ? `${t("cliente desde")} ${clienteDesde}` : null]
      .filter(Boolean)
      .join(" · ") || null;

  // A linha "Telefones" da Visão geral: o resumo de cada número (os detalhes e as
  // ações ficam no cartão "Telefones").
  const extrasDaFicha = contact.additional_phones ?? [];
  const resumoDoTelefone = (
    numero: string,
    tipo: string | null | undefined,
    whatsapp: string | null | undefined,
    principal: boolean,
  ) =>
    [
      telefoneLegivel(numero),
      textoDoTipoDoTelefone(tipo, t),
      whatsapp === "sim" ? "WhatsApp" : null,
      principal ? t("Principal") : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const linhasDosTelefones = [
    ...(contact.phone_number
      ? [
          resumoDoTelefone(
            contact.phone_number,
            contact.phone_type,
            contact.phone_whatsapp,
            extrasDaFicha.length > 0,
          ),
        ]
      : []),
    ...extrasDaFicha.map((extra) =>
      resumoDoTelefone(extra.phone_number, extra.type, extra.whatsapp, false),
    ),
  ];

  return (
    <div className="space-y-4">
      {contact.is_anonymized && (
        <div
          role="alert"
          className="sticky top-0 z-20 flex items-center gap-3 rounded-md border border-error-fg/30 bg-error-bg p-3 text-sm text-error-fg"
        >
          <ShieldCheck size={18} weight="duotone" aria-hidden />
          <span>
            {t("Contato anonimizado (LGPD)")}
            {contact.anonymized_at &&
              ` em ${format(new Date(contact.anonymized_at), "dd/MM/yyyy", { locale: localeDaData })}`}
            {t(" — edição bloqueada.")}
          </span>
        </div>
      )}

      {celular && (
        <>
          <Link
            href="/app/contacts"
            className="-mt-2 inline-flex h-10 w-fit items-center gap-1.5 rounded-full pr-3 text-[14px] font-semibold text-text active:bg-surface-elevated"
            data-testid="ficha-voltar"
          >
            <IconeDoMenu nome="left" className="text-text-muted" />
            {t("Contatos")}
          </Link>
          {!contact.is_anonymized && user.support?.access_mode !== "support_readonly" && (
            <AcoesDoTopo>
              <button
                type="button"
                className={CLASSE_DO_BOTAO_DO_TOPO}
                aria-label={t("Editar contato")}
                onClick={() => setEditOpen(true)}
              >
                <IconeDoMenu nome="edit" />
              </button>
              <button
                type="button"
                className={CLASSE_DO_BOTAO_DO_TOPO}
                aria-label={t("Mais ações do contato")}
                data-testid="ficha-mais-acoes"
                onClick={() => setFolhaMais(true)}
              >
                <IconeDoMenu nome="more" />
              </button>
            </AcoesDoTopo>
          )}
          <header className="flex flex-col items-center gap-1.5 text-center">
            <AvatarDoContato
              soFoto
              contactId={contact.id}
              nome={displayName}
              origem={contact.avatar_source}
              versao={contact.avatar_updated_at}
              podeEditar={false}
            />
            {/* O <h1> vai para o cabeçalho da casca; o nome grande da foto é
                só visual (o leitor de tela já ouve o <h1>). */}
            <h1 className="sr-only">{displayName}</h1>
            <p
              aria-hidden
              className="font-display text-[24px] leading-tight font-[650] tracking-[-0.02em] break-words text-text"
            >
              {displayName}
            </p>
            {subtituloDoCabecalho && (
              <p className="text-[14.5px] text-text-muted" data-testid="ficha-subtitulo">
                {subtituloDoCabecalho}
              </p>
            )}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              {contact.is_blocked && <Badge variant="error">{t("Bloqueado")}</Badge>}
              {contact.is_personal && <Badge variant="secondary">{t("Pessoal")}</Badge>}
              {contact.contact_type === "fornecedor" && (
                <Badge variant="secondary">{t("Fornecedor")}</Badge>
              )}
              {contact.ai_opt_out && <Badge variant="warning">{t("Sempre atendimento humano")}</Badge>}
              {semInteresse && <Badge variant="warning">{t("Sem interesse em ofertas")}</Badge>}
              {contact.is_anonymized && <Badge variant="destructive">{t("Anonimizado")}</Badge>}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <EtiquetasDaFicha
                contactId={contactId}
                tags={contact.tags}
                podeEditar={podeEditarAFicha}
                vocabulario={vocabularioDeEtiquetas.data}
                canonicalTags={canonicalTags}
              />
            </div>
          </header>
          {!contact.is_anonymized && user.support?.access_mode !== "support_readonly" && (
            /* As três ações rápidas do protótipo (`.qa`): Conversar, Chamar e
               Editar, cartões iguais lado a lado. São os MESMOS botões do
               computador, só com o desenho do celular. */
            <div
              className="grid auto-cols-fr grid-flow-col gap-2 [&>*]:h-[70px]! [&>*]:flex-col! [&>*]:gap-1.5! [&>*]:rounded-[14px]! [&>*]:border! [&>*]:border-border! [&>*]:bg-surface! [&>*]:px-1! [&>*]:text-[14.5px]! [&>*]:font-semibold! [&>*]:text-text! [&_svg]:m-0! [&_svg]:size-5!"
              data-testid="acoes-da-ficha"
            >
              <ConversarDaFicha
                contactId={contactId}
                telefone={contact.phone_number ?? null}
                conversaId={contact.conversa?.id ?? null}
                naoLidas={contact.conversa?.unread ?? 0}
                previa={contact.conversa?.preview ?? null}
              />
              <DialButton contactId={contactId} hasPhone={!!contact.phone_number} />
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <PencilSimple size={20} aria-hidden />
                <span>{t("Editar")}</span>
              </Button>
            </div>
          )}
          <Folha aberta={folhaMais} aoMudar={setFolhaMais} titulo={t("Mais ações do contato")}>
            {contact.is_blocked && isAdmin && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="lock" />}
                rotulo={t("Desbloquear")}
                desabilitada={desbloquear.isPending}
                aoTocar={() => {
                  setFolhaMais(false);
                  setDialogoDaFicha("desbloquear");
                }}
              />
            )}
            {!contact.is_personal && podeMarcarPessoal && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="user" />}
                rotulo={t("Marcar como pessoal")}
                testid="marcar-pessoal"
                desabilitada={marcarPessoal.isPending}
                aoTocar={() => {
                  setFolhaMais(false);
                  setDialogoDaFicha("pessoal");
                }}
              />
            )}
            {!contact.ai_opt_out && podeMarcarPessoal && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="hand" />}
                rotulo={t("Marcar como sempre humano")}
                testid="marcar-sempre-humano"
                desabilitada={marcarSempreHumano.isPending}
                aoTocar={() => {
                  setFolhaMais(false);
                  setDialogoDaFicha("sempre-humano");
                }}
              />
            )}
            {contact.ai_opt_out && podeMarcarPessoal && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="sparkle" />}
                rotulo={desmarcarSempreHumano.isPending ? t("Removendo...") : t("Remover marca de humano")}
                testid="desmarcar-sempre-humano"
                desabilitada={desmarcarSempreHumano.isPending}
                aoTocar={() => {
                  setFolhaMais(false);
                  desmarcarSempreHumano.mutate();
                }}
              />
            )}
            {contact.is_personal && podeMarcarPessoal && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="user" />}
                rotulo={desmarcarPessoal.isPending ? t("Desmarcando...") : t("Desmarcar pessoal")}
                testid="desmarcar-pessoal"
                desabilitada={desmarcarPessoal.isPending}
                aoTocar={() => {
                  setFolhaMais(false);
                  desmarcarPessoal.mutate();
                }}
              />
            )}
            {!recusouOfertas && podeMarcarSemInteresse && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="x" />}
                rotulo={t("Marcar sem interesse")}
                testid="marcar-sem-interesse"
                aoTocar={() => {
                  setFolhaMais(false);
                  setDialogoDaFicha("sem-interesse");
                }}
              />
            )}
            {roleAtLeast(activeOrg?.role, "agent") && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="mobile" />}
                rotulo={t("Salvar na agenda do celular")}
                testid="salvar-na-agenda-do-celular"
                aoTocar={() => {
                  setFolhaMais(false);
                  window.location.href = `/api/v1/contacts/${contactId}/para-a-agenda-do-celular`;
                }}
              />
            )}
            {podeJuntar && (
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="users" />}
                rotulo={t("Juntar com outra ficha")}
                testid="juntar-com-outra-ficha"
                aoTocar={() => {
                  setFolhaMais(false);
                  setJuntarOpen(true);
                }}
              />
            )}
            {isAdmin && !contact.is_anonymized && (
              <OpcaoDaFolha
                perigo
                icone={<IconeDoMenu nome="shield" />}
                rotulo={t("Anonimizar (LGPD)")}
                aoTocar={() => {
                  setFolhaMais(false);
                  setAnonOpen(true);
                }}
              />
            )}
          </Folha>
        </>
      )}
      {!celular && (
      <>
      <Link
        href="/app/contacts"
        className="inline-flex h-8 w-fit items-center gap-2 rounded-sm px-3 text-[13px] font-semibold text-text hover:bg-surface-elevated"
        data-testid="ficha-voltar"
      >
        <IconeDoMenu nome="left" className="text-text-muted" />
        {t("Contatos")}
      </Link>
      <header className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {/* `.detail-hero` do protótipo: avatar de 72px, nome, "cidade · cliente
            desde" e a fileira de selos e etiquetas com "+ Etiqueta". O nome tem
            piso de largura e a barra de ações é que cede e quebra linha. */}
        <div className="flex min-w-0 items-center gap-4 sm:min-w-40 sm:flex-1 lg:min-w-60">
          {/* Foto de perfil (migration 9663); trocar ou remover a imagem fica no
              cartão "Foto do contato". */}
          <AvatarDoContato
            soFoto
            contactId={contact.id}
            nome={displayName}
            origem={contact.avatar_source}
            versao={contact.avatar_updated_at}
            podeEditar={false}
          />
          <div className="min-w-0 flex-1">
            {/* Sem truncar: nome é dado que a tela existe pra mostrar. */}
            <h1 className="font-display text-[2rem] leading-[1.1] font-[650] tracking-[-0.025em] break-words lg:text-[2.5rem]">
              {displayName}
            </h1>
            {subtituloDoCabecalho && (
              <p className="text-text-muted" data-testid="ficha-subtitulo">
                {subtituloDoCabecalho}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {contact.is_blocked && <Badge variant="error">{t("Bloqueado")}</Badge>}
              {/* Selos lidos da COLUNA, nunca da etiqueta (critério 5): editar
                etiquetas não apaga o selo. */}
              {contact.is_personal && <Badge variant="secondary">{t("Pessoal")}</Badge>}
              {/* O TIPO DO CONTATO (issue 3005): só o fornecedor aparece; cliente é o padrão. */}
              {contact.contact_type === "fornecedor" && (
                <Badge variant="secondary">{t("Fornecedor")}</Badge>
              )}
              {/* A marca PERMANENTE (issue 2379), lida da coluna. */}
              {contact.ai_opt_out && <Badge variant="info">{t("Sempre atendimento humano")}</Badge>}
              {semInteresse && <Badge variant="warning">{t("Sem interesse em ofertas")}</Badge>}
              {contact.is_anonymized && <Badge variant="destructive">{t("Anonimizado")}</Badge>}
              <EtiquetasDaFicha
                contactId={contactId}
                tags={contact.tags}
                podeEditar={podeEditarAFicha}
                vocabulario={vocabularioDeEtiquetas.data}
                canonicalTags={canonicalTags}
              />
            </div>
          </div>
        </div>
        {!contact.is_anonymized && user.support?.access_mode !== "support_readonly" && (
          /* Fidelidade (protótipo `#/contatos/c1`): Conversar, Chamar, Editar e
             o ⋯. O resto da barra de antes mora no ⋯, com os MESMOS gates e as
             MESMAS confirmações (registrado no PLANO.md). */
          <div
            className="flex flex-wrap items-center gap-2 sm:justify-end"
            data-testid="acoes-da-ficha"
          >
            <ConversarDaFicha
              contactId={contactId}
              telefone={contact.phone_number ?? null}
              conversaId={contact.conversa?.id ?? null}
              naoLidas={contact.conversa?.unread ?? 0}
              previa={contact.conversa?.preview ?? null}
            />
            <DialButton contactId={contactId} hasPhone={!!contact.phone_number} />
            <Button variant="outline" onClick={() => setEditOpen(true)} className="shrink-0">
              <PencilSimple size={16} weight="bold" aria-hidden />
              <span>{t("Editar")}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("Mais ações do contato")}
                  data-testid="ficha-mais-acoes"
                >
                  <DotsThree size={20} weight="bold" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {/* O caminho de volta do descadastro (regra W-02): só ADMIN, com confirmação. */}
                {contact.is_blocked && isAdmin && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    disabled={desbloquear.isPending}
                    onSelect={() => setDialogoDaFicha("desbloquear")}
                  >
                    <LockOpen size={16} weight="bold" aria-hidden />
                    {t("Desbloquear")}
                  </DropdownMenuItem>
                )}
                {/* PESSOAL (spec 21, etapa 15): marcar confirma; desmarcar é direto. */}
                {!contact.is_personal && podeMarcarPessoal && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="marcar-pessoal"
                    disabled={marcarPessoal.isPending}
                    onSelect={() => setDialogoDaFicha("pessoal")}
                  >
                    {t("Marcar como pessoal")}
                  </DropdownMenuItem>
                )}
                {contact.is_personal && podeMarcarPessoal && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="desmarcar-pessoal"
                    disabled={desmarcarPessoal.isPending}
                    onSelect={() => desmarcarPessoal.mutate()}
                  >
                    {desmarcarPessoal.isPending ? t("Desmarcando...") : t("Desmarcar pessoal")}
                  </DropdownMenuItem>
                )}
                {/* SEMPRE ATENDIMENTO HUMANO (issue 2379): marcar confirma; remover é direto. */}
                {!contact.ai_opt_out && podeMarcarPessoal && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="marcar-sempre-humano"
                    disabled={marcarSempreHumano.isPending}
                    onSelect={() => setDialogoDaFicha("sempre-humano")}
                  >
                    {t("Marcar como sempre humano")}
                  </DropdownMenuItem>
                )}
                {contact.ai_opt_out && podeMarcarPessoal && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="desmarcar-sempre-humano"
                    disabled={desmarcarSempreHumano.isPending}
                    onSelect={() => desmarcarSempreHumano.mutate()}
                  >
                    {desmarcarSempreHumano.isPending
                      ? t("Removendo...")
                      : t("Remover marca de humano")}
                  </DropdownMenuItem>
                )}
                {/* SEM INTERESSE (decisão D3): confirma antes, porque só um administrador desfaz (seção LGPD). */}
                {!recusouOfertas && podeMarcarSemInteresse && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="marcar-sem-interesse"
                    onSelect={() => setDialogoDaFicha("sem-interesse")}
                  >
                    {t("Marcar sem interesse")}
                  </DropdownMenuItem>
                )}
                {podeJuntar && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="juntar-com-outra-ficha"
                    onSelect={() => setJuntarOpen(true)}
                  >
                    {t("Juntar com outra ficha")}
                  </DropdownMenuItem>
                )}
                {/* A saída para a agenda do aparelho (#5011): a rota devolve o vCard
                    com o nome do CRM; `agent+` é o piso (a rota recusa abaixo). */}
                {roleAtLeast(activeOrg?.role, "agent") && (
                  <DropdownMenuItem
                    className="min-h-11 lg:min-h-0"
                    data-testid="salvar-na-agenda-do-celular"
                    onSelect={() => {
                      window.location.href = `/api/v1/contacts/${contactId}/para-a-agenda-do-celular`;
                    }}
                  >
                    <AddressBook size={16} weight="bold" aria-hidden />
                    {t("Salvar na agenda do celular")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </header>
      </>
      )}
      {contact.is_blocked && isAdmin && (
        <AlertDialog
          open={dialogoDaFicha === "desbloquear"}
          onOpenChange={(v) => !v && setDialogoDaFicha(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("Desbloquear este contato?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t(
                  "Este contato pediu para não receber mais mensagens. Desbloquear volta a permitir campanhas, follow-ups e respostas da IA para ele, e a ação fica registrada na auditoria em seu nome.",
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
              <AlertDialogAction onClick={() => desbloquear.mutate()}>
                {t("Desbloquear")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {!contact.is_personal && podeMarcarPessoal && (
        <AlertDialog
          open={dialogoDaFicha === "pessoal"}
          onOpenChange={(v) => !v && setDialogoDaFicha(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("Marcar este contato como pessoal?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t(
                  "O contato sai da operação: conversas fecham, IA, follow-ups, campanha e envios param. O histórico continua no banco e volta à vista ao desmarcar; follow-ups e campanhas cancelados não voltam.",
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
              <AlertDialogAction onClick={() => marcarPessoal.mutate()}>
                {t("Marcar como pessoal")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {!contact.ai_opt_out && podeMarcarPessoal && (
        <AlertDialog
          open={dialogoDaFicha === "sempre-humano"}
          onOpenChange={(v) => !v && setDialogoDaFicha(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("Marcar este contato como sempre humano?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t(
                  "A IA deixa de responder este contato para sempre: a devolução automática e o botão de devolver ao automático passam a recusar, e a marca só sai por aqui. A conversa atual continua com a equipe.",
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
              <AlertDialogAction onClick={() => marcarSempreHumano.mutate()}>
                {t("Marcar como sempre humano")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {!recusouOfertas && podeMarcarSemInteresse && (
        <BotaoMarcarSemInteresse
          contactId={contactId}
          aberto={dialogoDaFicha === "sem-interesse"}
          onAbertoChange={(v) => !v && setDialogoDaFicha(null)}
        />
      )}

      {/* Fidelidade (protótipo `#/contatos/c1`): a faixa "Abrir conversa no
          Inbox" saiu do topo — o "Conversar" do cabeçalho abre a mesma conversa
          e traz o número de sem-ler e a última mensagem (PLANO.md, desvios). */}

      {/* As duas colunas da ficha (`.split-2--wide`). À esquerda o que diz QUEM
          É; à direita a carteira, a origem, as compras e os painéis. */}
      <div ref={corpoDaFicha} className="grid gap-4">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          <CartaoDoKit titulo={t("Visão geral")} data-testid="visao-geral">
            <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))] gap-x-5 gap-y-2.5 leading-[1.5]">
              <Par rotulo={t("Nome")}>{contact.name ?? "—"}</Par>
              {contact.address_book_name && (
                <Par
                  rotulo={t("Nome na agenda do celular")}
                  nota={t("Só a equipe vê. Para usar em mensagens, copie para o nome.")}
                >
                  {/* Só a equipe vê: nenhuma mensagem usa este nome (PR #2439). */}
                  {contact.address_book_name}
                </Par>
              )}
              {contact.display_name && contact.display_name !== contact.name && (
                <Par rotulo={`${t("Nome")} · WhatsApp`}>{contact.display_name}</Par>
              )}
              <Par rotulo={t("Telefones")}>
                {linhasDosTelefones.length === 0
                  ? "—"
                  : linhasDosTelefones.map((linha, i) => (
                      <span key={i} className="block">
                        {linha}
                      </span>
                    ))}
              </Par>
              <Par rotulo={t("E-mail")}>{contact.email ?? "—"}</Par>
              {(contact.zip_code || contact.street || contact.city || contact.state) && (
                <Par rotulo={t("Endereço")}>
                  {[
                    contact.street,
                    contact.number,
                    contact.complement,
                    contact.district,
                    contact.city,
                    contact.state,
                    contact.zip_code,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </Par>
              )}
              <Par rotulo={t("Tipo")}>
                {contact.contact_type === "fornecedor" ? t("Fornecedor") : t("Cliente")}
              </Par>
              {/*
                A data gravada pelo "Editar contato" (e pela proposta aprovada) —
                é ela que o cron `contact-birthdays` lê. A string vira `dd/MM/yyyy`
                PELOS PEDAÇOS: `new Date("1990-09-14")` nasce à meia-noite em UTC
                e o fuso da tela devolveria o aniversário de ontem.
              */}
              <Par rotulo={t("Data de nascimento")}>
                {contact.birthdate ? contact.birthdate.split("-").reverse().join("/") : "—"}
              </Par>
              {/*
                O documento do titular (CPF no Brasil). O número não vem no
                payload — "Mostrar" pede ao servidor, que confere papel (gerente
                ou acima) e audita a leitura.
              */}
              <DocumentoDaFicha
                contatoId={contact.id}
                temDocumento={contact.cpf_available}
                rotulo={perfilDoPaisDaOrg.documento.rotulo}
                podeVer={Boolean(activeOrg && roleAtLeast(activeOrg.role, "manager"))}
                mascararComoCpf={perfilDoPaisDaOrg.codigo === PAIS_PADRAO}
              />
              {linksDoContato.length > 0 && (
                <Par rotulo={t("Links")}>
                  <ListaDeLinks links={linksDoContato} porExtenso />
                </Par>
              )}
              <Par rotulo={t("Tags")}>
                {contact.tags.length === 0 ? (
                  "—"
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {contact.tags.map((tag) => (
                      <ChipDeEtiqueta key={tag} tag={tag} />
                    ))}
                  </span>
                )}
              </Par>
            </dl>
          </CartaoDoKit>
          {/* O único conteúdo desta tela que PEDE uma ação: logo abaixo da Visão
              geral. Some sozinho quando não há nada aguardando. */}
          {!contact.is_anonymized && user.support?.access_mode !== "support_readonly" && (
            <PropostasDeDado
              contactId={contactId}
              podeDecidir={Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent)}
              aoDecidir={() => void q.refetch()}
            />
          )}
          {/*
            OS CAMPOS PERSONALIZADOS, EM LEITURA (#5256): um campo por linha, na
            ordem do funil; vazio não aparece e sem nenhum preenchido a seção some.
            Sem campo criado, quem pode criar vê onde (#4744).
          */}
          {/*
            Fidelidade (22/12/2026): editáveis no próprio cartão, como no
            protótipo, com a MESMA gravação do "Editar contato" (que continua).
            Quem só lê vê a leitura de #5256; sem campo criado, o administrador
            vê onde criar (#4744).
          */}
          <CamposDaFicha
            key={`campos-${contact.updated_at}`}
            contato={contact}
            campos={camposDoContato}
            moeda={activeOrg?.currency ?? MOEDA_PADRAO}
            podeEditar={podeEditarAFicha}
            nomeDoFunilParaCriar={
              roleAtLeast(activeOrg?.role, "admin") && pipelineQuery.data?.pipeline
                ? pipelineQuery.data.pipeline.name
                : null
            }
          />
          <RoteirosDoContato contactId={contactId} />
          <CartaoDoKit titulo={t("Linha do tempo")}>
            <TimelineView contactId={contactId} />
          </CartaoDoKit>
        </div>
        <div className="grid min-w-0 content-start gap-4">
          {/* CARTEIRA DO CLIENTE (#2591): só de `agent` para cima (piso do GET). */}
          {activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent && (
            <CartaoDaCarteira contactId={contactId} doKit />
          )}
          {/* Módulo "Empresas e pessoas" (issue #3198): desligado, nada é montado. */}
          {b2b && !contact.is_anonymized && (
            <>
              <EmpresaDaProspeccao
                contactId={contactId}
                podeCriar={Boolean(
                  (user.is_platform_admin && !user.support) ||
                  (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent),
                )}
              />
              <PessoaDoContato
                contactId={contactId}
                podeEditar={Boolean(
                  (user.is_platform_admin && !user.support) ||
                  (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent),
                )}
                podeCriarPessoa={Boolean(
                  (user.is_platform_admin && !user.support) ||
                  (activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent),
                )}
                nomeSugerido={nomeDoContato(contact) ?? ""}
              />
            </>
          )}
          {/*
            A ORIGEM (cartão do protótipo): sai do `source_metadata` quando ele
            tem algo melhor a dizer e cai na coluna `source` quando não tem; os
            níveis do anúncio vêm da mesma régua (`origemDoContato`).
          */}
          <CartaoDoKit titulo={t("Origem")} data-testid="origem-do-contato">
            <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))] gap-x-5 gap-y-2.5 leading-[1.5]">
              <Par rotulo={t("Veio por")}>
                {origem.origem === ORIGEM_AGENDA_DO_CELULAR ? t("Agenda do celular") : origem.origem}
              </Par>
              <NiveisDaOrigem origem={origem} doKit />
              <Par rotulo={t("Última atividade")}>
                {contact.last_activity_at
                  ? format(new Date(contact.last_activity_at), "dd/MM/yyyy HH:mm", {
                      locale: localeDaData,
                    })
                  : "—"}
              </Par>
              <Par rotulo={t("Criado em")}>
                {format(new Date(contact.created_at), "dd/MM/yyyy", { locale: localeDaData })}
              </Par>
            </dl>
            {origem.inferidaPorHorario && (
              <p className="text-[13px] text-text-subtle">
                {t(
                  "Provável: deduzida pelo horário do clique. A mensagem chegou sem o código do link.",
                )}
              </p>
            )}
            {(contact.address_book_name || clienteDesde) && (
              <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))] gap-x-5 gap-y-2.5 leading-[1.5]">
                {contact.address_book_name && (
                  <Par rotulo={t("Agenda do celular")}>
                    {t("Salvo como")} “{contact.address_book_name}”
                  </Par>
                )}
                {/*
                  Escondido quando nulo: aqui a ausência é "ainda não é cliente",
                  e com a regra "Clientes pela agenda" desligada a data está congelada.
                */}
                {clienteDesde && <Par rotulo={t("Cliente desde")}>{clienteDesde}</Par>}
              </dl>
            )}
          </CartaoDoKit>
          {/* AS ÚLTIMAS COMPRAS (issue #3179): o MESMO dado do painel do Inbox. */}
          {!contact.is_anonymized && <UltimasComprasDaFicha contactId={contactId} />}
          {/* Acessos OAuth do contato a servidores MCP externos (9095): só administrador. */}
          {isAdmin && acessosMcp && <AcessosMcpDoContato contactId={contactId} />}
          {/*
            O que os módulos de dados instalados guardam sobre esta pessoa. Vazio
            quando não há módulo com ficha de contato.
          */}
          {paineisDeModulo.map((painel) => (
            <FichasDoModulo
              key={`${painel.modulo}:${painel.objeto}`}
              modulo={painel.modulo}
              objeto={painel.objeto}
              contatoId={contactId}
            />
          ))}
        </div>
      </div>

      {/* A segunda fileira do protótipo (`.ct-extra`): telefones, links e
          diagnóstico à esquerda; foto e LGPD à direita. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          {/* Os telefones da ficha (Spec 31): `agent` ou acima edita. */}
          <TelefonesDaFicha
            contato={contact}
            podeEditar={Boolean(
              activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.agent && podeEditarAFicha,
            )}
          />
          <LinksDaFicha
            key={`links-${contact.updated_at}`}
            contato={contact}
            podeEditar={podeEditarDiagnostico(contact, user, activeOrg?.role)}
          />
          {/* Os dados da EMPRESA que a prospecção usa, lidos e gravados só pelo
              esquema central (lib/contacts/diagnostico-do-contato.ts). */}
          <DiagnosticoDoContato
            key={contact.updated_at}
            contato={contact}
            usuarioId={user.id}
            podeEditar={podeEditarDiagnostico(contact, user, activeOrg?.role)}
          />
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <CartaoDoKit titulo={t("Foto do contato")}>
            <AvatarDoContato
              contactId={contact.id}
              nome={displayName}
              origem={contact.avatar_source}
              versao={contact.avatar_updated_at}
              podeEditar={
                !contact.is_anonymized && user.support?.access_mode !== "support_readonly"
              }
              onMudou={() => void q.refetch()}
            />
          </CartaoDoKit>
          {/* Era a aba "LGPD" (só administrador): a recusa de ofertas e o direito
              ao esquecimento. */}
          {isAdmin && (
            <div className="grid gap-4" data-testid="ficha-lgpd">
              {semInteresse && (
                <Card className="space-y-4 p-5" data-testid="recusa-de-ofertas">
                  <div>
                    <h2 className="text-base font-semibold">{t("Recusa de ofertas")}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {/* Sem data legível (`declinedAt: null`), a frase perde o "em" e a vírgula:
                        "Recusa registrada pela equipe.", nunca "Recusa registrada em, pela equipe." */}
                      {recusaDeOfertas?.declinedAt
                        ? `${t("Recusa registrada em")} ${format(new Date(recusaDeOfertas.declinedAt), "dd/MM/yyyy", { locale: localeDaData })}, `
                        : `${t("Recusa registrada")} `}
                      {recusaDeOfertas?.origem === "conversa_de_prospeccao"
                        ? t("na conversa da prospecção")
                        : t("pela equipe")}
                      {". "}
                      {t(
                        "Este contato disse que não tem interesse e não entra em prospecção nem em campanhas.",
                      )}
                    </p>
                  </div>
                  {/* Só administrador desfaz (a rota cobra `requireRole("admin")`): a aba
                    LGPD inteira já só aparece para `isAdmin`. */}
                  {!contact.is_anonymized && user.support?.access_mode !== "support_readonly" && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="outline"
                          disabled={desfazerSemInteresse.isPending}
                          data-testid="desfazer-sem-interesse"
                        >
                          {t("Desfazer recusa")}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t("Desfazer a recusa de ofertas?")}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {t(
                              "O contato volta a poder entrar em prospecção e campanhas. O que a recusa encerrou não volta: os negócios que ela levou para Perdido continuam lá e o follow-up não recomeça. A ação fica registrada na auditoria em seu nome.",
                            )}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => desfazerSemInteresse.mutate()}>
                            {t("Desfazer recusa")}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </Card>
              )}
              <CartaoDoKit titulo={t("Direito ao esquecimento (LGPD)")}>
                <p className="-mt-1 text-sm">
                  {t(
                    "A anonimização é irreversível. Use somente após confirmação formal do titular ou ordem judicial.",
                  )}
                </p>
                {contact.is_anonymized ? (
                  <p className="text-sm text-text-subtle">
                    {t("Este contato já foi anonimizado")}
                    {contact.anonymized_at &&
                      ` em ${format(new Date(contact.anonymized_at), "dd/MM/yyyy HH:mm", { locale: localeDaData })}`}
                    .
                  </p>
                ) : (
                  <div>
                    <Button variant="destructive" size="sm" onClick={() => setAnonOpen(true)}>
                      <ShieldCheck size={16} weight="bold" aria-hidden />
                      {t("Anonimizar contato")}
                    </Button>
                  </div>
                )}
              </CartaoDoKit>
            </div>
          )}
        </div>
      </div>

      </div>

      <EditContactDialog
        contact={contact}
        open={editOpen}
        onOpenChange={setEditOpen}
        customFieldDefs={camposDoContato}
        funilDosCampos={pipelineQuery.data?.pipeline ?? null}
        vocabulario={vocabularioDeEtiquetas.data}
        canonicalTags={canonicalTags}
      />
      <AnonymizeDialog contactId={contactId} open={anonOpen} onOpenChange={setAnonOpen} />
      {podeJuntar && (
        <JuntarComOutraFicha
          contatoAtual={contact}
          open={juntarOpen}
          onOpenChange={setJuntarOpen}
        />
      )}
    </div>
  );
}

/** Um par do `K.kv` do protótipo (`dl.dl`): rótulo 12px 600 em ink-3, valor 14px. */
function Par({
  rotulo,
  nota,
  children,
}: {
  rotulo: string;
  nota?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-semibold text-text-subtle">{rotulo}</dt>
      <dd className="mt-0.5 text-sm [overflow-wrap:anywhere]">{children}</dd>
      {nota && <p className="mt-0.5 text-[13px] text-text-subtle">{nota}</p>}
    </div>
  );
}
