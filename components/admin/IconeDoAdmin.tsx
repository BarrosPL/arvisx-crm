import { cn } from "@/lib/utils";
import { ICONES_DO_ADMIN, MARCAS_DO_ADMIN } from "./icones-do-admin";

/**
 * Ícone do protótipo aprovado no admin (`icon()` e `brand()` de
 * `assets/icons.js`): linha de 24px, traço 1.75; as marcas (Meta, Google
 * Agenda, Outlook, WhatsApp) com o desenho e a cor oficiais.
 * Decorativo sempre: o nome acessível vem do rótulo ao lado.
 */
export function IconeDoAdmin({
  nome,
  pequeno = false,
  className,
}: {
  nome: string;
  pequeno?: boolean;
  className?: string;
}) {
  const tamanho = pequeno ? "size-4" : "size-5";
  const marca = MARCAS_DO_ADMIN[nome];
  if (marca) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden data-icone={nome} className={cn("shrink-0", tamanho, className)}>
        <path fill={marca.c} d={marca.d} />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      data-icone={nome}
      className={cn("shrink-0 fill-none stroke-current", tamanho, className)}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: ICONES_DO_ADMIN[nome] ?? ICONES_DO_ADMIN.info ?? "" }}
    />
  );
}
