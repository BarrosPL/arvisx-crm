/**
 * "QUAL É O SEU NEGÓCIO?" SE PERGUNTA UMA VEZ SÓ.
 *
 * A mesma pergunta mora em dois lugares: no cadastro (tela de entrada, opcional)
 * e no primeiro passo dos Primeiros passos (`/onboarding/modelo`, Modelos
 * prontos). Quem respondeu no cadastro não pode ver a pergunta de novo: a
 * resposta viaja no `user_metadata` (o mesmo canal de `org_name`, do idioma e do
 * fuso) e o passo do onboarding a lê.
 *
 *  - segmento com modelo pronto: o passo abre direto no instalador desse modelo;
 *  - "outro": o passo segue como hoje para quem escolhe "Outro tipo de negócio"
 *    (fica resolvido sem modelo e o onboarding continua), sem perguntar;
 *  - sem resposta (cadastro pelo Google, convite, cadastro antigo): o passo
 *    normal, com a pergunta.
 *
 * Só ids e a chave aqui: este arquivo roda também no navegador (o formulário de
 * cadastro), então não importa os manifestos dos modelos.
 */
import { SEGMENTOS_COM_MODELO } from "@/lib/pacotes-de-ramo/segmentos";
import type { RamoId } from "@/lib/pacotes-de-ramo/esquema";

/** A chave no `user_metadata`. */
export const CHAVE_NEGOCIO_DO_CADASTRO = "negocio_do_cadastro";

export const NEGOCIO_OUTRO = "outro";

/** As respostas aceitas, na ordem da tela: os segmentos com modelo e "outro". */
export const NEGOCIOS_DO_CADASTRO = [...SEGMENTOS_COM_MODELO.map((s) => s.id), NEGOCIO_OUTRO] as unknown as [
  RamoId | typeof NEGOCIO_OUTRO,
  ...(RamoId | typeof NEGOCIO_OUTRO)[],
];

export type NegocioDoCadastro = RamoId | typeof NEGOCIO_OUTRO;

function ehNegocio(valor: unknown): valor is NegocioDoCadastro {
  return typeof valor === "string" && (NEGOCIOS_DO_CADASTRO as readonly string[]).includes(valor);
}

/** O que guardar no `user_metadata` do cadastro: nada quando não respondeu. */
export function metadadosDoNegocio(negocio: unknown): Record<string, string> {
  return ehNegocio(negocio) ? { [CHAVE_NEGOCIO_DO_CADASTRO]: negocio } : {};
}

/** A resposta do cadastro lida do `user_metadata`, ou `null` (não respondeu ou valor estranho). */
export function negocioDoCadastro(metadata: unknown): NegocioDoCadastro | null {
  if (!metadata || typeof metadata !== "object") return null;
  const valor = (metadata as Record<string, unknown>)[CHAVE_NEGOCIO_DO_CADASTRO];
  return ehNegocio(valor) ? valor : null;
}

export type AtalhoDoPassoModelo =
  | { tipo: "instalar"; ramo: RamoId; destino: string }
  | { tipo: "outro" }
  | { tipo: "perguntar" };

/**
 * O que o passo "Qual é o seu negócio?" faz com a resposta do cadastro.
 * `escolher` é a volta pedida pela pessoa ("Escolher outro tipo de negócio" no
 * instalador): aí a lista aparece, porque foi ela que pediu para trocar.
 */
export function atalhoDoPassoModelo(metadata: unknown, opcoes: { escolher?: boolean } = {}): AtalhoDoPassoModelo {
  if (opcoes.escolher) return { tipo: "perguntar" };
  const negocio = negocioDoCadastro(metadata);
  if (negocio === null) return { tipo: "perguntar" };
  if (negocio === NEGOCIO_OUTRO) return { tipo: "outro" };
  return { tipo: "instalar", ramo: negocio, destino: `/onboarding/modelo/${encodeURIComponent(negocio)}` };
}

/** O endereço da lista quando a pessoa pede para trocar de modelo no instalador. */
export const PASSO_MODELO_ESCOLHER = "/onboarding/modelo?escolher=1";
