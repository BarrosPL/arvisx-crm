import { Skeleton } from "@/components/ui/skeleton";

/** O esqueleto do editor do agente de comentários enquanto a aba carrega. */
export default function Carregando() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex gap-2 border-b pb-2">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-20" />
        ))}
      </div>
      <Skeleton className="h-48 w-full max-w-3xl" />
    </div>
  );
}
