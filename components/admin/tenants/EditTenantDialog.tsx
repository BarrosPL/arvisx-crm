"use client";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TenantForm } from "@/app/app/settings/tenant/_form";
import { useUpdateTenantData } from "@/hooks/useUpdateTenantData";
import type { TenantOrganization } from "@/hooks/useTenantDetail";
import { useT } from "@/hooks/i18n/useT";
import type { TenantInput } from "@/lib/schemas/settings";

interface EditTenantDialogProps {
  open: boolean;
  onClose: () => void;
  organization: TenantOrganization;
}

/** Os valores atuais do tenant no formato do `TenantForm` (mesmo schema de Configurações › Empresa). */
function valoresIniciais(o: TenantOrganization): TenantInput {
  return {
    display_name: o.display_name,
    // Vazia fica vazia: o formulário exige a razão social e o admin a preenche.
    legal_name: o.legal_name ?? "",
    cnpj: o.cnpj,
    country: o.country ?? "BR",
    timezone: o.timezone ?? "America/Sao_Paulo",
    locale: (o.locale ?? "pt-BR") as TenantInput["locale"],
    currency: (o.currency ?? "BRL") as TenantInput["currency"],
    media_retention_days: o.media_retention_days ?? 180,
    // `true` é o padrão do banco (0557): ligado salvo quem desligou.
    media_retention_enforced: o.media_retention_enforced ?? true,
    dpo_email: o.dpo_email,
    privacy_policy_url: o.privacy_policy_url,
  };
}

/**
 * Edição dos dados cadastrais pelo admin da plataforma: o MESMO formulário que
 * o admin do tenant usa em Configurações › Empresa, gravando pela rota do admin.
 * O e-mail de login das pessoas não é dado da empresa — ele se troca na lista
 * de membros, ao lado.
 */
export function EditTenantDialog({ open, onClose, organization }: EditTenantDialogProps) {
  const t = useT();
  const salvar = useUpdateTenantData(organization.id);

  return (
    // `tenant-editar` do protótipo é gaveta (`kind: 'drawer'`) com o título
    // "Editar dados" — na lista e na ficha do tenant.
    <Sheet
      open={open}
      onOpenChange={(aberto) => {
        if (!aberto) onClose();
      }}
    >
      <SheetContent className="overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t("Editar dados")}</SheetTitle>
          <SheetDescription>
            {t("Os mesmos dados que o administrador da empresa vê em Configurações › Empresa.")}
          </SheetDescription>
        </SheetHeader>
        {open && (
          <TenantForm initial={valoresIniciais(organization)} onSave={salvar} onSaved={onClose} />
        )}
      </SheetContent>
    </Sheet>
  );
}
