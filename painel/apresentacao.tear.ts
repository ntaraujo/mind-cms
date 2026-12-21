import { fileURLToPath } from "node:url";
import { plugin } from "bun";
import { createRequire } from "node:module";
import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { calcularDashboardMock } from "../../mind-cms/packages/mock/src/metricas";

const ui = fileURLToPath(
  new URL("../../mind-cms/packages/ui", import.meta.url),
).replaceAll("\\", "/");
plugin({
  name: "expor-componente-real-para-modelo-externo",
  setup(build) {
    build.onResolve({ filter: /^@\// }, ({ path }) => ({
      path: `${ui}/src/${path.slice(2)}`,
    }));
    build.onLoad(
      { filter: /routes[/\\]admin[/\\]dashboard\.tsx$/ },
      async ({ path }) => {
        const fonte =
          process.env.PAINEL_BASE === "1"
            ? await Bun.file(
                new URL("./dashboard-base.txt", import.meta.url),
              ).text()
            : await Bun.file(path).text();
        return {
          loader: "tsx",
          contents: `${fonte}\nexport { InscritosEPresentes };`,
        };
      },
    );
  },
});

const { InscritosEPresentes } = await import(
  `${ui}/src/routes/admin/dashboard.tsx`
);
const requireUi = createRequire(`${ui}/package.json`);
const React = requireUi("react");
const { renderToStaticMarkup } = requireUi("react-dom/server");
const filtro = {
  inicio: "2026-11-18T00:00:00.000Z",
  fim: "2026-11-21T23:59:59.000Z",
  jornadaId: null,
  empresaId: null,
};
const eventoMock = calcularDashboardMock("empresa-lumen", filtro, false)
  .eventos[0];
if (!eventoMock) throw new Error("Evento esperado ausente");
const evento = {
  id: eventoMock.eventoId,
  jornadaId: "jornada-flow",
  titulo: "Encontro fictício",
  inicio: "2026-11-20T14:00:00.000Z",
};
const jornada = { id: "jornada-flow", nome: "Flow", pilar: "flow" };

const painel = host({
  open: () => ({}),
  act: (_app, a: { inscritos: number; presentes: number }) =>
    renderToStaticMarkup(
      React.createElement(InscritosEPresentes, {
        presencas: [{ eventoId: evento.id, ...a }],
        eventos: [evento],
        jornadas: [jornada],
      }),
    ),
  observe: () => ({}),
});

export default test({
  id: "contagens-independentes-renderizadas",
  maxSteps: 1,
  hosts: { painel },
  choices: () => [
    choice({
      inscritos: eventoMock.inscritos,
      presentes: eventoMock.presentes,
    }),
    choice({ inscritos: 9, presentes: 0 }),
    choice({ inscritos: 1, presentes: 1 }),
  ],
  act: (w, a) => w.hosts.painel.send(a),
  reply: (_w, sent, html) => {
    const { inscritos, presentes } = sent.action;
    const inscricao =
      inscritos === 1 ? "inscrição confirmada" : "inscrições confirmadas";
    const presenca =
      presentes === 1 ? "presença registrada" : "presenças registradas";
    assert(
      html.includes(
        `>${inscritos}</span><span class="text-sm text-muted-foreground">${inscricao}</span>`,
      ),
      "inscricoes-renderizadas",
    );
    assert(
      html.includes(
        `>${presentes}</span><span class="text-sm text-muted-foreground">${presenca}</span>`,
      ),
      "presencas-renderizadas",
    );
    assert(!html.includes("presentes de"), "sem-razao-entre-coortes");
  },
});
