import { assert, choice, expect, host, test } from "@anomaly/tear/mbt";
import { createRequire } from "node:module";
import { criarDefinidores } from "../../mind-cms/packages/mock/src/contexto.ts";
import { criarMockEventosAoVivo } from "../../mind-cms/packages/mock/src/eventos-ao-vivo.ts";

const requireMock = createRequire(
  new URL("../../mind-cms/packages/mock/src/contexto.ts", import.meta.url),
);
const { createRouterClient } = await import(
  requireMock.resolve("@orpc/server")
);
const empresaId = "empresa-lumen";
const eventoId = "evento-conversas-ao-vivo";
const usuarioId = "usuario-marina";
const aluno = { empresaId, usuarioId, papeis: ["aluno"] };
const plataforma = {
  empresaId,
  usuarioId: "usuario-plataforma",
  papeis: ["plataforma"],
};

type Acao = { op: "credenciar" | "qr-invalido" | "evento-incorreto" | "ler" };

const credenciamento = host({
  open: async () => {
    let contexto = aluno;
    const definidores = criarDefinidores({
      autenticado: () => contexto,
      chaveApi: () => null,
      servico: () => null,
    });
    const router = criarMockEventosAoVivo(
      definidores,
      () => ({ jornadas: ["jornada-flow"], cursos: [] }),
      () => {},
      () => {},
      () => true,
      async () => true,
      async () => null,
    );
    const cliente = createRouterClient(router);
    const ingresso = await cliente.ingresso({ eventoId });
    return {
      cliente,
      ingresso,
      definirPapel: (op: string) => {
        contexto = op === "ler" ? aluno : plataforma;
      },
      resultados: [] as { op: string; valor: object | string }[],
    };
  },
  act: async (app, acao: Acao) => {
    try {
      app.definirPapel(acao.op);
      const valor =
        acao.op === "ler"
          ? await app.cliente.ingresso({ eventoId })
          : await app.cliente.credenciar({
              empresaId,
              eventoId:
                acao.op === "evento-incorreto"
                  ? "evento-inexistente"
                  : eventoId,
              codigoQr:
                acao.op === "qr-invalido"
                  ? "00000000-0000-4000-8000-000000000000"
                  : app.ingresso.codigoQr,
            });
      app.resultados.push({ op: acao.op, valor });
    } catch (error) {
      app.resultados.push({ op: acao.op, valor: error.code });
    }
    return null;
  },
  observe: (app) => ({ resultados: app.resultados }),
});

export default test({
  id: "credenciamento-mock",
  maxSteps: 10,
  hosts: { credenciamento },
  choices: () => [
    choice<Acao>({ op: "credenciar" }),
    choice<Acao>({ op: "qr-invalido" }),
    choice<Acao>({ op: "evento-incorreto" }),
    choice<Acao>({ op: "ler" }),
  ],
  act: (w, acao) => w.hosts.credenciamento.send(acao),
  check: (w) => {
    const resultados = w.snapshots.credenciamento.resultados;
    const credenciais = resultados.filter((r) => r.op === "credenciar");
    let primeiro = null;
    for (const resultado of resultados) {
      if (
        resultado.op === "qr-invalido" ||
        resultado.op === "evento-incorreto"
      ) {
        expect(resultado.valor, "ingresso-inexistente").toEqual(
          "NAO_ENCONTRADO",
        );
      }
      if (resultado.op === "credenciar") {
        assert(
          typeof resultado.valor === "object",
          "credenciamento-retorna-ingresso",
        );
        assert(
          typeof resultado.valor.credenciadoEm === "string",
          "credenciamento-registra-data",
        );
        primeiro = resultado.valor;
      }
      if (resultado.op === "ler" && primeiro !== null) {
        expect(resultado.valor, "leitura-reflete-credenciamento").toEqual(
          primeiro,
        );
      }
    }
    for (const resultado of credenciais) {
      expect(resultado.valor, "credenciamento-idempotente").toEqual(
        credenciais[0].valor,
      );
    }
  },
});
