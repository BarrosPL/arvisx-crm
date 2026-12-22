import { Skeleton } from "@/components/ui/skeleton";

/**
 * O esqueleto da tela de Conversas, igual ao do protótipo (`skeleton('inbox')`
 * em `app.js`): a barra do título, a barra de 40px e sete linhas de conversa,
 * cada uma com o círculo de 40px e duas linhas (60% e 77%). O espaçamento é o
 * `.sk-page` do protótipo: 16px no celular, 32px por 40px a partir de 1024px.
 */
export default function InboxLoading() {
  return (
    <div className="grid content-start gap-4 p-4 lg:gap-6 lg:px-10 lg:py-8" aria-busy="true">
      <Skeleton className="h-5 w-2/5" />
      <Skeleton className="h-10 w-full" />
      {/* As linhas são filhas diretas da grade, como no protótipo: o espaço
          entre elas é o mesmo `gap` da página, somado ao respiro de 14px. */}
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 py-3.5">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-3 w-[60%]" />
            <Skeleton className="h-3 w-[77%]" />
          </div>
        </div>
      ))}
    </div>
  );
}
