import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { resolverCadeiasConfiguracao } from "../../mind-cms/packages/contrato/src/configuracao";

const inicio = Date.parse("2026-01-01T00:00:00.000Z");
const alvos = [
  { camada: "global" },
  { camada: "empresa", empresaId: "empresa-ficticia" },
  { camada: "turma", empresaId: "empresa-ficticia", turmaId: "turma-ficticia" },
  { camada: "aluno", empresaId: "empresa-ficticia", alunoId: "aluno-ficticio" },
];

const app = host({
  open: (ctx) => ({
    registros: [],
    agora: inicio,
    defeito: ctx.bug === "ignora-expiracao",
  }),
  act: (app, action) => {
    if (action.op === "tempo") {
      app.agora = inicio + 1000;
    } else {
      app.registros = app.registros.filter(
        (r) => r.alvo.camada !== alvos[action.nivel].camada,
      );
      if (action.op === "gravar") {
        app.registros.push({
          id: `id-${action.nivel}`,
          alvo: alvos[action.nivel],
          dado: { chave: "metaSemanalPadrao", valor: action.nivel + 1 },
          origem: { tipo: "codigo" },
          expiraEm: action.expira ? "2026-01-01T00:00:01.000Z" : null,
          textoVisivel: null,
        });
      }
    }
    return null;
  },
  observe: (app) => ({
    registros: app.registros,
    agora: app.agora,
    resultado: resolverCadeiasConfiguracao(
      "metaSemanalPadrao",
      app.registros,
      app.defeito ? inicio : app.agora,
    ),
  }),
});

export default test({
  id: "configuracao-camadas",
  bug: "ignora-expiracao",
  maxSteps: 12,
  hosts: { app },
  choices: () => [
    ...alvos.flatMap((_, nivel) => [
      choice({ op: "gravar", nivel, expira: false }),
      choice({ op: "gravar", nivel, expira: true }),
      choice({ op: "remover", nivel }),
    ]),
    choice({ op: "tempo" }),
  ],
  act: (world, action) => world.hosts.app.send(action),
  check: (world) => {
    const { registros, agora, resultado } = world.snapshots.app;
    const vigentes = registros.filter(
      (r) => r.expiraEm === null || Date.parse(r.expiraEm) > agora,
    );
    const ordem = ["global", "empresa", "turma", "aluno"];
    const camadas = ordem.filter((camada) =>
      vigentes.some((r) => r.alvo.camada === camada),
    );
    assert(resultado.length === 1, "uma-cadeia-escalar");
    const cadeia = resultado[0].cadeia;
    assert(
      JSON.stringify(cadeia.map((r) => r.alvo.camada)) ===
        JSON.stringify(["padrao", ...camadas]),
      "cadeia-em-ordem",
    );
    const nivel =
      camadas.length === 0 ? -1 : ordem.indexOf(camadas[camadas.length - 1]);
    assert(
      resultado[0].vencedora.dado.valor === (nivel === -1 ? 2 : nivel + 1),
      "mais-especifica-vence",
    );
  },
});
