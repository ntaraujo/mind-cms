import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { resolverCadeiasConfiguracao } from "../../mind-cms/packages/contrato/src/configuracao";

const agora = Date.parse("2026-01-01T00:00:00.000Z");
const alvos = [
  { camada: "global" },
  { camada: "empresa", empresaId: "empresa-ficticia" },
  {
    camada: "trilha",
    empresaId: "empresa-ficticia",
    trilhaId: "trilha-ficticia",
  },
  { camada: "aluno", empresaId: "empresa-ficticia", alunoId: "aluno-ficticio" },
];
const objetos = [
  { tipo: "curso", cursoId: "um" },
  { tipo: "curso", cursoId: "dois" },
  { tipo: "jornada", jornadaId: "um" },
];

const app = host({
  open: () => ({ registros: [] }),
  act: (app, action) => {
    const id = `${action.nivel}-${action.objeto}`;
    app.registros = app.registros.filter((r) => r.id !== id);
    if (action.op === "gravar") {
      app.registros.push({
        id,
        alvo: alvos[action.nivel],
        dado: {
          chave: "prioridadeTrilha",
          valor: { objeto: objetos[action.objeto], prioridade: action.nivel },
        },
        origem: { tipo: "codigo" },
        expiraEm: action.expirado ? "2025-12-31T23:59:59.000Z" : null,
        textoVisivel: null,
      });
    }
    return null;
  },
  observe: (app) => ({
    registros: app.registros,
    resultado: resolverCadeiasConfiguracao(
      "prioridadeTrilha",
      app.registros,
      agora,
    ),
  }),
});

export default test({
  id: "configuracao-atribuicoes",
  maxSteps: 15,
  hosts: { app },
  choices: () =>
    alvos.flatMap((_, nivel) =>
      objetos.flatMap((_, objeto) => [
        choice({ op: "gravar", nivel, objeto, expirado: false }),
        choice({ op: "gravar", nivel, objeto, expirado: true }),
        choice({ op: "remover", nivel, objeto }),
      ]),
    ),
  act: (world, action) => world.hosts.app.send(action),
  check: (world) => {
    const { registros, resultado } = world.snapshots.app;
    const vigentes = registros.filter((r) => r.expiraEm === null);
    const objetosPresentes = objetos.filter((objeto) =>
      vigentes.some(
        (r) => JSON.stringify(r.dado.valor.objeto) === JSON.stringify(objeto),
      ),
    );
    assert(
      resultado.length === objetosPresentes.length,
      "uma-cadeia-por-objeto",
    );
    for (const objeto of objetosPresentes) {
      const cadeia = resultado.find(
        (r) =>
          JSON.stringify(r.vencedora.dado.valor.objeto) ===
          JSON.stringify(objeto),
      );
      assert(cadeia !== undefined, "objeto-preservado");
      const correspondentes = vigentes.filter(
        (r) => JSON.stringify(r.dado.valor.objeto) === JSON.stringify(objeto),
      );
      const niveis = correspondentes
        .map((r) => alvos.findIndex((a) => a.camada === r.alvo.camada))
        .sort((a, b) => a - b);
      assert(
        JSON.stringify(cadeia.cadeia.map((r) => r.dado.valor.prioridade)) ===
          JSON.stringify(niveis),
        "cadeia-por-objeto-em-ordem",
      );
      assert(
        cadeia.vencedora.dado.valor.prioridade === niveis[niveis.length - 1],
        "vencedora-por-objeto",
      );
    }
  },
});
