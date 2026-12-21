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
  | { op: "editarAula"; titulo: string }
  | { op: "editarCurso"; titulo: string }
  | { op: "publicarAula" }
  | { op: "publicarCurso" };

const acervo = host({
  open: async () => {
    const dados = criarAcervoMock(arquivos);
    const original = [...dados.aulas.values()][0];
    const modulo = dados.modulos.get(original.moduloId);
    const curso = dados.cursos.get(modulo.cursoId);
    const eventos = [];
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
    const cliente = createRouterClient(rotas);
    const { id: _id, ...dadosAula } = original.rascunho;
    const aula = await cliente.conteudoGestao.criarAula({
      moduloId: modulo.id,
      dados: { ...dadosAula, titulo: "Aula nova" },
    });
    return {
      dados,
      aulaId: aula.id,
      moduloId: modulo.id,
      cursoId: curso.id,
      cliente,
      eventos,
      historico: [],
      publicacoes: [],
    };
  },
  act: async (app, acao: Acao) => {
    if (acao.op === "editarAula") {
      const aula = app.dados.aulas.get(app.aulaId);
      const { id, ...dados } = aula.rascunho;
      await app.cliente.conteudoGestao.salvarRascunho({
        aulaId: id,
        dados: { ...dados, titulo: acao.titulo },
      });
    } else if (acao.op === "editarCurso") {
      const curso = app.dados.cursos.get(app.cursoId);
      await app.cliente.conteudoGestao.editarCurso({
        cursoId: app.cursoId,
        dados: { ...curso.rascunho, titulo: acao.titulo },
      });
    } else if (acao.op === "publicarAula") {
      const { versaoId } = await app.cliente.conteudoGestao.publicarAula({
        aulaId: app.aulaId,
      });
      const versao = await app.cliente.conteudoVersoes.aula({
        aulaId: app.aulaId,
        versaoId,
      });
      app.historico.push({ versaoId, titulo: versao.titulo });
      app.publicacoes.push("aula");
    } else {
      await app.cliente.conteudoGestao.publicarCurso({ cursoId: app.cursoId });
      app.publicacoes.push("curso");
    }
    const versoes = await Promise.all(
      app.historico.map(async (item) => ({
        esperado: item.titulo,
        lido: (
          await app.cliente.conteudoVersoes.aula({
            aulaId: app.aulaId,
            versaoId: item.versaoId,
          })
        ).titulo,
      })),
    );
    return { versoes };
  },
  observe: (app) => {
    const aula = app.dados.aulas.get(app.aulaId);
    const curso = app.dados.cursos.get(app.cursoId);
    const catalogada = app.dados.catalogo.aulas.get(app.aulaId);
    const cursoCatalogado = app.dados.catalogo.cursos.get(app.cursoId);
    return {
      tituloPublicado: aula.publicada?.titulo,
      tituloCatalogado: catalogada?.publicada.titulo,
      cursoPublicado: curso.publicado?.titulo,
      cursoCatalogado: cursoCatalogado?.base.titulo,
      publicacoes: app.publicacoes,
      eventosAula: app.eventos.filter(
        (evento) => evento.tipo === "aula.publicada",
      ).length,
      eventosCurso: app.eventos.filter(
        (evento) => evento.tipo === "curso.publicado",
      ).length,
    };
  },
});

export default test({
  id: "publicacoes-sobrepostas-mock",
  maxSteps: 12,
  concurrency: 2,
  hosts: { acervo },
  choices: () => [
    choice({ op: "editarAula", titulo: "Aula A" }),
    choice({ op: "editarAula", titulo: "Aula B" }),
    choice({ op: "editarCurso", titulo: "Curso A" }),
    choice({ op: "editarCurso", titulo: "Curso B" }),
    choice({ op: "publicarAula" }),
    choice({ op: "publicarCurso" }),
  ],
  act: (w, acao) => {
    w.hosts.acervo.send(acao);
  },
  reply: (_w, _sent, resultado) => {
    for (const versao of resultado.versoes)
      assert(versao.esperado === versao.lido, "historico-imutavel-sobreposto");
  },
  check: (w) => {
    const snapshot = w.snapshots.acervo;
    if (snapshot.tituloCatalogado !== undefined)
      assert(
        snapshot.tituloCatalogado === snapshot.tituloPublicado,
        "aula-catalogada-publicada",
      );
    if (snapshot.cursoCatalogado !== undefined)
      assert(
        snapshot.cursoCatalogado === snapshot.cursoPublicado,
        "curso-catalogado-publicado",
      );
    assert(
      snapshot.eventosAula ===
        snapshot.publicacoes.filter((op) => op === "aula").length,
      "evento-por-publicacao-aula",
    );
    assert(
      snapshot.eventosCurso ===
        snapshot.publicacoes.filter((op) => op === "curso").length,
      "evento-por-publicacao-curso",
    );
    if (
      snapshot.publicacoes.includes("aula") &&
      snapshot.publicacoes.includes("curso")
    ) {
      assert(
        snapshot.tituloCatalogado !== undefined,
        "aula-visivel-apos-publicar-aula-e-curso",
      );
      w.collect(
        snapshot.publicacoes.indexOf("aula") <
          snapshot.publicacoes.indexOf("curso")
          ? "aula-antes-curso"
          : "curso-antes-aula",
      );
    }
  },
  cover: { "aula-antes-curso": 0, "curso-antes-aula": 0 },
});
