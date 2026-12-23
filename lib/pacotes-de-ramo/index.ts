/**
 * PACOTES DE RAMO — a face do módulo (na tela: "Modelos prontos").
 *
 * Plano: `docs/arvisx/nichos/PLANO-INSTALADOR.md`. Um ramo novo é um arquivo em
 * `./ramos/`, o id em `NICHOS_COM_PACOTE` (`lib/ai/equipe-pronta/nichos/tipos.ts`)
 * e uma linha em `PACOTES_DE_RAMO` — o `satisfies` recusa ramo sem arquivo.
 *
 * O manifesto é código do produto, mas passa pelo Zod na carga: um pacote
 * inválido não aparece na lista (e o teste do esquema reprova antes disso).
 */
import { PACOTE_ADVOCACIA_PT } from "./ramos/advocacia";
import { PACOTE_ESTETICA } from "./ramos/estetica";
import { PACOTE_IMIGRACAO } from "./ramos/imigracao";
import { PACOTE_IMOBILIARIA } from "./ramos/imobiliaria";
import { RAMOS, pacoteSchema, validarPacote, type PacoteDeRamo, type RamoId } from "./esquema";

export { PECAS, RAMOS, type Peca, type PacoteDeRamo, type RamoId } from "./esquema";

export const PACOTES_DE_RAMO = {
  imigracao: PACOTE_IMIGRACAO,
  estetica: PACOTE_ESTETICA,
  imobiliaria: PACOTE_IMOBILIARIA,
  advocacia: PACOTE_ADVOCACIA_PT,
} as const satisfies Record<RamoId, PacoteDeRamo>;

function valido(p: PacoteDeRamo): boolean {
  return pacoteSchema.safeParse(p).success && validarPacote(p).length === 0;
}

/** Os modelos que aparecem na tela, na ordem do protótipo. */
export function pacotesDisponiveis(): PacoteDeRamo[] {
  return RAMOS.map((id) => PACOTES_DE_RAMO[id]).filter(valido);
}

export function ehRamo(valor: unknown): valor is RamoId {
  return typeof valor === "string" && (RAMOS as readonly string[]).includes(valor);
}

/** O pacote do ramo, ou `null` para id desconhecido ou pacote inválido. */
export function pacoteDoRamo(id: unknown): PacoteDeRamo | null {
  if (!ehRamo(id)) return null;
  const p = PACOTES_DE_RAMO[id];
  return valido(p) ? p : null;
}

/**
 * Os segmentos sem modelo pronto ainda (protótipo: "Próximos segmentos").
 * Só texto de vitrine; nada aqui instala.
 */
export const PROXIMOS_SEGMENTOS: readonly { nome: string; quando: "segunda" | "sob_procura" }[] = [
  { nome: "Agências de viagens, eventos e casamentos", quando: "segunda" },
  { nome: "Crédito e seguros", quando: "segunda" },
  { nome: "Clínicas odontológicas", quando: "segunda" },
  { nome: "Contabilidade e consultoria fiscal", quando: "segunda" },
  { nome: "Reformas, construção e serviços técnicos", quando: "segunda" },
  { nome: "Escolas de idiomas e reforço escolar", quando: "segunda" },
  { nome: "Saúde e bem-estar", quando: "sob_procura" },
  { nome: "Salões, barbearias e unhas", quando: "sob_procura" },
  { nome: "Alojamento local e pequenos hotéis", quando: "sob_procura" },
  { nome: "Energia solar", quando: "sob_procura" },
  { nome: "Oficinas e lojas de usados", quando: "sob_procura" },
  { nome: "Clínicas veterinárias", quando: "sob_procura" },
  { nome: "Autoescolas", quando: "sob_procura" },
  { nome: "Academias, pilates e yoga", quando: "sob_procura" },
  { nome: "Restaurantes (grupos e eventos)", quando: "sob_procura" },
];

/** Perguntas que o Vix faz para QUALQUER modelo, e onde a resposta entra (plano §4.2). */
export const PERGUNTAS_GERAIS = [
  { id: "nome", pergunta: "Qual é o nome da empresa, do jeito que o cliente conhece?", entra: 'Bloco "Esta empresa" dos 4 agentes e assinatura das respostas rápidas' },
  { id: "cidade", pergunta: "Em que cidade vocês atendem?", entra: 'Fuso horário e o "onde estamos" da base de conhecimento' },
  { id: "horario", pergunta: "Qual é o horário de atendimento?", entra: "Disponibilidade dos tipos de agendamento e a resposta fora do horário" },
  { id: "duracao", pergunta: "Quanto tempo dura cada tipo de atendimento?", entra: "Duração dos tipos de agendamento (o modelo traz os tipos sem duração)" },
  {
    id: "precos",
    pergunta: 'Quer informar preços "a partir de" agora? (pode deixar para depois)',
    entra: "Preço dos produtos. Sem preço, a IA diz que a equipe confirma o valor",
  },
] as const;
