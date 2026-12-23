import { LogotipoDoProduto } from "@/components/branding/MarcaDoProduto";
import { marcaEhADoProduto } from "@/lib/branding";
import type { MarcaDeSaida } from "@/lib/branding/saida";

/**
 * O logo em cima do cartão das telas de entrada (direção D · Simples).
 *
 * Saiu de `app/(public)/layout.tsx` para servir também às telas de entrada que
 * moram fora do grupo `(public)` (convite, organização, acesso revogado, 403,
 * fim do acompanhamento) — sete cópias divergiriam na primeira vez que alguém
 * mexesse numa só. Quem resolve a marca continua sendo quem chama, com
 * `marcaDaSaida(null)`: aqui não existe organização resolvida, e `null` é a
 * declaração disso (o resolvedor NUNCA lança).
 *
 * ── As três regras de marca que ficam ─────────────────────────────────────────
 *
 * 1. Logo de quem hospeda: `<img>` (não `next/image`: a URL é de quem hospeda e o
 *    `next/image` exige allowlist fechada em BUILD), com teto de 80 px de altura e
 *    192 px de largura, sem distorcer nem ampliar. Quem mede é
 *    `provarTamanhosNaFachada` em tests/e2e/marca-logo.spec.ts. O `alt` é o nome
 *    DESTA resolução, e o `data-testid` é o que a spec lê (sem ele ela caía na
 *    "primeira <img> da página", e uma asserção de negação passa sozinha).
 * 2. No tema escuro, o logo único (sem a versão escura) fica num chip branco
 *    (`dark:bg-white`) — medido por tests/e2e/logo-moldura-no-tema-escuro.spec.ts
 *    e tests/unit/logo-nao-some-no-tema-escuro.test.ts.
 * 3. Sem logo e com o nome padrão, o logotipo do PRODUTO, inline (sem `<img>`),
 *    para que "a fachada está sem `<img>`" continue querendo dizer "sem logo do
 *    revendedor". Com nome trocado e sem logo, o nome em texto.
 */
export function LogoDaEntrada({ marca }: { marca: MarcaDeSaida }) {
  if (marca.logoUrl || marca.logoDarkUrl) {
    return (
      <div className="flex justify-center">
        <div
          className={
            marca.logoDarkUrl
              ? "rounded-md"
              : "rounded-md dark:bg-white dark:px-3 dark:py-2 dark:shadow-sm"
          }
        >
          {marca.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              data-testid="logo-da-fachada"
              src={marca.logoUrl}
              alt={marca.nome}
              className={
                marca.logoDarkUrl
                  ? "h-auto max-h-20 w-auto max-w-[12rem] object-contain dark:hidden"
                  : "h-auto max-h-20 w-auto max-w-[12rem] object-contain"
              }
            />
          ) : (
            <span className="font-display text-lg font-semibold dark:hidden">{marca.nome}</span>
          )}
          {marca.logoDarkUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              data-testid="logo-escuro-da-fachada"
              src={marca.logoDarkUrl}
              alt={marca.nome}
              className="hidden h-auto max-h-20 w-auto max-w-[12rem] object-contain dark:block"
            />
          ) : null}
        </div>
      </div>
    );
  }
  if (marcaEhADoProduto({ name: marca.nome, logoUrl: null })) {
    return (
      <div className="flex justify-center">
        <LogotipoDoProduto nome={marca.nome} className="h-[26px] w-auto" />
      </div>
    );
  }
  return (
    <div className="flex justify-center">
      <span className="font-display text-lg font-semibold">{marca.nome}</span>
    </div>
  );
}
