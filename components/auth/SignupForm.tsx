"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";

import { useT } from "@/hooks/i18n/useT";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";
import { fusoDoNavegador } from "@/lib/tempo/fuso-do-navegador";
import {
  signupSchema,
  signupComConviteSchema,
  SENHA_LONGA_DEMAIS,
  type SignupInput,
  type SignupComConviteInput,
} from "@/lib/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUp } from "@/app/actions/auth/signUp";
import { EnvelopeSimple, Eye, EyeSlash } from "@/lib/ui/icons";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { AvisoSemResposta, useEnvioComTeto } from "@/components/auth/teto-da-espera";
import type { PlanoDoCadastro } from "@/lib/cobranca/cadastro";
import { formatCents } from "@/lib/money";
import { usePlanoEscolhido } from "@/components/auth/EscolhaDoPlano";
import type { NegocioDoCadastro } from "@/lib/onboarding/negocio-do-cadastro";

/**
 * Convite em curso: a conta está sendo criada para ACEITAR um convite, não para
 * abrir uma empresa. Muda duas coisas na tela — some o campo "Nome da empresa"
 * (a empresa já existe; pedir seria mandar a pessoa batizar a organização de
 * outra gente) e o e-mail fica travado no do convite.
 */
/**
 * As opções de "Qual é o seu negócio?" (protótipo de entrada, 22/12/2026). Os ids
 * são os segmentos dos Modelos prontos (PR #102); "outro" é quem não tem modelo.
 */
const NEGOCIOS: readonly { id: NegocioDoCadastro; rotulo: string }[] = [
  { id: "imigracao", rotulo: "Imigração e vistos" },
  { id: "estetica", rotulo: "Clínica de estética" },
  { id: "imobiliaria", rotulo: "Imobiliária" },
  { id: "advocacia", rotulo: "Advocacia" },
  { id: "outro", rotulo: "Outro" },
];
type IdDoNegocio = NegocioDoCadastro;

export interface ConviteDoSignup {
  token: string;
  email: string;
}

export function SignupForm({
  convite,
  planos = [],
  planoInicial,
  diasDeTesteGratis = null,
  indicacao,
}: {
  convite?: ConviteDoSignup;
  planos?: readonly PlanoDoCadastro[];
  /** O plano padrão quando ele é oferecido — "sem mexer, vale o padrão" —, senão o primeiro. */
  planoInicial?: string;
  /**
   * Plano de entrada (o "Teste", padrão e não oferecido): sem seletor, a empresa
   * nasce nele. A tela diz quantos dias de teste grátis vêm e onde se escolhe o
   * plano depois. `null` = nada a dizer (há seletor, ou não há teste).
   */
  diasDeTesteGratis?: number | null;
  /**
   * O código do link de indicação (`?indica=`) que trouxe esta pessoa. Vai até
   * a action, que o leva no `user_metadata` até o provisionamento — é lá que a
   * empresa nova nasce ligada a quem indicou (`lib/cobranca/indicacao.ts`).
   */
  indicacao?: string;
}) {
  const t = useT();
  const idioma = useIdioma();
  const router = useRouter();
  // Cadastro em dois passos (`EscolhaDoPlano`): o plano já foi escolhido no passo
  // anterior. Fora dele é `null` e o formulário segue com o seletor de sempre.
  const escolhido = usePlanoEscolhido();
  const { pendente: isPending, semResposta, enviar } = useEnvioComTeto();
  const [serverError, setServerError] = useState<string | null>(null);
  const [contaExistente, setContaExistente] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [negocio, setNegocio] = useState<IdDoNegocio | null>(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SignupInput & { full_name: string }>({
    // O formulário tem UM tipo e DOIS contratos, e agora os dois contratos têm
    // um campo que o outro não tem: `org_name` só no caminho de quem abre
    // empresa, `full_name` só no de quem foi convidado. O resolver troca; o
    // tipo do form é a união larga dos dois, e cada campo só é renderizado —
    // e só é enviado — no modo a que pertence. O `as unknown as` existe porque
    // os dois contratos deixaram de se sobrepor o bastante para o TypeScript
    // aceitar a conversão direta.
    resolver: (convite
      ? zodResolver(signupComConviteSchema)
      : zodResolver(signupSchema)) as unknown as Resolver<SignupInput & { full_name: string }>,
    defaultValues: {
      full_name: "",
      org_name: "",
      cobranca_plan_id: escolhido?.plano.id ?? planoInicial,
      email: convite?.email ?? "",
      password: "",
      password_confirm: "",
      // Começa desmarcada de propósito: o aceite é um ato, não um padrão. O
      // schema exige `true`, então a pessoa nunca envia sem ter marcado.
      aceite_termos: false as unknown as true,
    },
  });
  const password = useWatch({ control, name: "password" });
  const planoSelecionadoId = useWatch({ control, name: "cobranca_plan_id" });
  const planoSelecionado = planos.find((plano) => plano.id === planoSelecionadoId);

  const onSubmit = (values: SignupInput & { full_name: string }) => {
    setServerError(null);
    // No modo convite o e-mail do formulário é readonly, e readonly no
    // cliente não vale nada: quem confere de novo é o servidor.
    const entrada: SignupInput | SignupComConviteInput = convite
      ? {
          full_name: values.full_name,
          email: convite.email,
          password: values.password,
          password_confirm: values.password_confirm,
        }
      : {
          ...values,
          aceite_termos: values.aceite_termos,
          continuar_pagamento: planoSelecionado?.trial_dias === 0,
          // Opcional: sem resposta, o passo do onboarding pergunta (uma vez só).
          ...(negocio ? { negocio } : {}),
        };
    // O idioma desta tela e o fuso do navegador: a empresa nasce com eles
    // quando o e-mail for confirmado (`lib/auth/perfil-da-empresa-nova.ts`).
    void enviar(
      () => signUp(entrada, convite?.token, { idioma, fuso: fusoDoNavegador() }, indicacao),
      (res) => {
        if (res.ok) {
          /**
           * ⚠️ O PROVEDOR JÁ DEIXOU A PESSOA ENTRAR — não existe e-mail para ela
           * esperar. Acontece quando "Confirm email" está desligado no provedor
           * de auth, que é uma escolha do operador da instalação e não um defeito
           * dele; o defeito é a tela abaixo, que manda "abra o e-mail e clique no
           * link" para quem já está autenticado. Sem este desvio a pessoa fica
           * parada nessa instrução para sempre: logada, sem organização, e sem
           * motivo nenhum para descobrir sozinha que a saída existe em
           * `/get-started`. Medido com um cliente real travado — achado de
           * @KIRAzinx566.
           *
           * O destino separa as duas naturezas de cadastro, com o dado que esta
           * tela já tem em mãos: quem veio de um convite vai ACEITAR o convite
           * (dar organização própria a essa pessoa é o erro que
           * `decidirConviteDoSignup` existe para evitar); quem se cadastrou por
           * conta própria vai à recuperação, que é o caminho auditado e com teto
           * de tentativas — e não uma segunda porta de provisionamento.
           */
          if (res.sessao_ativa) {
            router.replace(convite ? `/team/accept-invite/${convite.token}` : "/get-started");
            return;
          }
          setSentTo(values.email);
          return;
        }
        if (res.error === "rate_limited") {
          setServerError(t("Muitas tentativas. Aguarde alguns minutos."));
        } else if (res.error === "validation_error") {
          // As recusas do plano e da senha dizem o que corrigir: "confira os campos" não diz.
          const recusaDoPlano = (res.details?.cobranca_plan_id as string[] | undefined)?.[0];
          const recusaDaSenha = (res.details?.password as string[] | undefined)?.[0];
          setServerError(
            recusaDoPlano === "plano_indisponivel"
              ? t("Esse plano não está mais disponível. Recarregue a página e escolha outro.")
              : recusaDoPlano === "plano_obrigatorio"
                ? t("Não foi possível carregar os planos agora. Recarregue a página e escolha um plano.")
                : recusaDaSenha ?? t("Dados inválidos. Confira os campos."),
          );
        } else if (res.error === "conta_ja_existe" && convite) {
          // Ramo próprio porque o `else` mandava "Tente novamente" — e tentar de
          // novo nunca funciona quando a conta já existe. Em vez da mensagem,
          // a SAÍDA: entrar levando o convite pendurado, para cair no aceite e
          // não na tela inicial (que, para quem foi revogado, é a tela de acesso
          // revogado, com um botão Sair e mais nada).
          setContaExistente(true);
        } else if (res.error === "password_too_long") {
          // O GoTrue recusou por tamanho depois do schema (defesa em
          // profundidade): a frase é a mesma do erro de campo, em vez do
          // "Tente novamente" que nunca ia funcionar.
          setServerError(t(SENHA_LONGA_DEMAIS));
        } else if (res.error === "somente_convite") {
          // Ramo próprio porque o `else` diria "Tente novamente", e aqui tentar
          // de novo nunca vai funcionar — é política, não falha transitória.
          setServerError(
            t(
              "No momento, as contas são criadas apenas por convite. Se você foi convidado, abra o link do convite que chegou no seu e-mail.",
            ),
          );
        } else if (res.error === "email_indisponivel") {
          // Sem "Tente novamente": o e-mail de confirmação não sai enquanto a
          // instalação não tiver e-mail configurado, e só quem administra resolve.
          setServerError(
            t(
              convite
                ? "Não conseguimos enviar o e-mail de confirmação, porque o envio de e-mails desta instalação não está configurado. Tentar de novo não resolve: avise quem convidou você."
                : "Não conseguimos enviar o e-mail de confirmação, porque o envio de e-mails desta instalação não está configurado. Tentar de novo não resolve: avise quem administra o sistema.",
            ),
          );
        } else {
          setServerError(t("Não foi possível criar a conta. Tente novamente."));
        }
      },
    );
  };

  if (contaExistente && convite) {
    const destino = `/login?next=${encodeURIComponent(`/team/accept-invite/${convite.token}`)}`;
    return (
      <div
        className="grid gap-2 rounded-[10px] border border-border bg-surface-elevated px-[18px] py-5"
        role="status"
      >
        <p className="text-sm font-semibold">{t("Você já tem uma conta com este e-mail")}</p>
        <p className="text-[13px] text-muted-foreground">
          {t("Entre com ela para aceitar o convite — não é preciso criar outra.")}
        </p>
        <Button asChild className="mt-2 w-full">
          <Link href={destino}>{t("Entrar e aceitar o convite")}</Link>
        </Button>
      </div>
    );
  }

  if (sentTo) {
    return (
      <div
        className="grid gap-2 rounded-[10px] border border-border bg-surface-elevated px-[18px] py-5"
        role="status"
      >
        <span
          aria-hidden
          className="mb-1 grid h-[52px] w-[52px] place-items-center rounded-full bg-ouro-fundo text-ouro-texto"
        >
          <EnvelopeSimple size={28} />
        </span>
        <p className="text-sm font-semibold">{t("Confirme seu e-mail")}</p>
        <p className="text-[13px] text-muted-foreground">
          {t("Enviamos um link de confirmação para")} <strong>{sentTo}</strong>.{" "}
          {t("Abra o e-mail e clique no link para ativar sua conta.")}
          {!convite && planoSelecionado?.trial_dias === 0 && (
            <>
              {" "}
              {t("Seu plano está preservado. Depois da confirmação, continue para o pagamento.")}
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {/*
        Só no modo CONVITE. Quem abre a própria empresa dá o nome no onboarding;
        quem é convidado pula o onboarding e ficava sem nome para sempre —
        aparecendo como um pedaço do identificador interno em toda tela que o
        nomeia (medido no diálogo de transferir conversa, em produção).
      */}
      {convite && (
        <div className="space-y-2">
          <Label htmlFor="full_name">{t("Seu nome")}</Label>
          <Input
            id="full_name"
            type="text"
            autoComplete="name"
            autoFocus
            aria-invalid={errors.full_name ? true : undefined}
            {...register("full_name")}
          />
          {errors.full_name && (
            <p className="text-xs text-destructive">{t(errors.full_name.message ?? "")}</p>
          )}
        </div>
      )}
      {!convite && (
        <div className="space-y-2">
          <Label htmlFor="org_name">{t("Nome da empresa")}</Label>
          <Input
            id="org_name"
            type="text"
            autoComplete="organization"
            autoFocus
            aria-invalid={errors.org_name ? true : undefined}
            {...register("org_name")}
          />
          {errors.org_name && (
            <p className="text-xs text-destructive">{t(errors.org_name.message ?? "")}</p>
          )}
        </div>
      )}
      {/*
        "Qual é o seu negócio?" — MUDANÇA APROVADA pelo Lucas (22/12/2026), logo
        depois do nome da empresa, no protótipo de entrada (direção D). A resposta
        vai sugerir o Modelo pronto nos primeiros passos, que é a frente do PR #102
        (os ids são os segmentos dele: imigracao, estetica, imobiliaria, advocacia).
        A escolha vai no `signUp` (campo opcional `negocio` do `signupSchema`),
        fica no `user_metadata` e o passo "Qual é o seu negócio?" dos Primeiros
        passos a lê para não perguntar de novo (`lib/onboarding/negocio-do-cadastro.ts`).
        Opcional de propósito: não trava o cadastro.
        Não aparece no cadastro por convite (a empresa já existe).
      */}
      {!convite && (
        <fieldset className="grid min-w-0 gap-2 border-0 p-0" data-campo="negocio">
          <legend className="mb-2 p-0 text-sm font-medium">{t("Qual é o seu negócio?")}</legend>
          <div className="flex flex-wrap gap-2">
            {NEGOCIOS.map((opcao) => (
              <label key={opcao.id} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="negocio"
                  value={opcao.id}
                  checked={negocio === opcao.id}
                  onChange={() => setNegocio(opcao.id)}
                  className="peer absolute inset-0 m-0 cursor-pointer opacity-0"
                />
                <span className="inline-flex h-[34px] items-center rounded-full border border-border-control bg-surface px-3.5 text-[13px] whitespace-nowrap text-muted-foreground peer-checked:border-brand peer-checked:bg-ouro-fundo peer-checked:font-medium peer-checked:text-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-500">
                  {t(opcao.rotulo)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!convite && planos.length === 0 && diasDeTesteGratis !== null && diasDeTesteGratis > 0 && (
        <p
          className="rounded-md border border-border bg-surface-elevated px-3 py-2.5 text-sm text-muted-foreground"
          data-testid="teste-gratis-do-cadastro"
        >
          {t(
            "Você começa com {n} dias de teste grátis. O plano você escolhe depois, em Plano e cobrança.",
          ).replace("{n}", String(diasDeTesteGratis))}
        </p>
      )}
      {!convite && escolhido && (
        <div
          data-testid="plano-escolhido"
          className="flex items-start justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2.5 text-sm"
        >
          {/* O valor vai no formulário pelo `defaultValues`: o campo é só registrado. */}
          <input type="hidden" {...register("cobranca_plan_id")} />
          <p>
            <span className="font-semibold">
              {t("Plano")} {escolhido.plano.nome}
            </span>
            {" · "}
            {escolhido.plano.trial_dias > 0
              ? t("{n} dias de teste. Se gostar, a assinatura é {preco} por {periodo}.")
                  .replace("{n}", String(escolhido.plano.trial_dias))
                  .replace(
                    "{preco}",
                    formatCents(escolhido.plano.preco_cents, escolhido.plano.moeda),
                  )
                  .replace("{periodo}", escolhido.plano.intervalo === "ano" ? t("ano") : t("mês"))
              : `${formatCents(escolhido.plano.preco_cents, escolhido.plano.moeda)} / ${escolhido.plano.intervalo === "ano" ? t("ano") : t("mês")}`}
          </p>
          <button
            type="button"
            onClick={escolhido.trocar}
            className="shrink-0 font-medium underline underline-offset-4"
          >
            {t("Trocar")}
          </button>
        </div>
      )}
      {!convite && !escolhido && planos.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="cobranca_plan_id">{t("Plano")}</Label>
          <select
            id="cobranca_plan_id"
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            {...register("cobranca_plan_id")}
          >
            {planos.map((plano) => (
              <option key={plano.id} value={plano.id}>
                {plano.nome} — {formatCents(plano.preco_cents, plano.moeda)} /{" "}
                {plano.intervalo === "ano" ? t("ano") : t("mês")}
                {plano.trial_dias > 0
                  ? ` · ${plano.trial_dias} ${t("dias de teste")}`
                  : ` · ${t("sem período de teste")}`}
              </option>
            ))}
          </select>
          {planoSelecionado && (
            <div
              data-plan-context
              role="status"
              aria-live="polite"
              className="rounded-lg border bg-muted/30 p-3 text-sm"
            >
              <p className="text-xs text-muted-foreground">{t("Plano selecionado")}</p>
              <p className="mt-1 font-semibold">{planoSelecionado.nome}</p>
              <p className="mt-1 text-muted-foreground">
                {formatCents(planoSelecionado.preco_cents, planoSelecionado.moeda)}
                {planoSelecionado.intervalo === "ano"
                  ? " / " + t("ano") + " · " + t("pagamento anual de uma vez")
                  : " / " + t("mês")}
              </p>
            </div>
          )}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="email">{t("Email")}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          // O convite vale para UM endereço. Deixar editável convidaria a
          // trocar e receber "email_divergente" depois de preencher tudo.
          readOnly={Boolean(convite)}
          aria-invalid={errors.email ? true : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p className="text-xs text-destructive">{t(errors.email.message ?? "")}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">{t("Senha")}</Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            className="pr-12"
            aria-invalid={errors.password ? true : undefined}
            {...register("password")}
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:outline-hidden focus-visible:ring-inset"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {/* Nome em sr-only, não aria-label: getByLabel(/senha/i) casa aria-label e acharia o botão junto do campo. */}
            <span className="sr-only">{t(showPassword ? "Ocultar senha" : "Mostrar senha")}</span>
            {showPassword ? <EyeSlash size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
        {errors.password && (
          <p className="text-xs text-destructive">{t(errors.password.message ?? "")}</p>
        )}
        <PasswordStrength password={password} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password_confirm">{t("Confirmar senha")}</Label>
        <div className="relative">
          <Input
            id="password_confirm"
            type={showPasswordConfirm ? "text" : "password"}
            autoComplete="new-password"
            className="pr-12"
            aria-invalid={errors.password_confirm ? true : undefined}
            {...register("password_confirm")}
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:outline-hidden focus-visible:ring-inset"
            aria-pressed={showPasswordConfirm}
            onClick={() => setShowPasswordConfirm((visible) => !visible)}
          >
            <span className="sr-only">
              {t(
                showPasswordConfirm
                  ? "Ocultar confirmação da senha"
                  : "Mostrar confirmação da senha",
              )}
            </span>
            {showPasswordConfirm ? (
              <EyeSlash size={20} aria-hidden />
            ) : (
              <Eye size={20} aria-hidden />
            )}
          </button>
        </div>
        {errors.password_confirm && (
          <p className="text-xs text-destructive">{t(errors.password_confirm.message ?? "")}</p>
        )}
      </div>
      {!convite && (
        <div className="space-y-1">
          <label className="flex items-start gap-2 text-[13px]">
            <input
              type="checkbox"
              id="aceite_termos"
              className="mt-1"
              aria-invalid={errors.aceite_termos ? true : undefined}
              {...register("aceite_termos")}
            />
            <span>
              {t("Li e aceito os")}{" "}
              <a className="underline" href="/legal/terms" target="_blank" rel="noreferrer">
                {t("Termos de Uso")}
              </a>{" "}
              {t("e a")}{" "}
              <a className="underline" href="/legal/privacy" target="_blank" rel="noreferrer">
                {t("Política de Privacidade")}
              </a>
              .
            </span>
          </label>
          {errors.aceite_termos && (
            <p className="text-xs text-destructive">{t(errors.aceite_termos.message ?? "")}</p>
          )}
        </div>
      )}
      {serverError && (
        <div
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          {serverError}
        </div>
      )}
      {semResposta && <AvisoSemResposta />}
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending
          ? t("Criando conta...")
          : !convite && planoSelecionado?.trial_dias === 0
            ? t("Criar conta e continuar para pagamento")
            : escolhido && escolhido.plano.trial_dias > 0
              ? t("Criar conta e testar o {plano}").replace("{plano}", escolhido.plano.nome)
              : t("Criar conta")}
      </Button>
      {escolhido && escolhido.plano.trial_dias > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          {t("Você testa por {n} dias. No fim, se gostar, faz a sua assinatura.").replace(
            "{n}",
            String(escolhido.plano.trial_dias),
          )}
        </p>
      )}
    </form>
  );
}
