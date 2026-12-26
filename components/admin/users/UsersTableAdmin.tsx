"use client";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";

import Link from "next/link";
import { CAIXA_DA_TABELA, dataDoAdmin } from "@/components/admin/kit-do-admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Paginacao } from "@/components/ui/paginacao";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users } from "@/lib/ui/icons";
import type { AdminUserRow, AdminUsersOrder } from "@/hooks/useAdminUsers";
import { useT } from "@/hooks/i18n/useT";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
// ---------------------------------------------------------------------------
// Role badge
// ---------------------------------------------------------------------------

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  manager: "Manager",
  agent: "Agente",
  viewer: "Viewer",
};


// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export function UsersTableAdminSkeleton() {
  const t = useT();
  return (
    <div className="rounded-md border">
      <Table className={TABELA_LISTA_NO_CELULAR}>
        <TableHeader>
          <TableRow>
            {[t("E-mail"), t("Nome"), "Tenant", t("Papel"), t("Último acesso"), t("Status"), ""].map(
              (h) => (
                <TableHead key={h}>{h}</TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i}>
              {Array.from({ length: 7 }).map((__, j) => (
                <TableCell key={j}>
                  <Skeleton className="h-4 w-full max-w-[140px]" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface UsersTableAdminProps {
  data: AdminUserRow[];
  pagina: number;
  tamanho: number;
  total: number;
  totalDePaginas: number;
  carregando: boolean;
  ordem?: AdminUsersOrder;
  direcao: "asc" | "desc";
  onOrdenar: (campo: AdminUsersOrder) => void;
  onPagina: (pagina: number) => void;
  onTamanho: (tamanho: number) => void;
}

export function UsersTableAdmin({
  data,
  pagina,
  tamanho,
  total,
  totalDePaginas,
  carregando,
  ordem,
  direcao,
  onOrdenar,
  onPagina,
  onTamanho,
}: UsersTableAdminProps) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const cabecalho = (campo: AdminUsersOrder, label: string, className?: string) => (
    <TableHead
      className={className}
      aria-sort={ordem === campo ? (direcao === "asc" ? "ascending" : "descending") : "none"}
    >
      <button type="button" onClick={() => onOrdenar(campo)}>
        {label} {ordem === campo ? (direcao === "asc" ? "↑" : "↓") : "↕"}
      </button>
    </TableHead>
  );
  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-md border py-16 text-center text-muted-foreground">
        <Users size={36} weight="duotone" className="opacity-40" aria-hidden />
        <p className="text-sm font-medium">{t("Nenhum usuário encontrado")}</p>
        <p className="max-w-xs text-xs opacity-70">
          {t("Ajuste os filtros para refinar a busca.")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={CAIXA_DA_TABELA}>
        <Table className={`text-sm ${TABELA_LISTA_NO_CELULAR}`}>
          <TableHeader>
            <TableRow>
              {cabecalho("email", t("E-mail"))}
              {cabecalho("full_name", t("Nome"), "w-[160px]")}
              {cabecalho("tenant_name", "Tenant", "w-[160px]")}
              {cabecalho("role", t("Papel"), "w-[100px]")}
              {cabecalho("last_sign_in_at", t("Último acesso"), "w-[160px]")}
              {cabecalho("status", t("Status"), "w-[100px]")}
              <TableHead className="w-[60px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => (
              <TableRow key={`${row.user_id}:${row.organization_id}`}>
                <TableCell className="text-sm">{row.email ?? "—"}</TableCell>
                <TableCell className="text-sm">{row.full_name ?? "—"}</TableCell>
                <TableCell className="text-sm whitespace-nowrap" title={row.tenant_slug ?? undefined}>
                  {row.tenant_name}
                </TableCell>
                <TableCell className="text-sm">{t(ROLE_LABELS[row.role] ?? row.role)}</TableCell>
                <TableCell className="text-sm">
                  {dataDoAdmin(row.last_sign_in_at, tagDoIdioma, t("hoje"))}
                </TableCell>
                <TableCell>
                  {row.revoked_at ? (
                    <Badge variant="neutral">{t("Revogado")}</Badge>
                  ) : (
                    <Badge variant="success">{t("Ativo")}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/admin/users/${row.user_id}`}>{t("Ver")}</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Paginacao
        pagina={pagina}
        totalDePaginas={totalDePaginas}
        total={total}
        tamanho={tamanho}
        carregando={carregando}
        onPagina={onPagina}
        onTamanho={onTamanho}
      />
    </div>
  );
}
