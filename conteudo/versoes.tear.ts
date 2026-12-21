import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { criarAcervoMock } from "../../mind-cms/packages/mock/src/conteudo-dados";
import { criarMockConteudo } from "../../mind-cms/packages/mock/src/conteudo";
import { criarDefinidores } from "../../mind-cms/packages/mock/src/contexto";

const root = new URL("../../mind-cms/", import.meta.url);
const require = createRequire(new URL("packages/mock/package.json", root));
const { createRouterClient } = require("@orpc/server");
const pasta = new URL("packages/seed/conteudo/", root);
const arquivos = new Map(
  [
    ...new Bun.Glob("**/*.md").scanSync({
      cwd: fileURLToPath(pasta),
      onlyFiles: true,
    }),
  ].map((arquivo) => {
    const caminho = arquivo.replaceAll("\\", "/");
    return [caminho, readFileSync(new URL(caminho, pasta), "utf8")];
  }),
);

type Acao =
  | { op: "editar"; titulo: string }
  | { op: "publicar" }
  | { op: "publicarCurso" };

const acervo = host({
  open: (ctx) => {
    const dados = criarAcervoMock(arquivos);
    const aula = [...dados.aulas.values()][0];
    const modulo = dados.modulos.get(aula.moduloId);
    const eventos: object[] = [];
    const definidores = criarDefinidores({
      autenticado: () => ({
        papeis: ["plataforma"],
        empresaId: "empresa-demo",
      }),
      chaveApi: () => null,
      servico: () => null,
    });
    const rotas = criarMockConteudo(
      definidores.autenticada,
      dados,
      async () => ({ jornadas: [], cursos: [] }),
      (_empresa, _data, evento) => eventos.push(evento),
    );
    return {
      dados,
      aulaId: aula.id,
      moduloId: modulo.id,
      cursoId: modulo.cursoId,
      cliente: createRouterClient(rotas),
      eventos,
      historico: [],
      defeito: ctx.bug === "historico-alterado",
    };
  },
  act: async (app, acao: Acao) => {
    const antes = app.dados.aulas.get(app.aulaId).publicada.titulo;
    if (acao.op === "editar") {
      const aula = app.dados.aulas.get(app.aulaId);
      const { id, ...dados } = aula.rascunho;
      await app.cliente.conteudoGestao.salvarRascunho({
        aulaId: id,
        dados: { ...dados, titulo: acao.titulo },
      });
    } else if (acao.op === "publicar") {
      const { versaoId } = await app.cliente.conteudoGestao.publicarAula({
        aulaId: app.aulaId,
      });
      const versao = await app.cliente.conteudoVersoes.aula({
        aulaId: app.aulaId,
        versaoId,
      });
      app.historico.push({ versaoId, titulo: versao.titulo });
    } else {
      await app.cliente.conteudoGestao.publicarCurso({ cursoId: app.cursoId });
    }
    const versoes = [];
    for (const item of app.historico) {
      const versao = await app.cliente.conteudoVersoes.aula({
        aulaId: app.aulaId,
        versaoId: item.versaoId,
      });
      versoes.push({
        esperado: item.titulo,
        lido: app.defeito ? `${versao.titulo} alterado` : versao.titulo,
      });
    }
    return {
      versoes,
      antes,
      depois: app.dados.aulas.get(app.aulaId).publicada.titulo,
      op: acao.op,
    };
  },
  observe: (app) => {
    const aula = app.dados.aulas.get(app.aulaId);
    const catalogada = app.dados.catalogo.aulas.get(app.aulaId);
    return {
      rascunho: aula.rascunho.titulo,
      publicada: aula.publicada.titulo,
      catalogada: catalogada?.publicada.titulo,
    };
  },
});

export default test({
  id: "versoes-e-rascunho-mock",
  bug: "historico-alterado",
  maxSteps: 12,
  hosts: { acervo },
  state: () => ({ publicado: "" }),
  choices: () => [
    choice({ op: "editar", titulo: "Titulo A" }),
    choice({ op: "editar", titulo: "Titulo B" }),
    choice({ op: "publicar" }),
    choice({ op: "publicarCurso" }),
  ],
  act: (w, acao) => {
    w.hosts.acervo.send(acao);
  },
  reply: (_w, _sent, resultado) => {
    for (const versao of resultado.versoes)
      assert(versao.esperado === versao.lido, "historico-imutavel");
    if (resultado.op === "editar")
      assert(
        resultado.antes === resultado.depois,
        "rascunho-nao-altera-publicada",
      );
  },
  check: (w) => {
    const { publicada, catalogada } = w.snapshots.acervo;
    assert(publicada === catalogada, "catalogo-reflete-publicacao");
  },
});
