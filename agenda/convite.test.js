import { expect } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { convitePorSessao } from "../../mind-cms/packages/ui/src/lib/eventos.ts";

const evento = {
  id: "evento-demo",
  jornadaId: "flow",
  titulo: "Foco",
  inicio: "2026-12-21T13:00:00Z",
  duracaoMinutos: 60,
  modalidade: "presencial",
  local: "Auditório",
};
const sessao = {
  id: "sessao-demo",
  eventoId: evento.id,
  titulo: "Aula",
  inicio: evento.inicio,
  fim: "2026-12-21T14:00:00Z",
  jornadaId: evento.jornadaId,
  cursoId: "curso-demo",
  aulaId: "aula-demo",
  modalidade: "presencial",
  sala: "Azul",
  gravacaoId: null,
};
propTest(
  "um VEVENT por sessão",
  property(gen.int({ min: 1, max: 18 }), (total) => {
    const sessoes = Array.from({ length: total }, (_, i) => ({
      ...sessao,
      id: `sessao-${i}`,
    }));
    const linhas = convitePorSessao(evento, sessoes).split("\r\n");
    expect(linhas.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(total);
    expect(linhas.filter((l) => l === "END:VEVENT")).toHaveLength(total);
  }),
);
propTest(
  "texto de título preserva linhas iCalendar",
  property(gen.constantFrom(" ", ",", ";", "\n", "\r\n"), (separador) => {
    const ics = convitePorSessao(
      { ...evento, titulo: `Foco${separador}hoje` },
      [sessao],
    );
    expect(ics.replaceAll("\r\n", "")).not.toMatch(/[\n\r]/);
    expect(ics.split("\r\n").filter((l) => l === "hoje · Aula")).toHaveLength(
      0,
    );
  }),
);
