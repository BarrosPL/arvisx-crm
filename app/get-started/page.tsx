import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { marcaDaSaida } from "@/lib/branding/saida";
import { RecoverOrganizationForm } from "@/components/auth/RecoverOrganizationForm";
import { CabecalhoDaEntrada, CartaoDeEntrada } from "@/components/auth/CartaoDeEntrada";
import { CascaDaEntrada } from "@/components/auth/CascaDaEntrada";
import { LogoDaEntrada } from "@/components/auth/LogoDaEntrada";
import { modoDeCadastro } from "@/lib/auth/politica-de-cadastro";
import { estadoDoPedido } from "@/lib/auth/registration-requests";
import { traduzir } from "@/lib/i18n/dicionario";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import { lerCadastroNaTela, planoInicialDoSeletor, planosDoSeletor } from "@/lib/cobranca/cadastro";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfirmado } from "@/lib/auth/email-confirmado";

/**
 * A saída do beco: quem confirmou o e-mail e ficou sem organização termina o
 * primeiro acesso aqui. Ver `app/actions/auth/recoverOrganization.ts` para o
 * defeito inteiro.
 *
 * FORA de `app/app/**`, como `/login` e `/team/accept-invite` — por isso não
 * entra em `lib/navigation/registry.ts` nem na allowlist de
 * `tests/unit/navegacao-completude.test.ts`, cujo escopo é a navegação do
 * tenant. As portas são os três desvios que levam até aqui: os dois de
 * `app/onboarding/` e o estado vazio do Inbox.
 */
export const dynamic = "force-dynamic";

export default async function GetStartedPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  // Quem já tem organização não passa por aqui: sem isto, a tela viraria um
  // "abra outra empresa" alcançável por quem digitasse a URL.
  if (activeOrg) redirect("/app/inbox");

  // O nome da empresa que a pessoa digitou no cadastro mora no `user_metadata`,
  // que `AuthUser` não carrega — e alargar `AuthUser` por causa de uma tela de
  // exceção sairia mais caro que esta leitura, que só acontece aqui. Vale para
  // quem chega pelo cadastro com confirmação de e-mail desligada: o campo já
  // vem preenchido em vez de pedir de novo o que ela acabou de informar.
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  const nomeSugerido = (authUser?.user_metadata?.org_name as string | undefined) ?? undefined;
  // Sem e-mail confirmado pelo provedor a empresa não nasce (a action recusa):
  // a tela diz isso em vez de oferecer um formulário que não vai funcionar.
  const semConfirmacao = !emailConfirmado(authUser);

  // Fora da árvore de `app/app/layout.tsx`, como as telas públicas: o idioma
  // vem do próprio usuário, e o formulário precisa do provider para o `useT()`.
  const t = (texto: string) => traduzir(texto, user.idioma);

  // COM APROVAÇÃO (migration 0383): a mesma tela vira o pedido. A tabela só é
  // lida nesse modo — com a chave desligada, esta tela faz exatamente o que
  // fazia antes.
  const comAprovacao = (await modoDeCadastro()) === "com_aprovacao";
  const pedido = comAprovacao ? await estadoDoPedido(user.id) : null;
  const aguardando = pedido === "pending" || pedido === "rejected";

  // O nome em texto vem do resolvedor do BANCO (`marcaDaSaida`), não do
  // `branding()` — o banco vence e o `.env` é o piso.
  const marca = await marcaDaSaida(null);

  // Os planos do cadastro (#2846): quem chega aqui sem plano escolhido (conta
  // nova pelo Google, ou cadastro anterior à cobrança) escolhe agora. Vem
  // marcado o que a pessoa escolheu no cadastro, se ainda é oferecido; senão o padrão.
  // Plano de entrada (padrão e não oferecido): sem seletor, a empresa nasce nele.
  const cadastro = aguardando ? null : await lerCadastroNaTela(createAdminClient());
  const planos = planosDoSeletor(cadastro);
  const escolhido = authUser?.user_metadata?.cobranca_plan_id;
  const planoInicial = planos.some((p) => p.id === escolhido)
    ? (escolhido as string)
    : planoInicialDoSeletor(planos, cadastro?.padraoId ?? null);

  return (
    <IdiomaProvider locale={user.idioma}>
      {/* Direção D · Simples (protótipo de entrada, tela "org"): a casca do login,
          com o nome da marca acima do título como antes. */}
      <CascaDaEntrada logo={<LogoDaEntrada marca={marca} />} t={t}>
        <CartaoDeEntrada>
          <CabecalhoDaEntrada
            titulo={
              pedido === "pending"
                ? t("Pedido enviado")
                : pedido === "rejected"
                  ? t("Pedido não aprovado")
                  : t("Configure sua organização")
            }
            antes={
              <p className="font-mono text-xs tracking-[0.08em] text-text-subtle uppercase">
                {marca.nome}
              </p>
            }
          >
            <p className="text-sm leading-relaxed text-muted-foreground">
              {pedido === "pending"
                ? t(
                    "Seu pedido para abrir a empresa está com quem administra esta instalação. Quando ele for aprovado, é só entrar de novo.",
                  )
                : pedido === "rejected"
                  ? t(
                      "Quem administra esta instalação não aprovou o pedido. Se você recebeu um convite, use o link que chegou no seu e-mail.",
                    )
                  : semConfirmacao
                    ? t(
                        "Confirme seu e-mail antes de criar a empresa. Abra o link que enviamos para o seu endereço.",
                      )
                    : comAprovacao
                      ? t(
                          "Sua conta foi confirmada. Nesta instalação, a empresa só é criada depois da aprovação de quem administra. Confira o nome da empresa e envie o pedido.",
                        )
                      : t(
                          "Sua conta foi confirmada, mas a organização inicial ainda não foi criada. Informe o nome da sua empresa para concluir o primeiro acesso e abrir o onboarding do CRM.",
                        )}
            </p>
          </CabecalhoDaEntrada>
          {!aguardando && !semConfirmacao && (
            <RecoverOrganizationForm
              nomeSugerido={nomeSugerido}
              comAprovacao={comAprovacao}
              planos={planos}
              planoInicial={planoInicial}
            />
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              "Se você recebeu um convite, não crie uma organização nova. Use o link do convite ou peça ao administrador para reenviá-lo.",
            )}
          </p>
        </CartaoDeEntrada>
      </CascaDaEntrada>
    </IdiomaProvider>
  );
}
