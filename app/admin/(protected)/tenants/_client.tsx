"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Plus } from "@/lib/ui/icons";
import { CabecalhoDoAdmin } from "@/components/admin/CabecalhoDoAdmin";
import { TenantsFilters } from "@/components/admin/tenants/TenantsFilters";
import { TenantsTable, TenantsTableSkeleton } from "@/components/admin/tenants/TenantsTable";
import {
  useAdminTenantsPage,
  type AdminTenantsFilters,
  type AdminTenantsOrder,
} from "@/hooks/useAdminTenants";
import { useT } from "@/hooks/i18n/useT";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";

export function TenantsClient() {
  const t = useT();
  const [filters, setFilters] = useState<AdminTenantsFilters>({});

  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [ordem, setOrdem] = useState<AdminTenantsOrder | undefined>();
  const [direcao, setDirecao] = useState<"asc" | "desc">("asc");
  const { data, isLoading, isError, isFetching, isPlaceholderData } = useAdminTenantsPage(
    filters,
    pagina,
    tamanho,
    ordem,
    direcao,
  );
  const rows = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const paginaAtual = isPlaceholderData ? pagina : (data?.meta?.page ?? pagina);
  const ordenar = (campo: AdminTenantsOrder) => {
    setDirecao(ordem === campo && direcao === "asc" ? "desc" : "asc");
    setOrdem(campo);
    setPagina(1);
  };

  return (
    <div className="space-y-6">
      <CabecalhoDoAdmin
        titulo={t("Tenants")}
        sub={isLoading || isPlaceholderData ? t("Carregando...") : `${total} tenant${total !== 1 ? "s" : ""}`}
        acoes={
          <AcaoPrincipalNoCelular testId="rodape-dos-tenants">
            <Button asChild className="shrink-0">
              <Link href="/admin/tenants/new">
                <Plus size={16} aria-hidden />
                {t("Novo tenant")}
              </Link>
            </Button>
          </AcaoPrincipalNoCelular>
        }
      />

      {/* Filters */}
      <TenantsFilters
        filters={filters}
        onChange={(f) => {
          setPagina(1);
          setFilters(f);
        }}
      />

      {/* Table */}
      {isLoading || isPlaceholderData ? (
        <TenantsTableSkeleton />
      ) : isError ? (
        <p role="alert">{t("Erro ao carregar tenants.")}</p>
      ) : (
        <TenantsTable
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
