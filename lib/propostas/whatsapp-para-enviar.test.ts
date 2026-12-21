import { describe, expect, it } from "vitest";

import { temWhatsAppConectado } from "./whatsapp-para-enviar";

describe("temWhatsAppConectado", () => {
  it("resposta que não é lista: não sabe (null), nunca 'não há'", () => {
    expect(temWhatsAppConectado(undefined)).toBeNull();
    expect(temWhatsAppConectado({ id: "p1" })).toBeNull();
  });

  it("lista vazia: nenhum número conectado", () => {
    expect(temWhatsAppConectado([])).toBe(false);
  });

  it("um número WORKING basta", () => {
    expect(temWhatsAppConectado([{ status: "STOPPED" }, { status: "WORKING", metadata: null }])).toBe(true);
  });

  it("caído, conectando ou pausado pelo operador não conta", () => {
    expect(temWhatsAppConectado([{ status: "FAILED" }, { status: "SCAN_QR_CODE" }])).toBe(false);
    expect(temWhatsAppConectado([{ status: "WORKING", metadata: { disabled: true } }])).toBe(false);
  });
});
