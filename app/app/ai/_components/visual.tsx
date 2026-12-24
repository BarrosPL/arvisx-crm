/**
 * Peças visuais da área de IA no desenho "Órbita" (2ª passada).
 *
 * Aviso, Chip e CabecalhoDaPagina nasceram aqui como cópias locais e foram
 * promovidos para `components/ui/` (aviso, chip, cabecalho-da-pagina) pela
 * frente da casca; as telas de `app/app/ai/**` importam de lá. Fica aqui só o
 * que é da área de IA.
 */

/** Iniciais para o avatar do agente (nome real do cadastro, nada inventado). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0]!.slice(0, 2);
  return (partes[0]![0]! + partes[1]![0]!).toUpperCase();
}
