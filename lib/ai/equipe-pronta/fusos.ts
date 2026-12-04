/**
 * Os fusos horários que o questionário oferece, com o nome que a pessoa lê.
 *
 * O Brasil tem fusos diferentes dentro do mesmo país (Campo Grande e Cuiabá
 * estão uma hora atrás de São Paulo; Manaus, duas). Um campo livre deixava o
 * dono errar o nome e a agenda ficar com horário deslocado, então a tela mostra
 * esta lista e, pela cidade informada, sugere o fuso certo.
 */
export interface OpcaoDeFuso {
  valor: string;
  nome: string;
}

export const FUSOS_OFERECIDOS: readonly OpcaoDeFuso[] = [
  { valor: "America/Sao_Paulo", nome: "Brasília (SP, RJ, MG, sul, DF, GO, BA…)" },
  { valor: "America/Campo_Grande", nome: "Mato Grosso do Sul (Campo Grande)" },
  { valor: "America/Cuiaba", nome: "Mato Grosso (Cuiabá)" },
  { valor: "America/Manaus", nome: "Amazonas (Manaus)" },
  { valor: "America/Porto_Velho", nome: "Rondônia (Porto Velho)" },
  { valor: "America/Boa_Vista", nome: "Roraima (Boa Vista)" },
  { valor: "America/Rio_Branco", nome: "Acre (Rio Branco)" },
  { valor: "America/Noronha", nome: "Fernando de Noronha" },
  { valor: "Europe/Lisbon", nome: "Portugal (Lisboa)" },
  { valor: "Europe/Madrid", nome: "Espanha (Madri)" },
  { valor: "America/New_York", nome: "Estados Unidos, costa leste (Nova York)" },
];

/** Cidade (sem acento, minúscula) → fuso. Só o que difere de Brasília e é inequívoco. */
const CIDADES: readonly [string, string][] = [
  ["campo grande", "America/Campo_Grande"],
  ["dourados", "America/Campo_Grande"],
  ["tres lagoas", "America/Campo_Grande"],
  ["corumba", "America/Campo_Grande"],
  ["ponta pora", "America/Campo_Grande"],
  ["cuiaba", "America/Cuiaba"],
  ["varzea grande", "America/Cuiaba"],
  ["rondonopolis", "America/Cuiaba"],
  ["sinop", "America/Cuiaba"],
  ["manaus", "America/Manaus"],
  ["parintins", "America/Manaus"],
  ["porto velho", "America/Porto_Velho"],
  ["ji-parana", "America/Porto_Velho"],
  ["boa vista", "America/Boa_Vista"],
  ["rio branco", "America/Rio_Branco"],
  ["cruzeiro do sul", "America/Rio_Branco"],
  ["lisboa", "Europe/Lisbon"],
  ["madri", "Europe/Madrid"],
  ["madrid", "Europe/Madrid"],
  ["barcelona", "Europe/Madrid"],
];

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** O fuso que a cidade indica, ou `null` quando não há certeza (fica o que a pessoa escolheu). */
export function fusoSugeridoPelaCidade(cidade: string): string | null {
  const c = semAcento(cidade);
  if (c === "") return null;
  for (const [nome, fuso] of CIDADES) {
    if (c === nome || c.startsWith(`${nome} `) || c.startsWith(`${nome},`) || c.startsWith(`${nome}-`) || c.startsWith(`${nome}/`)) return fuso;
  }
  return null;
}
