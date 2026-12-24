/**
 * Ícones do protótipo de celular que o `IconeDoMenu` ainda não tem (mesmo
 * desenho de `frontend-novo/assets/icons.js`: 24px, traço 1.75). Decorativos:
 * o nome acessível vem do rótulo do botão.
 */
const CAMINHOS = {
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  move: (
    <>
      <path d="M4 8h12M12 4l4 4-4 4" />
      <path d="M20 16H8M12 12l-4 4 4 4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />,
  edit: (
    <>
      <path d="M4.5 19.5 5.2 16 15.8 5.4a2 2 0 0 1 2.8 2.8L8 18.8l-3.5.7Z" />
      <path d="m14.2 7 2.8 2.8" />
    </>
  ),
  clip: (
    <path d="m19 11.5-7.1 7.1a4.6 4.6 0 0 1-6.5-6.5l7.4-7.4a3.1 3.1 0 0 1 4.4 4.4l-7.3 7.3a1.55 1.55 0 0 1-2.2-2.2l6.7-6.7" />
  ),
} as const;

export type NomeDoIconeDoCelular = keyof typeof CAMINHOS;

export function IconeDoCelular({
  nome,
  tamanho = 20,
  className,
}: {
  nome: NomeDoIconeDoCelular;
  tamanho?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={tamanho}
      height={tamanho}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {CAMINHOS[nome]}
    </svg>
  );
}
