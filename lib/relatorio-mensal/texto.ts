/**
 * O relatório em LINGUAGEM DE RESULTADO: o que a IA e a equipe entregaram no
 * mês, comparado com o mês anterior. Puro: a mesma lista de linhas vira a
 * página, o e-mail e o resumo do WhatsApp. Número sem dado diz "sem dado" —
 * nunca 0 inventado.
 */
import type { NumerosDoMes, RelatorioDoMes } from "./tipos";

export type Traduzir = (s: string) => string;

export interface LinhaDoRelatorio {
  chave: keyof NumerosDoMes;
  rotulo: string;
  valor: string;
  /** Frase da comparação com o mês anterior; `null` quando não dá para comparar. */
  comparacao: string | null;
}

export function formatarDuracao(segundos: number | null, t: Traduzir): string {
  if (segundos === null) return t("sem dado");
  const s = Math.round(segundos);
  if (s < 60) return t("{n} s").replace("{n}", String(s));
  const min = Math.round(s / 60);
  if (min < 60) return t("{n} min").replace("{n}", String(min));
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto === 0 ? t("{n} h").replace("{n}", String(h)) : t("{h} h {m} min").replace("{h}", String(h)).replace("{m}", String(resto));
}

function comparar(atual: number | null, anterior: number | null, menorEhMelhor: boolean, t: Traduzir): string | null {
  if (atual === null || anterior === null) return null;
  if (anterior === 0) return atual === 0 ? t("igual ao mês anterior") : t("no mês anterior: 0");
  const pct = Math.round(((atual - anterior) / anterior) * 100);
  if (pct === 0) return t("igual ao mês anterior");
  const melhorou = menorEhMelhor ? pct < 0 : pct > 0;
  const frase = pct > 0 ? t("{n}% a mais que no mês anterior") : t("{n}% a menos que no mês anterior");
  return `${frase.replace("{n}", String(Math.abs(pct)))}${melhorou ? " ▲" : " ▼"}`;
}

export function linhasDoRelatorio(r: RelatorioDoMes, idioma: string, t: Traduzir): LinhaDoRelatorio[] {
  const inteiro = new Intl.NumberFormat(idioma);
  const dinheiro = new Intl.NumberFormat(idioma, { style: "currency", currency: r.moeda });
  const n = (v: number | null) => (v === null ? t("sem dado") : inteiro.format(v));
  const a = r.atual;
  const p = r.anterior;
  const linha = (
    chave: keyof NumerosDoMes,
    rotulo: string,
    valor: string,
    menorEhMelhor = false,
  ): LinhaDoRelatorio => ({ chave, rotulo, valor, comparacao: comparar(a[chave], p[chave], menorEhMelhor, t) });
  return [
    linha("contatos_atendidos_pela_ia", t("Contatos atendidos pela IA"), n(a.contatos_atendidos_pela_ia)),
    linha("conversas_atendidas_pela_ia", t("Conversas atendidas pela IA"), n(a.conversas_atendidas_pela_ia)),
    linha(
      "conversas_da_ia_fora_do_horario",
      t("Conversas atendidas pela IA fora do horário da equipe"),
      a.conversas_da_ia_fora_do_horario === null ? t("sem dado (defina o horário da equipe)") : n(a.conversas_da_ia_fora_do_horario),
    ),
    linha("primeira_resposta_mediana_segundos", t("Tempo da 1ª resposta (mediana)"), formatarDuracao(a.primeira_resposta_mediana_segundos, t), true),
    linha("primeira_resposta_ia_mediana_segundos", t("Tempo da 1ª resposta da IA (mediana)"), formatarDuracao(a.primeira_resposta_ia_mediana_segundos, t), true),
    linha("contatos_novos", t("Contatos novos"), n(a.contatos_novos)),
    linha("agendamentos", t("Agendamentos criados"), n(a.agendamentos)),
    linha("agendamentos_pela_ia", t("Agendamentos feitos pela IA"), n(a.agendamentos_pela_ia)),
    linha("vendas", t("Vendas e negócios ganhos"), n(a.vendas)),
    linha("vendido_centavos", t("Valor vendido"), a.vendido_centavos === null ? t("sem dado") : dinheiro.format(a.vendido_centavos / 100)),
  ];
}

/** "dezembro de 2026" no idioma da organização. */
export function nomeDoMes(mes: string, idioma: string): string {
  const [ano, m] = mes.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat(idioma, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(ano, m - 1, 15)));
}

/** O resumo curto do WhatsApp: três resultados e o caminho para o relatório inteiro. */
export function resumoParaWhatsApp(r: RelatorioDoMes, idioma: string, t: Traduzir, link: string): string {
  const linhas = linhasDoRelatorio(r, idioma, t);
  const pegar = (c: keyof NumerosDoMes) => linhas.find((l) => l.chave === c);
  const destaque = ["contatos_atendidos_pela_ia", "primeira_resposta_mediana_segundos", "agendamentos", "vendas"] as const;
  const corpo = destaque
    .map((c) => pegar(c))
    .filter((l): l is LinhaDoRelatorio => !!l)
    .map((l) => `• ${l.rotulo}: ${l.valor}${l.comparacao ? ` (${l.comparacao})` : ""}`);
  return [
    t("Relatório de {mes}").replace("{mes}", nomeDoMes(r.mes, idioma)),
    "",
    ...corpo,
    "",
    t("Relatório completo: {link}").replace("{link}", link),
  ].join("\n");
}
