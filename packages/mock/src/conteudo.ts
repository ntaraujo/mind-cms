import {
  aulaIdSchema,
  contrato,
  cursoIdSchema,
  documentoApoioIdSchema,
  jornadaIdSchema,
  moduloIdSchema,
  versaoConteudoIdSchema,
  type AulaEditor,
  type AulaId,
  type AulaPublicada,
  type ContextoAutenticado,
  type CursoDetalhe,
  type CursoEditor,
  type CursoId,
  type DocumentoEditor,
  type Jornada,
  type JornadaId,
  type ModuloId,
  type VersaoConteudoId,
} from "@mind/contrato";

import { criarCatalogoDemo } from "./conteudo-dados";
import type { criarDefinidores } from "./contexto";

interface ErrosMock {
  NAO_ENCONTRADO: () => Error;
  SEM_PERMISSAO: () => Error;
  ENTRADA_INVALIDA: () => Error;
}

const exigir = <T>(valor: T | undefined | null, errors: ErrosMock): T => {
  if (valor === undefined || valor === null) throw errors.NAO_ENCONTRADO();
  return valor;
};
const plataforma = (context: ContextoAutenticado, errors: ErrosMock) => {
  if (!context.papeis.includes("plataforma")) throw errors.SEM_PERMISSAO();
};
const posicaoFinal = (itens: readonly { posicao: number }[]) =>
  itens.reduce((atual, item) => Math.max(atual, item.posicao), 0) + 1;
const porPosicao = (a: { posicao: number }, b: { posicao: number }) =>
  a.posicao - b.posicao;
const aulaResumo = ({ id, titulo, tipo, duracaoMinutos }: AulaPublicada) => ({
  id,
  titulo,
  tipo,
  duracaoMinutos,
});
const cursoResumo = ({
  id,
  titulo,
  jornadaId,
  subtitulo,
  duracaoMinutos,
  totalAulas,
  tipos,
  encontro,
}: CursoDetalhe) => ({
  id,
  titulo,
  jornadaId,
  subtitulo,
  duracaoMinutos,
  totalAulas,
  tipos,
  encontro,
});
const apagar = <I, T>(mapa: Map<I, T>, id: I, errors: ErrosMock) => {
  if (!mapa.delete(id)) throw errors.NAO_ENCONTRADO();
};
const reordenar = <I, T extends { id: I; posicao: number }>(
  mapa: Map<I, T>,
  itens: readonly T[],
  ids: readonly I[],
  errors: ErrosMock,
) => {
  const conjunto = new Set(ids);
  if (
    conjunto.size !== ids.length ||
    conjunto.size !== itens.length ||
    itens.some(({ id }) => !conjunto.has(id))
  ) {
    throw errors.ENTRADA_INVALIDA();
  }
  for (const [indice, id] of ids.entries()) {
    mapa.set(id, { ...exigir(mapa.get(id), errors), posicao: indice + 1 });
  }
};

export const criarMockConteudo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
) => {
  const { jornadas, cursos, modulos, aulas, versoes } = criarCatalogoDemo();
  const documentos = new Map<DocumentoEditor["id"], DocumentoEditor>();
  const versoesDocs = new Map<
    VersaoConteudoId,
    {
      readonly id: DocumentoEditor["id"];
      readonly dados: DocumentoEditor["rascunho"];
    }
  >();

  const modulosDoCurso = (id: CursoId) =>
    [...modulos.values()].filter((m) => m.cursoId === id).sort(porPosicao);
  const aulasDoModulo = (id: ModuloId) =>
    [...aulas.values()].filter((a) => a.moduloId === id).sort(porPosicao);
  const apagarAula = (id: AulaId, errors: ErrosMock) => {
    apagar(aulas, id, errors);
    for (const [v, aula] of versoes) if (aula.id === id) versoes.delete(v);
  };
  const apagarModulo = (id: ModuloId, errors: ErrosMock) => {
    apagar(modulos, id, errors);
    for (const aula of aulasDoModulo(id)) apagarAula(aula.id, errors);
  };
  const apagarCurso = (id: CursoId, errors: ErrosMock) => {
    apagar(cursos, id, errors);
    for (const modulo of modulosDoCurso(id)) apagarModulo(modulo.id, errors);
  };

  const pacotePonte = new Set([
    "curso-decisao-sob-pressao",
    "curso-foco-e-atencao-no-trabalho-hibrido",
    "curso-produtividade-sustentavel-e-burnout",
    "curso-seguranca-psicologica-na-pratica",
    "curso-feedback-erro-e-aprendizagem",
    "curso-accountability-sem-medo",
  ]);
  const temPacote = (ctx: ContextoAutenticado, id: CursoId) =>
    ctx.empresaId === "empresa-lumen" ||
    (ctx.empresaId === "empresa-ponte" && pacotePonte.has(id));
  const publicado = (ctx: ContextoAutenticado, registro: CursoEditor) => {
    const dados = registro.publicado;
    if (dados === null || !temPacote(ctx, registro.id)) return undefined;
    const jornada = jornadas.get(dados.jornadaId);
    if (jornada === undefined) return undefined;
    const filhos = modulosDoCurso(registro.id).flatMap((m) => {
      const publicadas = aulasDoModulo(m.id).flatMap(({ publicada }) =>
        publicada === null ? [] : [publicada],
      );
      return publicadas.length === 0 ? [] : [{ modulo: m, publicadas }];
    });
    const aulasCurso = filhos.flatMap(({ modulo, publicadas }) =>
      publicadas.map((aula) => ({
        aula,
        modulo: {
          id: modulo.id,
          titulo: modulo.titulo,
          posicao: modulo.posicao,
        },
      })),
    );
    if (aulasCurso.length === 0) return undefined;
    const curso: CursoDetalhe = {
      ...dados,
      id: registro.id,
      totalAulas: aulasCurso.length,
      tipos: [...new Set(aulasCurso.map(({ aula }) => aula.tipo))],
      modulos: filhos.map(({ modulo, publicadas }) => ({
        id: modulo.id,
        titulo: modulo.titulo,
        posicao: modulo.posicao,
        aulas: publicadas.map(aulaResumo),
      })),
    };
    return { curso, jornada, aulasCurso };
  };
  const leitor = (context: ContextoAutenticado, errors: ErrosMock) => {
    if (context.papeis.length === 0) throw errors.SEM_PERMISSAO();
  };
  const catalogo = (ctx: ContextoAutenticado) => {
    const visiveis = new Map<
      JornadaId,
      { jornada: Jornada; cursos: ReturnType<typeof cursoResumo>[] }
    >();
    const registros = [...cursos.values()]
      .flatMap((registro) => {
        const resultado = publicado(ctx, registro);
        return resultado === undefined ? [] : [resultado];
      })
      .sort((a, b) => a.curso.titulo.localeCompare(b.curso.titulo));
    for (const { curso, jornada } of registros) {
      const atual = visiveis.get(jornada.id);
      if (atual === undefined)
        visiveis.set(jornada.id, { jornada, cursos: [cursoResumo(curso)] });
      else atual.cursos.push(cursoResumo(curso));
    }
    return { jornadas: [...visiveis.values()] };
  };

  const a = contrato.conteudo;
  const g = contrato.conteudoGestao;
  const v = contrato.conteudoVersoes;
  return {
    conteudo: {
      catalogo: autenticada(a.catalogo).handler(({ context, errors }) => {
        leitor(context, errors);
        return catalogo(context);
      }),
      jornada: autenticada(a.jornada).handler(({ context, input, errors }) => {
        leitor(context, errors);
        return exigir(
          catalogo(context).jornadas.find(
            ({ jornada }) => jornada.id === input.jornadaId,
          ),
          errors,
        );
      }),
      curso: autenticada(a.curso).handler(({ context, input, errors }) => {
        leitor(context, errors);
        const { curso, jornada } = exigir(
          publicado(context, exigir(cursos.get(input.cursoId), errors)),
          errors,
        );
        return { curso, jornada };
      }),
      aula: autenticada(a.aula).handler(({ context, input, errors }) => {
        leitor(context, errors);
        const a = exigir(aulas.get(input.aulaId), errors);
        const m = exigir(modulos.get(a.moduloId), errors);
        const { curso, jornada, aulasCurso } = exigir(
          publicado(context, exigir(cursos.get(m.cursoId), errors)),
          errors,
        );
        const indice = aulasCurso.findIndex(
          ({ aula }) => aula.id === input.aulaId,
        );
        const { aula, modulo } = exigir(aulasCurso[indice], errors);
        const anterior = aulasCurso[indice - 1];
        const proxima = aulasCurso[indice + 1];
        return {
          aula,
          modulo,
          curso: { id: curso.id, titulo: curso.titulo, jornada },
          anterior: anterior === undefined ? null : aulaResumo(anterior.aula),
          proxima: proxima === undefined ? null : aulaResumo(proxima.aula),
        };
      }),
    },
    conteudoGestao: {
      listarJornadas: autenticada(g.listarJornadas).handler(
        ({ context, errors }) => {
          plataforma(context, errors);
          return [...jornadas.values()];
        },
      ),
      criarJornada: autenticada(g.criarJornada).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const id = jornadaIdSchema.parse(crypto.randomUUID());
          const jornada = { id, ...input };
          jornadas.set(id, jornada);
          return jornada;
        },
      ),
      editarJornada: autenticada(g.editarJornada).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(jornadas.get(input.jornadaId), errors);
          const jornada = { id: input.jornadaId, ...input.dados };
          jornadas.set(jornada.id, jornada);
          return jornada;
        },
      ),
      excluirJornada: autenticada(g.excluirJornada).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          apagar(jornadas, input.jornadaId, errors);
          for (const curso of cursos.values()) {
            if (curso.rascunho.jornadaId === input.jornadaId)
              apagarCurso(curso.id, errors);
            else if (curso.publicado?.jornadaId === input.jornadaId)
              cursos.set(curso.id, { ...curso, publicado: null });
          }
        },
      ),
      listarCursos: autenticada(g.listarCursos).handler(
        ({ context, errors }) => {
          plataforma(context, errors);
          return [...cursos.values()];
        },
      ),
      criarCurso: autenticada(g.criarCurso).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(jornadas.get(input.jornadaId), errors);
          const id = cursoIdSchema.parse(crypto.randomUUID());
          const curso = { id, rascunho: input, publicado: null };
          cursos.set(id, curso);
          return curso;
        },
      ),
      editarCurso: autenticada(g.editarCurso).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(jornadas.get(input.dados.jornadaId), errors);
          const curso = {
            ...exigir(cursos.get(input.cursoId), errors),
            rascunho: input.dados,
          };
          cursos.set(curso.id, curso);
          return curso;
        },
      ),
      excluirCurso: autenticada(g.excluirCurso).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          apagarCurso(input.cursoId, errors);
        },
      ),
      publicarCurso: autenticada(g.publicarCurso).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const atual = exigir(cursos.get(input.cursoId), errors);
          const curso = { ...atual, publicado: atual.rascunho };
          cursos.set(curso.id, curso);
          return curso;
        },
      ),
      listarModulos: autenticada(g.listarModulos).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          return modulosDoCurso(input.cursoId);
        },
      ),
      criarModulo: autenticada(g.criarModulo).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(cursos.get(input.cursoId), errors);
          const id = moduloIdSchema.parse(crypto.randomUUID());
          const modulo = {
            id,
            cursoId: input.cursoId,
            posicao: posicaoFinal(modulosDoCurso(input.cursoId)),
            ...input.dados,
          };
          modulos.set(id, modulo);
          return modulo;
        },
      ),
      editarModulo: autenticada(g.editarModulo).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const modulo = {
            ...exigir(modulos.get(input.moduloId), errors),
            ...input.dados,
          };
          modulos.set(modulo.id, modulo);
          return modulo;
        },
      ),
      excluirModulo: autenticada(g.excluirModulo).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          apagarModulo(input.moduloId, errors);
        },
      ),
      reordenarModulos: autenticada(g.reordenarModulos).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(cursos.get(input.cursoId), errors);
          reordenar(modulos, modulosDoCurso(input.cursoId), input.ids, errors);
        },
      ),
      listarAulas: autenticada(g.listarAulas).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          return aulasDoModulo(input.moduloId);
        },
      ),
      criarAula: autenticada(g.criarAula).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(modulos.get(input.moduloId), errors);
          const id = aulaIdSchema.parse(crypto.randomUUID());
          const aula: AulaEditor = {
            id,
            moduloId: input.moduloId,
            posicao: posicaoFinal(aulasDoModulo(input.moduloId)),
            rascunho: { id, ...input.dados },
            publicada: null,
          };
          aulas.set(id, aula);
          return aula;
        },
      ),
      salvarRascunho: autenticada(g.salvarRascunho).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const atual = exigir(aulas.get(input.aulaId), errors);
          const aula = { ...atual, rascunho: { id: atual.id, ...input.dados } };
          aulas.set(aula.id, aula);
          return aula;
        },
      ),
      publicarAula: autenticada(g.publicarAula).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const atual = exigir(aulas.get(input.aulaId), errors);
          const versaoId = versaoConteudoIdSchema.parse(crypto.randomUUID());
          aulas.set(atual.id, { ...atual, publicada: atual.rascunho });
          versoes.set(versaoId, atual.rascunho);
          return { versaoId };
        },
      ),
      excluirAula: autenticada(g.excluirAula).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          apagarAula(input.aulaId, errors);
        },
      ),
      reordenarAulas: autenticada(g.reordenarAulas).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(modulos.get(input.moduloId), errors);
          reordenar(aulas, aulasDoModulo(input.moduloId), input.ids, errors);
        },
      ),
      listarDocumentos: autenticada(g.listarDocumentos).handler(
        ({ context, errors }) => {
          plataforma(context, errors);
          return [...documentos.values()];
        },
      ),
      criarDocumento: autenticada(g.criarDocumento).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const id = documentoApoioIdSchema.parse(crypto.randomUUID());
          const documento = { id, rascunho: input, publicado: null };
          documentos.set(id, documento);
          return documento;
        },
      ),
      editarDocumento: autenticada(g.editarDocumento).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const documento = {
            ...exigir(documentos.get(input.documentoId), errors),
            rascunho: input.dados,
          };
          documentos.set(documento.id, documento);
          return documento;
        },
      ),
      publicarDocumento: autenticada(g.publicarDocumento).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const atual = exigir(documentos.get(input.documentoId), errors);
          const versaoId = versaoConteudoIdSchema.parse(crypto.randomUUID());
          documentos.set(atual.id, { ...atual, publicado: atual.rascunho });
          versoesDocs.set(versaoId, { id: atual.id, dados: atual.rascunho });
          return { versaoId };
        },
      ),
      excluirDocumento: autenticada(g.excluirDocumento).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          apagar(documentos, input.documentoId, errors);
          for (const [id, doc] of versoesDocs)
            if (doc.id === input.documentoId) versoesDocs.delete(id);
        },
      ),
    },
    conteudoVersoes: {
      aula: autenticada(v.aula).handler(({ context, input, errors }) => {
        leitor(context, errors);
        const versao = exigir(versoes.get(input.versaoId), errors);
        if (versao.id !== input.aulaId) throw errors.NAO_ENCONTRADO();
        const aula = exigir(aulas.get(versao.id), errors);
        const mod = exigir(modulos.get(aula.moduloId), errors);
        exigir(
          publicado(context, exigir(cursos.get(mod.cursoId), errors)),
          errors,
        );
        return versao;
      }),
      documento: autenticada(v.documento).handler(
        ({ context, input, errors }) => {
          plataforma(context, errors);
          const { id, dados } = exigir(versoesDocs.get(input.versaoId), errors);
          if (id !== input.documentoId) throw errors.NAO_ENCONTRADO();
          return { id, ...dados };
        },
      ),
    },
  };
};
