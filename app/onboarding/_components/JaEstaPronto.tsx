import type { RetratoDaInstalacao } from "@/lib/instalacao/retrato";
import type { Idioma } from "@/lib/i18n/idiomas";
import { traduzir } from "@/lib/i18n/dicionario";
import { Check, Warning } from "@/lib/ui/icons";

/**
 * A primeira coisa que a pessoa lê no wizard: o que ela JÁ tem.
 *
 * Quem chega aqui acabou de instalar o sistema num servidor — escolheu a
 * inteligência artificial, colou a chave, subiu o WhatsApp — e era recebido por
 * um formulário em branco, como se tivesse acabado de chegar. Começar pelo que
 * já está pronto muda a pergunta de "quanto trabalho me espera?" para "o que
 * falta?".
 *
 * Cada linha é MEDIDA, nunca presumida. É o oposto do aviso que o painel de
 * provedores dá hoje ("tudo usa a chave que veio na instalação"), disparado sem
 * verificar se existe chave — a frase que tranquiliza enquanto o funcionário
 * está mudo.
 */
export function JaEstaPronto({
  retrato,
  idioma,
  iaNoPlano = true,
}: {
  retrato: RetratoDaInstalacao;
  idioma: Idioma;
  /**
   * O plano da empresa inclui os agentes de IA? Sem IA (quando o cadastro do plano tira as telas de IA) a
   * linha da chave de IA some — cobrar "falta a chave" de quem não pode usá-la
   * seria o wizard pedindo o que o plano não entrega.
   */
  iaNoPlano?: boolean;
}) {
  const t = (texto: string) => traduzir(texto, idioma);
  const todos: { pronto: boolean; texto: string; soComIa?: boolean }[] = [
    {
      pronto: true,
      texto: t("Servidor no ar e banco de dados instalado"),
    },
    {
      soComIa: true,
      // Três estados, não dois: cadastrada-e-confirmada, cadastrada-e-sendo-
      // conferida, e nenhuma. A do meio existe porque a validação roda em
      // segundo plano — e dizer "falta a chave" a quem acabou de colá-la é a
      // frase que manda a pessoa cadastrar de novo o que já está lá.
      pronto: retrato.inteligencia.origemDaChave !== "nenhuma",
      texto:
        retrato.inteligencia.origemDaChave !== "nenhuma"
          ? `${t("Inteligência contratada:")} ${retrato.inteligencia.rotulo}`
          : retrato.inteligencia.chaveEmVerificacao
            ? t("Chave cadastrada — conferindo com a empresa de IA")
            : t("Falta a chave da inteligência artificial"),
    },
    {
      pronto: retrato.whatsapp.transporteApontado,
      texto: retrato.whatsapp.transporteApontado
        ? t("WhatsApp pronto para conectar seu número")
        : t("O WhatsApp desta instalação ainda não subiu"),
    },
    {
      pronto: Boolean(retrato.funil),
      texto: retrato.funil
        ? `${t("Funil de vendas criado:")} ${retrato.funil.nome}`
        : t("Nenhum funil de vendas ainda"),
    },
  ];

  const itens = todos.filter((i) => iaNoPlano || !i.soComIa);
  const faltando = itens.filter((i) => !i.pronto).length;

  // Protótipo (`#/onboarding/boas-vindas`): cartão com o título em negrito, a
  // lista `.list` (ícone em quadrado de 40px e o texto) e a nota pequena. O que
  // ainda falta leva o ícone de aviso no lugar do check.
  return (
    <section
      aria-labelledby="ja-pronto"
      className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5"
    >
      <h3 id="ja-pronto" className="text-sm font-bold">
        {t("Você já instalou o sistema. Isto aqui já está de pé:")}
      </h3>
      <ul className="m-0 list-none p-0">
        {itens.map((it) => (
          <li
            key={it.texto}
            className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3"
          >
            <span
              aria-hidden
              className={
                "grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated " +
                (it.pronto ? "text-text-muted" : "text-warning")
              }
            >
              {it.pronto ? <Check size={16} /> : <Warning size={16} />}
            </span>
            <span className={"min-w-0 flex-1 text-sm font-semibold " + (it.pronto ? "" : "text-text-muted")}>
              {it.texto}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-text-muted">
        {faltando === 0
          ? iaNoPlano
            ? t("Agora é montar quem vai atender por você.")
            : t("Agora é deixar o atendimento pronto.")
          : t("O que falta a gente resolve nos próximos passos.")}
      </p>
    </section>
  );
}
