/**
 * Textos do Módulo Financeiro (fase 1, telas aprovadas pelo Lucas em 30/12/2026):
 * fornecedores, saldo por conta e as recusas das rotas novas.
 */
export const TEXTOS_FINANCEIRO = {
  // Rotas (app/api/v1/financeiro/catalogo/[tipo] e lib/financeiro).
  "A categoria padrão precisa ser um plano de contas de saída desta organização.": {
    es: "La categoría predeterminada debe ser un plan de cuentas de salida de esta organización.",
    en: "The default category must be an outgoing chart-of-accounts entry of this organization.",
  },
  "Fornecedor não encontrado nesta organização.": {
    es: "Proveedor no encontrado en esta organización.",
    en: "Supplier not found in this organization.",
  },
  "Fornecedor só vale para lançamento de saída (a pagar).": {
    es: "El proveedor solo vale para movimientos de salida (por pagar).",
    en: "A supplier only applies to outgoing entries (payables).",
  },
} as const;
