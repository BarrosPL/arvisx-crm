import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import type { AlertItem as AlertItemType } from "@/app/api/v1/admin/dashboard/kpis/route";
import { AlertsBanner } from "./AlertsBanner";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (key: string) => key }));

it("lets the operator open every alert returned by the dashboard", () => {
  const alerts = Array.from({ length: 20 }, (_, i): AlertItemType => {
    const tenantId = `synthetic-${i + 1}`;
    return {
      id: `alert-${tenantId}`,
      tenant_id: tenantId,
      tenant_name: `Example tenant ${i + 1}`,
      severity: i < 5 ? "critical" : "warning",
      kind: "tenant_pending_overflow",
      message: "Pending conversations",
      link: `/admin/tenants/${tenantId}/health`,
      created_at: "2026-12-26T10:00:00Z",
    };
  });
  render(<AlertsBanner alerts={alerts} />);

  expect(screen.getByText("20 alertas")).toBeInTheDocument();
  // ArvisX: no desenho do protótipo cada alerta é um link (<Link href>) e não um
  // botão com router.push; a prova é a mesma: os 20 alertas aparecem e cada um
  // (inclusive depois do 10º) leva à página do alerta.
  const items = screen.getAllByRole("link");
  expect(items).toHaveLength(20);
  for (const [i, alert] of alerts.entries()) {
    expect(within(items[i]!).getByText(alert.tenant_name)).toBeInTheDocument();
    expect(items[i]).toHaveAttribute("href", alert.link);
  }
});
