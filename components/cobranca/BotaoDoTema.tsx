"use client";
/** O botão de tema da barra pública (`data-theme-toggle` do protótipo): fantasma, só o ícone. */
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";
import { Moon } from "@/lib/ui/icons";

export function BotaoDoTema({ rotulo }: { rotulo: string }) {
  // Fora do `ThemeProvider` (teste de página renderizada sozinha) o botão
  // aparece e não faz nada, em vez de derrubar a tela inteira.
  let tema: ReturnType<typeof useTheme> | null = null;
  try {
    tema = useTheme();
  } catch {
    tema = null;
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="size-9 p-0"
      aria-label={rotulo}
      title={rotulo}
      onClick={() => tema?.setTheme(tema.resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon size={16} aria-hidden />
    </Button>
  );
}
