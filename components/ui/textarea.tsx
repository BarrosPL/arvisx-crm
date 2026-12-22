import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-24 w-full rounded-sm border border-border-control bg-surface px-3 py-2.5",
          // `text-base md:text-sm` — pelo mesmo motivo do `components/ui/input.tsx`:
          // o Safari do iPhone dá zoom na página quando o campo recebe foco com
          // fonte menor que 16px, e `text-sm` são 14. A régua inteira está no
          // comentário daquele arquivo.
          "text-base leading-relaxed text-text placeholder:text-text-subtle md:text-sm",
          "transition-[border-color,box-shadow] duration-fast ease-out",
          "hover:border-border-strong",
          "focus-visible:border-cta focus-visible:ring-[3px] focus-visible:ring-cta-leve focus-visible:outline-hidden",
          // Protótipo `.input[disabled]`: fundo `surface-2` e texto `ink-3`, sem transparência.
          "disabled:cursor-not-allowed disabled:bg-surface-elevated disabled:text-text-subtle",
          "aria-[invalid=true]:border-error aria-[invalid=true]:focus-visible:ring-error-bg",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
