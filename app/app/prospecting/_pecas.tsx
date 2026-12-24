"use client";
/**
 * Peças do protótipo (`assets/kit.js`, `ds.css`, `areas.css`) que a Prospecção
 * repete: o rótulo `.field__label`, a caixa `.check`, o recolhível
 * `details.card`, o `.radio-card` dentro do `fieldset`, as abas `K.ptabs` e o
 * `.seg`. Locais da tela: as do kit compartilhado (`components/ui`) ainda não
 * têm estas formas.
 */
import * as React from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** `.field__label`: 600 13px. */
export const Rotulo = React.forwardRef<
  React.ElementRef<typeof Label>,
  React.ComponentPropsWithoutRef<typeof Label>
>(({ className, ...props }, ref) => (
  <Label
    ref={ref}
    className={cn("text-[13px] leading-normal font-semibold", className)}
    {...props}
  />
));
Rotulo.displayName = "Rotulo";

/** `.field__hint`: 13px, cor de apoio. */
export function Dica({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-[13px] text-muted-foreground", className)}>{children}</p>;
}

/** `label.check`: caixa de 18px, 10px até o texto, altura de toque (44px). */
export function Marcar({
  checked,
  onChange,
  disabled,
  children,
  className,
  ...resto
}: {
  checked: boolean;
  onChange: (marcado: boolean) => void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "checked" | "type">) {
  return (
    <label
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm",
        disabled && "cursor-not-allowed opacity-70",
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[18px] shrink-0 accent-primary"
        {...resto}
      />
      <span>{children}</span>
    </label>
  );
}

/**
 * `details.card.card--pad`: o resumo em 600 13px e o conteúdo 10px abaixo,
 * empilhado de 16 em 16.
 */
export function Recolhivel({
  titulo,
  children,
  aberto,
  aoAlternar,
  className,
  ...resto
}: {
  titulo: React.ReactNode;
  children: React.ReactNode;
  aberto?: boolean;
  aoAlternar?: (aberto: boolean) => void;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDetailsElement>, "title" | "onToggle">) {
  return (
    <details
      open={aberto}
      onToggle={
        aoAlternar ? (e) => aoAlternar((e.currentTarget as HTMLDetailsElement).open) : undefined
      }
      className={cn("rounded-md border border-border bg-surface p-5", className)}
      {...resto}
    >
      <summary className="cursor-pointer text-[13px] font-semibold">{titulo}</summary>
      <div className="mt-2.5 grid gap-4">{children}</div>
    </details>
  );
}

/** `fieldset.field` com o `legend.field__label` e as opções empilhadas de 8 em 8. */
export function GrupoDeOpcoes({
  legenda,
  children,
  className,
}: {
  legenda: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <fieldset className={cn("grid gap-1.5 border-2 border-border px-3 pt-0.5 pb-2.5", className)}>
      <legend className="px-0.5 text-[13px] font-semibold">{legenda}</legend>
      <div className="grid gap-2">{children}</div>
    </fieldset>
  );
}

/** `.radio-card`: a opção em caixa, marcada com a borda escura e o fundo tingido. */
export function OpcaoDeRadio({
  name,
  checked,
  onChange,
  titulo,
  descricao,
  disabled,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-sm",
        checked ? "border-primary bg-primary/5" : "border-border",
        disabled && "cursor-not-allowed opacity-70",
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-[3px] accent-primary"
      />
      <span>
        <b className="font-semibold">{titulo}</b>
        {descricao ? (
          <span className="block text-[13px] text-muted-foreground">{descricao}</span>
        ) : null}
      </span>
    </label>
  );
}

/** `K.ptabs`: abas sublinhadas, a ativa em 600 com o traço de destaque. */
export function AbasDaEtapa<T extends string>({
  rotulo,
  abas,
  ativa,
  aoTrocar,
  prefixo,
}: {
  rotulo: string;
  abas: ReadonlyArray<readonly [T, string]>;
  ativa: T;
  aoTrocar: (aba: T) => void;
  prefixo: string;
}) {
  return (
    <div role="tablist" aria-label={rotulo} className="flex gap-1 border-b border-border text-sm">
      {abas.map(([id, texto]) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`${prefixo}-aba-${id}`}
          aria-selected={ativa === id}
          aria-controls={`${prefixo}-painel-${id}`}
          onClick={() => aoTrocar(id)}
          className={cn(
            "-mb-px border-b-2 px-3 py-2.5",
            ativa === id
              ? "border-accent font-semibold text-text"
              : "border-transparent text-muted-foreground",
          )}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}
