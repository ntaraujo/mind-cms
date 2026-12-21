import { createRequire } from "node:module";
import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { criarDefinidores } from "../../mind-cms/packages/mock/src/contexto";
import { criarMockConfiguracao } from "../../mind-cms/packages/mock/src/configuracao";
import { SaidaEventos } from "../../mind-cms/packages/mock/src/saida";

const require = createRequire(
  new URL("../../mind-cms/packages/mock/package.json", import.meta.url),
);
const { createRouterClient } = require("@orpc/server");
const empresaId = "empresa-teste-tear";
const alunoId = "aluno-teste-tear";
const alvo = [
  { camada: "global" },
  { camada: "empresa", empresaId },
  { camada: "turma", empresaId, turmaId: "turma-teste" },
  { camada: "trilha", empresaId, trilhaId: "trilha-teste" },
  { camada: "aluno", empresaId, alunoId },
];
const contextos = [
  { empresaId, recorte: { camada: "turma", id: "turma-teste" }, alunoId },
  { empresaId, recorte: { camada: "trilha", id: "trilha-teste" }, alunoId },
];
const chave = "regraRecomendacao";

const app = host({
  open: (ctx) => {
    const saida = new SaidaEventos((falha) => {
      throw falha.causa;
    });
    const definidores = criarDefinidores({
      autenticado: () => ({
        usuarioId: "plataforma-teste",
        empresaId,
        papeis: ["plataforma"],
      }),
      chaveApi: () => null,
      servico: () => null,
    });
    const mock = criarMockConfiguracao(
      definidores,
      saida,
      new Date("2026-01-01T00:00:00.000Z"),
    );
    return {
      cliente: createRouterClient(mock.router),
      saida,
      defeito: ctx.bug === "oculta-aluno",
    };
  },
  act: async ({ cliente, saida }, acao) => {
    const filtro = { chave, alvo: alvo[acao.nivel] };
    const anteriores = await cliente.sobrescritas(filtro);
    const anterior = anteriores[0];
    const quantidade = saida.eventos.length;
    if (acao.op === "gravar") {
      const entrada = {
        alvo: alvo[acao.nivel],
        dado: { chave, valor: acao.valor },
        expiraEm: acao.vencida
          ? "2000-01-01T00:00:00.000Z"
          : "2099-01-01T00:00:00.000Z",
        textoVisivel: acao.valor,
      };
      const gravada = await cliente.gravarSobrescrita(entrada);
      assert(gravada.dado.valor === acao.valor, "gravar-retorna-valor");
      assert(
        anterior === undefined || gravada.id === anterior.id,
        "gravar-preserva-id",
      );
      const identica =
        anterior !== undefined &&
        anterior.dado.valor === acao.valor &&
        anterior.expiraEm === entrada.expiraEm &&
        anterior.textoVisivel === acao.valor;
      assert(
        saida.eventos.length === quantidade + (identica ? 0 : 1),
        "evento-gravacao",
      );
    } else if (acao.op === "remover") {
      const removida = await cliente.removerSobrescrita({
        id: anterior === undefined ? "id-inexistente" : anterior.id,
        alvo: alvo[acao.nivel],
      });
      assert(
        removida.removida === (anterior !== undefined),
        "remocao-resposta",
      );
      assert(
        saida.eventos.length === quantidade + (anterior === undefined ? 0 : 1),
        "evento-remocao",
      );
    } else {
      await cliente.cadeia({ chave, contexto: contextos[acao.contexto] });
      assert(saida.eventos.length === quantidade, "leitura-sem-evento");
    }
    return null;
  },
  observe: async ({ cliente, defeito }) => {
    const registros = await Promise.all(
      alvo.map((alvo) => cliente.sobrescritas({ chave, alvo })),
    );
    const cadeias = await Promise.all(
      contextos.map((contexto) => cliente.cadeia({ chave, contexto })),
    );
    return {
      registros: registros.map((grupo) =>
        grupo.map(({ dado, alvo, expiraEm, textoVisivel }) => ({
          dado,
          alvo,
          expiraEm,
          textoVisivel,
        })),
      ),
      cadeias: cadeias.map((grupo) =>
        grupo.map(({ vencedora, cadeia }) => ({
          vencedora: { camada: vencedora.alvo.camada, dado: vencedora.dado },
          cadeia: cadeia
            .filter(({ alvo }) => !defeito || alvo.camada !== "aluno")
            .map(({ alvo, dado, textoVisivel }) => ({
              camada: alvo.camada,
              dado,
              textoVisivel,
            })),
        })),
      ),
    };
  },
});

export default test({
  id: "mock-configuracao-rotas",
  bug: "oculta-aluno",
  maxSteps: 14,
  hosts: { app },
  choices: () => [
    ...alvo.flatMap((_, nivel) => [
      choice({ op: "gravar", nivel, valor: "primeira", vencida: false }),
      choice({ op: "gravar", nivel, valor: "segunda", vencida: false }),
      choice({ op: "gravar", nivel, valor: "vencida", vencida: true }),
      choice({ op: "remover", nivel }),
    ]),
    choice({ op: "ler", nivel: 0, contexto: 0 }),
    choice({ op: "ler", nivel: 0, contexto: 1 }),
  ],
  act: (world, acao) => world.hosts.app.send(acao),
  check: (world) => {
    const { registros, cadeias } = world.snapshots.app;
    for (let i = 0; i < contextos.length; i++) {
      const indices = i === 0 ? [0, 1, 2, 4] : [0, 1, 3, 4];
      const vigentes = indices.flatMap((indice) =>
        registros[indice].filter(
          (r) => r.expiraEm !== "2000-01-01T00:00:00.000Z",
        ),
      );
      const resultado = cadeias[i];
      assert(resultado.length === 1, "uma-cadeia-por-contexto");
      assert(
        JSON.stringify(resultado[0].cadeia.map((p) => p.camada)) ===
          JSON.stringify(["padrao", ...vigentes.map((r) => r.alvo.camada)]),
        "precedencia-e-validade",
      );
      const esperada =
        vigentes.length === 0 ? null : vigentes[vigentes.length - 1].dado.valor;
      assert(
        resultado[0].vencedora.dado.valor === esperada,
        "vencedora-mais-especifica",
      );
      assert(
        JSON.stringify(
          resultado[0].cadeia.slice(1).map((p) => p.textoVisivel),
        ) === JSON.stringify(vigentes.map((r) => r.textoVisivel)),
        "textos-da-cadeia",
      );
    }
  },
});
