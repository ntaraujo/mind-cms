import { choice, expect, host, test } from "@anomaly/tear/mbt";
import { linkEmHorario } from "../../mind-cms/packages/contrato/src/eventos-ao-vivo.ts";

const inicio = Date.parse("2026-01-01T12:00:00.000Z");
const fim = inicio + 3_600_000;
const sessao = {
  inicio: new Date(inicio).toISOString(),
  fim: new Date(fim).toISOString(),
};
const momentos = [-900001, -900000, -1, 0, 3599999, 3600000, 3600001];
type Acao = { instante: number };

const horario = host({
  open: () => ({
    resultados: [] as { instante: number; permitido: boolean }[],
  }),
  act: (app, acao: Acao, ctx) => {
    const permitido =
      ctx.bug === "limite-final-inclusivo" && acao.instante === 3600000
        ? true
        : linkEmHorario(sessao, inicio + acao.instante);
    app.resultados.push({ instante: acao.instante, permitido });
    return permitido;
  },
  observe: (app) => ({ resultados: app.resultados }),
});

export default test({
  id: "limites-link",
  bug: "limite-final-inclusivo",
  maxSteps: 10,
  concurrency: 2,
  hosts: { horario },
  choices: () => momentos.map((instante) => choice<Acao>({ instante })),
  act: (w, acao) => w.hosts.horario.send(acao),
  check: (w) => {
    for (const resultado of w.snapshots.horario.resultados) {
      expect(resultado.permitido, "limites-de-acesso").toEqual(
        resultado.instante >= -900000 && resultado.instante < 3600000,
      );
    }
  },
});
