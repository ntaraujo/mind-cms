import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { calcularDashboardMock } from "../../mind-cms/packages/mock/src/metricas";

const painel = host({
  open: () => ({}),
  act: (_app, action: { inicio: string; fim: string }) =>
    calcularDashboardMock(
      "empresa-lumen",
      {
        ...action,
        jornadaId: null,
        empresaId: null,
      },
      false,
    ),
  observe: () => ({}),
});

export default test({
  id: "presencas-inscritos",
  maxSteps: 1,
  hosts: { painel },
  choices: () => [
    choice({
      inicio: "2026-11-18T00:00:00.000Z",
      fim: "2026-11-21T23:59:59.000Z",
    }),
    choice({
      inicio: "2026-12-06T00:00:00.000Z",
      fim: "2026-12-09T23:59:59.000Z",
    }),
  ],
  act: (w, a) => w.hosts.painel.send(a),
  reply: (_w, _sent, reply) => {
    for (const evento of reply.eventos) {
      assert(
        evento.presentes <= evento.inscritos,
        "presentes-sao-inscritos",
        `presentes=${evento.presentes}; inscritos=${evento.inscritos}`,
      );
    }
  },
});
