import {
  documentoApoioIdSchema,
  versaoConteudoIdSchema,
  type AulaEditor,
  type CursoEditor,
  type DocumentoEditor,
  type Jornada,
  type ModuloEditor,
} from "@mind/contrato";

import {
  carregarCatalogo,
  type ArquivosConteudo,
  type AulaCatalogo,
  type Catalogo,
  type CursoCatalogo,
} from "./dados/catalogo";
import { textoRicoDe } from "./dados/markdown";

const tiposDocumento = new Map<string, DocumentoEditor["rascunho"]["tipo"]>([
  ["faq-da-plataforma", "faq"],
  ["glossario-dos-conceitos", "glossario"],
  ["politica-de-privacidade-em-linguagem-simples", "politica"],
  ["protocolo-de-crise", "protocolo_crise"],
]);

/** Uma única origem autoral por composição; o catálogo é uma projeção publicada. */
export const criarAcervoMock = (arquivos: ArquivosConteudo) => {
  const semente = carregarCatalogo(arquivos);
  const jornadas = new Map(
    semente.jornadas.map((jornada) => [jornada.id, jornada]),
  );
  const cursos = new Map<CursoEditor["id"], CursoEditor>();
  const modulos = new Map<ModuloEditor["id"], ModuloEditor>();
  const aulas = new Map<AulaEditor["id"], AulaEditor>();
  const versoes = new Map<
    ReturnType<typeof versaoConteudoIdSchema.parse>,
    NonNullable<AulaEditor["publicada"]>
  >();
  const documentos = new Map<DocumentoEditor["id"], DocumentoEditor>();
  const versoesDocs = new Map<
    ReturnType<typeof versaoConteudoIdSchema.parse>,
    {
      readonly id: DocumentoEditor["id"];
      readonly dados: DocumentoEditor["rascunho"];
    }
  >();

  for (const { base, aulas: aulasCurso } of semente.cursos.values()) {
    const {
      id,
      totalAulas: _total,
      tipos: _tipos,
      modulos: _modulos,
      ...publicado
    } = base;
    const dados = { ...publicado, encontro: null };
    cursos.set(id, { id, rascunho: dados, publicado: dados });
    for (const modulo of base.modulos) {
      modulos.set(modulo.id, {
        id: modulo.id,
        cursoId: id,
        titulo: modulo.titulo,
        posicao: modulo.posicao,
      });
      for (const [indice, resumo] of modulo.aulas.entries()) {
        const origem = semente.aulas.get(resumo.id);
        if (origem === undefined)
          throw new Error(`Aula do módulo sem origem no seed: ${resumo.id}`);
        const publicada = origem.publicada;
        aulas.set(resumo.id, {
          id: resumo.id,
          moduloId: modulo.id,
          posicao: indice + 1,
          rascunho: publicada,
          publicada,
        });
        versoes.set(
          versaoConteudoIdSchema.parse(`semente-${resumo.id}`),
          publicada,
        );
      }
    }
    if (aulasCurso.length !== base.totalAulas) {
      throw new Error(`Quantidade de aulas divergente no seed: ${id}`);
    }
  }

  for (const [caminho, texto] of arquivos) {
    if (!caminho.startsWith("documentos/") || !caminho.endsWith(".md"))
      continue;
    const slug = caminho.slice("documentos/".length, -".md".length);
    const tipo = tiposDocumento.get(slug);
    if (tipo === undefined)
      throw new Error(`Documento sem tipo no seed: ${caminho}`);
    const partes = /^# (.+)\r?\n([\s\S]*)$/.exec(texto);
    const titulo = partes?.[1];
    const corpo = partes?.[2];
    if (titulo === undefined || corpo === undefined)
      throw new Error(`Documento sem título: ${caminho}`);
    const id = documentoApoioIdSchema.parse(slug);
    const publicado = {
      tipo,
      titulo,
      conteudo: textoRicoDe(corpo.replace(/^## /gm, "### ")),
    };
    documentos.set(id, { id, rascunho: publicado, publicado });
    versoesDocs.set(versaoConteudoIdSchema.parse(`semente-${id}`), {
      id,
      dados: publicado,
    });
  }

  let publicado = semente;
  const catalogo: Catalogo = {
    get jornadas() {
      return publicado.jornadas;
    },
    get cursos() {
      return publicado.cursos;
    },
    get cursosPorSlug() {
      return publicado.cursosPorSlug;
    },
    get aulas() {
      return publicado.aulas;
    },
  };

  const atualizarPublicados = () => {
    const jornadasPublicadas: readonly Jornada[] = [...jornadas.values()];
    const cursosPublicados = new Map<CursoEditor["id"], CursoCatalogo>();
    const cursosPorSlug = new Map<string, CursoCatalogo>();
    const aulasPublicadas = new Map<AulaEditor["id"], AulaCatalogo>();
    const modulosDoCurso = new Map<CursoEditor["id"], ModuloEditor[]>();
    const aulasDoModulo = new Map<ModuloEditor["id"], AulaEditor[]>();
    for (const modulo of modulos.values()) {
      const lista = modulosDoCurso.get(modulo.cursoId);
      if (lista === undefined) modulosDoCurso.set(modulo.cursoId, [modulo]);
      else lista.push(modulo);
    }
    for (const aula of aulas.values()) {
      const lista = aulasDoModulo.get(aula.moduloId);
      if (lista === undefined) aulasDoModulo.set(aula.moduloId, [aula]);
      else lista.push(aula);
    }

    for (const [posicao, curso] of [...cursos.values()].entries()) {
      if (curso.publicado === null || !jornadas.has(curso.publicado.jornadaId))
        continue;
      const { encontro: _encontro, ...dados } = curso.publicado;
      const cursoOriginal = semente.cursos.get(curso.id);
      const slug = cursoOriginal === undefined ? curso.id : cursoOriginal.slug;
      const ordemNaJornada =
        cursoOriginal === undefined
          ? semente.cursos.size + posicao + 1
          : cursoOriginal.ordemNaJornada;
      const listaAulas: AulaCatalogo[] = [];
      const listaModulos: CursoCatalogo["base"]["modulos"][number][] = [];

      for (const modulo of (modulosDoCurso.get(curso.id) ?? []).sort(
        (a, b) => a.posicao - b.posicao,
      )) {
        const resumos: AulaCatalogo["resumo"][] = [];
        for (const aula of (aulasDoModulo.get(modulo.id) ?? []).sort(
          (a, b) => a.posicao - b.posicao,
        )) {
          const publicada = aula.publicada;
          if (publicada === null) continue;
          const { id, tipo, titulo, duracaoMinutos } = publicada;
          const original = semente.aulas.get(id);
          const video = publicada.blocos.find(
            (bloco) => bloco.tipo === "video",
          );
          const videoOriginal = original?.publicada.blocos.find(
            (bloco) => bloco.tipo === "video",
          );
          // O roteiro do seed só descreve a mesma mídia; nunca se infere transcrição nova.
          const roteiro =
            original !== undefined &&
            video !== undefined &&
            videoOriginal !== undefined &&
            video.id === videoOriginal.id &&
            video.url === videoOriginal.url &&
            video.legendasUrl === videoOriginal.legendasUrl &&
            video.duracaoSegundos === videoOriginal.duracaoSegundos
              ? original.roteiro
              : [];
          const resumo = { id, tipo, titulo, duracaoMinutos };
          const projetada: AulaCatalogo = {
            slug: original === undefined ? id : original.slug,
            publicada,
            resumo,
            cursoId: curso.id,
            cursoSlug: slug,
            moduloId: modulo.id,
            moduloTitulo: modulo.titulo,
            moduloPosicao: modulo.posicao,
            posicaoNoCurso: listaAulas.length,
            roteiro,
          };
          listaAulas.push(projetada);
          aulasPublicadas.set(id, projetada);
          resumos.push(resumo);
        }
        if (resumos.length > 0) {
          listaModulos.push({
            id: modulo.id,
            titulo: modulo.titulo,
            posicao: modulo.posicao,
            aulas: resumos,
          });
        }
      }

      if (listaAulas.length === 0) continue;
      const projetado: CursoCatalogo = {
        slug,
        ordemNaJornada,
        aulas: listaAulas,
        base: {
          id: curso.id,
          ...dados,
          totalAulas: listaAulas.length,
          tipos: [...new Set(listaAulas.map(({ resumo }) => resumo.tipo))],
          modulos: listaModulos,
        },
      };
      cursosPublicados.set(curso.id, projetado);
      cursosPorSlug.set(slug, projetado);
    }
    publicado = {
      jornadas: jornadasPublicadas,
      cursos: cursosPublicados,
      cursosPorSlug,
      aulas: aulasPublicadas,
    };
  };

  const documentosPublicados = () =>
    [...documentos.values()].flatMap(({ id, publicado }) =>
      publicado === null ? [] : [{ id, ...publicado }],
    );

  return {
    catalogo,
    jornadas,
    cursos,
    modulos,
    aulas,
    versoes,
    documentos,
    versoesDocs,
    atualizarPublicados,
    documentosPublicados,
  };
};

export type AcervoMock = ReturnType<typeof criarAcervoMock>;
