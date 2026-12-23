import { CascaDaEntrada } from "@/components/auth/CascaDaEntrada";
import { LogoDaEntrada } from "@/components/auth/LogoDaEntrada";
import { marcaDaSaida } from "@/lib/branding/saida";
import { createClient } from "@/lib/supabase/server";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";
import { traduzir } from "@/lib/i18n/dicionario";

/**
 * A casca das telas de acesso — login, cadastro, recuperação, MFA, confirmar acesso.
 *
 * ── Por que o LOGO mora aqui, e não em `login/page.tsx` ───────────────────────
 *
 * São sete telas no grupo `(public)`, e todas são "antes de entrar": quem instala
 * o produto para clientes mostra a marca dele exatamente aí. Um `<img>` por
 * página seriam sete cópias que divergem na primeira vez que alguém mexer numa
 * só — e a que ficaria para trás é sempre a que ninguém abre (recuperação de
 * senha, cadastro de MFA), que é justamente onde o cliente do revendedor
 * aparece sozinho e sem contexto. O desenho do logo em si mora em
 * `components/auth/LogoDaEntrada.tsx`, compartilhado com as telas de entrada de
 * fora do grupo (convite, organização, acesso revogado); a resolução da marca
 * continua AQUI, uma vez para as sete telas.
 *
 * ── Por que `marcaDaSaida(null)` ──────────────────────────────────────────────
 *
 * Aqui não existe organização resolvida: `null` é a declaração disso, e a pilha
 * resultante é a mesma do layout raiz (banco acima, `.env` embaixo). Montar a
 * pilha à mão nesta tela faria a fachada anunciar uma precedência que o resto do
 * produto não usa. E `marcaDaSaida` NUNCA lança (ver o cabeçalho dela): uma cor
 * ou um logo mal gravados não podem derrubar a única tela por onde se entra para
 * corrigi-los.
 *
 * Sem logo configurado E com o nome padrão, a fachada mostra o logotipo do
 * PRODUTO (`components/branding/MarcaDoProduto.tsx`) — inline, sem `<img>`,
 * para que `tests/e2e/marca-logo.spec.ts` continue medindo "a fachada está sem
 * `<img>`" como "sem logo do revendedor".
 *
 * O conteúdo de cada página resolve o próprio nome. A tela de login usa
 * `marcaDaSaida(null)`, como o título da aba, para que a marca alterada pela
 * instalação apareça também sob o botão "Entrar"; a casca usa a mesma resolução
 * para logo e tema.
 *
 * Com o login e a aba na MESMA pilha, `tests/e2e/icone-da-marca.spec.ts` deixou
 * de cruzar duas resoluções independentes: ele só prova que as duas concordam.
 * O que ancora o nome numa verdade de fora da pilha é o caso "o nome trocado em
 * /admin/marca…" de `tests/e2e/marca-logo.spec.ts`, que digita o nome na tela e
 * o confere no login de quem não entrou. Não apague um sem o outro.
 */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const marca = await marcaDaSaida(null);
  // A maioria destas telas roda ANTES do login (não há usuário nenhum), mas
  // duas — `/login/mfa` e, em parte, `/login/recovery` — rodam com uma sessão
  // parcial já criada (primeiro fator verificado, segundo pendente). Onde há
  // sessão, o idioma salvo no perfil vale; sem ela, o do navegador (Accept-Language),
  // pela MESMA função das páginas (`idiomaDoVisitante`). Com o perfil só, quem chegava
  // sem sessão via o servidor no idioma do navegador e os formulários do cliente
  // (cadastro, login, senha) no padrão pt-BR do provider.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const locale = await idiomaDoVisitante(
    (user?.user_metadata?.locale as string | undefined) ?? null,
  );
  const t = (texto: string) => traduzir(texto, locale);

  return (
    <IdiomaProvider locale={locale}>
      {/*
        DIREÇÃO D · SIMPLES + fundo "Linhas" (aprovada pelo Lucas em 22/12/2026,
        protótipo em docs/arvisx/prototipo/entrada): logo em cima, cartão discreto
        no centro, links pequenos abaixo, rodapé mínimo. Saiu a fachada dividida
        (painel navy com a frase da casa, os três itens e o cartão animado de
        WhatsApp): a tela de entrada é só a entrada.

        Cada página põe o próprio cartão (`CartaoDeEntrada`) e, abaixo dele, os
        links (`LinksDaEntrada`) — a casca não embrulha o `children` num cartão
        porque o passo dos planos do cadastro precisa do cartão largo e os links
        ficam FORA do cartão. O logo é `LogoDaEntrada` (o `<img>` de quem hospeda,
        o chip `dark:bg-white` e o logotipo do produto, com os mesmos
        `data-testid` que os testes de marca medem).
      */}
      <CascaDaEntrada logo={<LogoDaEntrada marca={marca} />} t={t}>
        {children}
      </CascaDaEntrada>
    </IdiomaProvider>
  );
}
