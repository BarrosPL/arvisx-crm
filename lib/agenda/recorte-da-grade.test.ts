import { describe, expect, it } from "vitest";

import { MAXIMO_DE_DIAS } from "./consulta";
import { diasDoRecorte, recorteDaGrade, recorteDoHistorico } from "./recorte-da-grade";

/**
 * As datas do vermelho de 2026-09-24. Montadas em hora LOCAL (como a
 * `ancoraLocalDoDia` monta), para o teste valer em qualquer fuso de máquina.
 */
const dia = (a: number, m: number, d: number, h = 0) => new Date(a, m - 1, d, h);

describe("recorteDaGrade", () => {
  it("visão Mês busca os dias do mês vizinho que ela desenha (30/09 na grade de outubro)", () => {
    // Quinta 24/09 + 7 = âncora em 01/10; o compromisso é na quarta 30/09.
    const { de, ate } = recorteDaGrade("mes", dia(2026, 10, 1, 12));
    expect(de).toEqual(dia(2026, 9, 27)); // domingo da primeira linha
    expect(ate).toEqual(dia(2026, 11, 8)); // seis semanas depois, exclusivo
    const compromisso = dia(2026, 9, 30, 15);
    expect(compromisso >= de && compromisso < ate).toBe(true);
  });

  it("semana vai de domingo a domingo", () => {
    expect(recorteDaGrade("semana", dia(2026, 10, 1, 12))).toEqual({
      de: dia(2026, 9, 27),
      ate: dia(2026, 10, 4),
    });
  });

  it("dia é o próprio dia", () => {
    expect(recorteDaGrade("dia", dia(2026, 10, 1, 12))).toEqual({
      de: dia(2026, 10, 1),
      ate: dia(2026, 10, 2),
    });
  });
});

describe("diasDoRecorte", () => {
  it("devolve o primeiro e o último dia desenhados em cada visão", () => {
    const ancora = dia(2026, 10, 1, 12);
    expect(diasDoRecorte("dia", ancora)).toEqual({ de: "2026-10-01", ate: "2026-10-01" });
    expect(diasDoRecorte("semana", ancora)).toEqual({ de: "2026-09-27", ate: "2026-10-03" });
    expect(diasDoRecorte("mes", ancora)).toEqual({ de: "2026-09-27", ate: "2026-11-07" });
  });
});

describe("recorteDoHistorico", () => {
  // O defeito (CI de 25/12/2026, agenda-remarcar-e-cancelar): a página própria
  // do Histórico buscava a SEMANA de hoje, e não tem navegação de semana. O
  // compromisso da semana seguinte nunca aparecia em "Próximos" — e não havia
  // como cancelar nem remarcar pela lista o que não é desta semana.
  it("alcança a semana seguinte e os próximos meses, e começa onde a semana começa", () => {
    const hoje = dia(2026, 12, 24, 12); // quinta
    const { de, ate } = recorteDoHistorico(hoje);
    for (const quando of [dia(2026, 12, 29, 10), dia(2027, 2, 10, 10), dia(2026, 12, 21, 10)]) {
      expect(quando >= de && quando < ate).toBe(true);
    }
    const semana = recorteDaGrade("semana", hoje);
    // O começo é o mesmo da semana: recuar faria os passados ocuparem o teto
    // de linhas da rota antes dos próximos.
    expect(de).toEqual(semana.de);
    expect(ate > semana.ate).toBe(true);
  });

  // O segundo vermelho (mesmo CI): a primeira versão buscava 120 dias, a rota
  // recusa acima de MAXIMO_DE_DIAS com 422, e a lista congelava na semente do
  // servidor — cancelar e remarcar não repintavam a tela. Todo dia da semana
  // como "hoje", porque o recuo até o domingo varia de 0 a 6 dias.
  it("cabe no teto de dias da rota, em qualquer dia da semana", () => {
    for (let d = 20; d <= 26; d++) {
      const { de, ate } = recorteDoHistorico(dia(2026, 12, d, 12));
      expect(ate.getTime() - de.getTime()).toBeLessThanOrEqual(MAXIMO_DE_DIAS * 86_400_000);
    }
  });
});
