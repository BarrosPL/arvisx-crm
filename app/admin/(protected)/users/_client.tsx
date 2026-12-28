"use client";
import { useCallback, useRef, useState } from "react";
import { CabecalhoDoAdmin } from "@/components/admin/CabecalhoDoAdmin";
import { BuscaDoAdmin } from "@/components/admin/kit-do-admin";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdminUsers, type AdminUsersFilters, type AdminUsersOrder } from "@/hooks/useAdminUsers";
import { useAdminTenantsTodos } from "@/hooks/useAdminTenants";
import { UsersTableAdmin, UsersTableAdminSkeleton } from "@/components/admin/users/UsersTableAdmin";
import { useT } from "@/hooks/i18n/useT";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function UsersClient() {
  const t = useT();
  const [filters, setFilters] = useState<AdminUsersFilters>({});
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [ordem, setOrdem] = useState<AdminUsersOrder | undefined>();
  const [direcao, setDirecao] = useState<"asc" | "desc">("asc");
  const [inputValue, setInputValue] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load tenants for the tenant select filter — TODOS, não só os 30 primeiros.
  const { data: tenantsData } = useAdminTenantsTodos();
  const tenants = (tenantsData ?? []).map((t) => ({
    id: t.id,
    slug: t.slug,
    display_name: t.display_name,
  }));

  const { data, isLoading, isError, isFetching, isPlaceholderData } = useAdminUsers(
    filters,
    pagina,
    tamanho,
    ordem,
    direcao,
  );
  const rows = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const paginaAtual = isPlaceholderData ? pagina : (data?.meta?.page ?? pagina);
  const ordenar = (campo: AdminUsersOrder) => {
    setDirecao(ordem === campo && direcao === "asc" ? "desc" : "asc");
    setOrdem(campo);
    setPagina(1);
  };

  const handleSearch = useCallback((value: string) => {
    setInputValue(value);
    setPagina(1);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setFilters((prev) => ({ ...prev, q: value || undefined }));
    }, 300);
  }, []);

  const handleTenant = useCallback((value: string) => {
    setPagina(1);
    setFilters((prev) => ({
      ...prev,
      tenant_id: value === "all" ? undefined : value,
    }));
  }, []);

  const handleRole = useCallback((value: string) => {
    setPagina(1);
    setFilters((prev) => ({
      ...prev,
      role: value === "all" ? undefined : (value as AdminUsersFilters["role"]),
    }));
  }, []);

  return (
    <div className="space-y-6">
      <CabecalhoDoAdmin
        titulo={t("Usuários")}
        sub={
          isLoading || isPlaceholderData
            ? t("Carregando...")
            : `${total} ${total !== 1 ? t("usuários") : t("usuário")}`
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <BuscaDoAdmin
          rotulo={t("Buscar usuários")}
          exemplo={t("Buscar por email ou nome...")}
          valor={inputValue}
          aoMudar={handleSearch}
        />

        <Select
          value={filters.tenant_id ?? "all"}
          onValueChange={handleTenant}
        >
          <SelectTrigger className="w-auto gap-3 lg:h-9 lg:text-[15px]" aria-label={t("Filtrar por tenant")}>
            <SelectValue placeholder="Tenant" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("Todos os tenants")}</SelectItem>
            {tenants.map((tenant) => (
              <SelectItem key={tenant.id} value={tenant.id}>
                {tenant.display_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.role ?? "all"} onValueChange={handleRole}>
          <SelectTrigger className="w-auto gap-3 lg:h-9 lg:text-[15px]" aria-label={t("Filtrar por role")}>
            <SelectValue placeholder={t("Papel")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("Todos os roles")}</SelectItem>
            <SelectItem value="admin">{t("Admin")}</SelectItem>
            <SelectItem value="manager">{t("Manager")}</SelectItem>
            <SelectItem value="agent">{t("Agente")}</SelectItem>
            <SelectItem value="viewer">{t("Viewer")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {isLoading || isPlaceholderData ? (
        <UsersTableAdminSkeleton />
      ) : isError ? (
        <p role="alert">{t("Erro ao carregar usuários.")}</p>
      ) : (
        <UsersTableAdmin
          data={rows}
          pagina={paginaAtual}
          tamanho={tamanho}
          total={total}
          totalDePaginas={data?.meta?.total_pages ?? 1}
          carregando={isFetching}
          ordem={ordem}
          direcao={direcao}
          onOrdenar={ordenar}
          onPagina={setPagina}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
        />
      )}
    </div>
  );
}
