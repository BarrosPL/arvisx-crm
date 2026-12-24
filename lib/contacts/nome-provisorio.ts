/**
 * O NOME PROVISÓRIO do contato que nasce pelo chat no site.
 *
 * O visitante chega sem nome (a coleta do widget é opcional), e a ficha nasce
 * com este rótulo até ele dizer o dele. Ele NÃO é um nome: quem preenche o nome
 * que o cliente informa (`lib/contacts/nome-informado.ts`) trata a ficha com
 * este valor como ficha sem nome — e só este valor, nunca um nome de gente.
 *
 * Mora fora de `lib/channels/webchat/ingest.ts` (que o reexporta) para quem só
 * precisa do texto não carregar a ingestão inteira.
 */
export const NOME_DO_VISITANTE = "Visitante do site";
