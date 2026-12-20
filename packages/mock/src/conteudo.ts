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
  type ContextoAutenticado,
  type ContextoIndexacaoConteudo,
  type EmpresaId,
  type CursoId,
  type JornadaComCursos,
  type ModuloId,
  type PacoteContratado,
  type RotaImplementavel,
} from "@mind/contrato";
import { implement } from "@orpc/server";

import type { AcervoMock } from "./conteudo-dados";
import type { CursoCatalogo } from "./dados/catalogo";
import type { ConteudoEvento } from "./saida";
import type { criarDefinidores } from "./contexto";

const indexacao = <T extends RotaImplementavel<"indexacao-conteudo">>(
  rota: T,
) =>
  implement(rota)
    .$context<ContextoIndexacaoConteudo>()
    .use(({ context, errors, next }) => {
      const publicacao = context.publicacaoParaIndexacao;
      if (publicacao === null) throw errors.NAO_AUTENTICADO();
      return next({ context: { publicacao } });
    });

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

const cursoNoPacote = ({ base }: CursoCatalogo, pacote: PacoteContratado) =>
  pacote.jornadas.includes(base.jornadaId) || pacote.cursos.includes(base.id);

export const criarLeiturasMockConteudo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  catalogo: AcervoMock["catalogo"],
  lerPacote: () => Promise<PacoteContratado>,
) => {
  const cursosVisiveis = async (
    contexto: ContextoAutenticado,
    erros: ErrosMock,
  ) => {
    if (contexto.papeis.length === 0) throw erros.SEM_PERMISSAO();
    const pacote = await lerPacote();
    return [...catalogo.cursos.values()].filter((curso) =>
      cursoNoPacote(curso, pacote),
    );
  };
  const agruparPorJornada = (visiveis: readonly CursoCatalogo[]) =>
    catalogo.jornadas.flatMap((jornada) => {
      const cursos = visiveis
        .filter(({ base }) => base.jornadaId === jornada.id)
        .map(({ base }) => {
          const { descricao, objetivos, modulos, ...resumo } = base;
          return { ...resumo, encontro: null };
        });
      return cursos.length === 0
        ? []
        : [{ jornada, cursos } satisfies JornadaComCursos];
    });

  const rotas = contrato.conteudo;
  return {
    catalogo: autenticada(rotas.catalogo).handler(
      async ({ context, errors }) => ({
        jornadas: agruparPorJornada(await cursosVisiveis(context, errors)),
      }),
    ),
    jornada: autenticada(rotas.jornada).handler(
      async ({ input, context, errors }) =>
        exigir(
          agruparPorJornada(await cursosVisiveis(context, errors)).find(
            ({ jornada }) => jornada.id === input.jornadaId,
          ),
          errors,
        ),
    ),
    curso: autenticada(rotas.curso).handler(
      async ({ input, context, errors }) => {
        const visiveis = await cursosVisiveis(context, errors);
        const { base } = exigir(
          visiveis.find(({ base }) => base.id === input.cursoId),
          errors,
        );
        const jornada = catalogo.jornadas.find(
          ({ id }) => id === base.jornadaId,
        );
        if (jornada === undefined) {
          throw new Error(`Curso ${base.id} aponta para jornada inexistente`);
        }
        return { curso: { ...base, encontro: null }, jornada };
      },
    ),
  };
};

export const criarMockConteudo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  acervo: AcervoMock,
  lerPacote: () => Promise<PacoteContratado>,
  registrar: (empresaId: EmpresaId, em: Date, fato: ConteudoEvento) => void,
) => {
  const { jornadas, cursos, modulos, aulas, versoes, documentos, versoesDocs } =
    acervo;
  const modulosRemovidos = new Map<ModuloId, CursoId>();
  const aulasRemovidas = new Map<AulaId, ModuloId>();

  const modulosDoCurso = (id: CursoId) =>
    [...modulos.values()].filter((m) => m.cursoId === id).sort(porPosicao);
  const aulasDoModulo = (id: ModuloId) =>
    [...aulas.values()].filter((a) => a.moduloId === id).sort(porPosicao);
  const apagarAula = (id: AulaId, errors: ErrosMock) => {
    const aula = exigir(aulas.get(id), errors);
    apagar(aulas, id, errors);
    aulasRemovidas.set(id, aula.moduloId);
  };
  const apagarModulo = (id: ModuloId, errors: ErrosMock) => {
    const modulo = exigir(modulos.get(id), errors);
    apagar(modulos, id, errors);
    modulosRemovidos.set(id, modulo.cursoId);
    for (const aula of aulasDoModulo(id)) apagarAula(aula.id, errors);
  };
  const apagarCurso = (id: CursoId, errors: ErrosMock) => {
    apagar(cursos, id, errors);
    for (const modulo of modulosDoCurso(id)) apagarModulo(modulo.id, errors);
    for (const [moduloId, cursoId] of modulosRemovidos) {
      if (cursoId !== id) continue;
      for (const [aulaId, aulaModuloId] of aulasRemovidas) {
        if (aulaModuloId !== moduloId) continue;
        acervo.aulasPublicadasAtuais.delete(aulaId);
        for (const [versaoId, versao] of versoes)
          if (versao.id === aulaId) versoes.delete(versaoId);
        aulasRemovidas.delete(aulaId);
      }
      modulosRemovidos.delete(moduloId);
    }
    acervo.apagarTopologia(id);
  };

  const g = contrato.conteudoGestao;
  const v = contrato.conteudoVersoes;
  return {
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
          acervo.atualizarPublicados();
          return jornada;
        },
      ),
      editarJornada: autenticada(g.editarJornada).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(jornadas.get(input.jornadaId), errors);
          const jornada = { id: input.jornadaId, ...input.dados };
          jornadas.set(jornada.id, jornada);
          acervo.atualizarPublicados();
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
          acervo.atualizarPublicados();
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
          acervo.atualizarPublicados();
        },
      ),
      publicarCurso: autenticada(g.publicarCurso).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          const atual = exigir(cursos.get(input.cursoId), errors);
          const curso = { ...atual, publicado: atual.rascunho };
          cursos.set(curso.id, curso);
          acervo.fotografarTopologia(curso.id);
          acervo.atualizarPublicados();
          registrar(context.empresaId, new Date(), {
            tipo: "curso.publicado",
            payload: { cursoId: curso.id },
          });
          return curso;
        },
      ),
      listarModulos: autenticada(g.listarModulos).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          exigir(cursos.get(input.cursoId), errors);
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
          exigir(modulos.get(input.moduloId), errors);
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
          acervo.aulasPublicadasAtuais.set(id, null);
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
          const { cursoId } = exigir(modulos.get(atual.moduloId), errors);
          aulas.set(atual.id, { ...atual, publicada: atual.rascunho });
          versoes.set(versaoId, atual.rascunho);
          acervo.aulasPublicadasAtuais.set(atual.id, { versaoId, cursoId });
          acervo.atualizarPublicados();
          registrar(context.empresaId, new Date(), {
            tipo: "aula.publicada",
            payload: { aulaId: atual.id, cursoId, versaoId },
          });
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
          acervo.documentosPublicadosAtuais.set(atual.id, versaoId);
          registrar(context.empresaId, new Date(), {
            tipo: "documento_apoio.publicado",
            payload: { documentoId: atual.id, versaoId },
          });
          return { versaoId };
        },
      ),
      excluirDocumento: autenticada(g.excluirDocumento).handler(
        ({ context, errors, input }) => {
          plataforma(context, errors);
          apagar(documentos, input.documentoId, errors);
          acervo.documentosPublicadosAtuais.delete(input.documentoId);
          for (const [id, doc] of versoesDocs)
            if (doc.id === input.documentoId) versoesDocs.delete(id);
        },
      ),
    },
    conteudoVersoes: {
      aulaAtual: indexacao(v.aulaAtual).handler(
        ({ context, input, errors }) => {
          const { publicacao } = context;
          const { aulaId } = input;
          if (
            publicacao.tipo !== "aula.publicada" ||
            publicacao.payload.aulaId !== aulaId
          ) {
            throw errors.SEM_PERMISSAO();
          }
          const { versaoId, cursoId } = exigir(
            acervo.aulasPublicadasAtuais.get(aulaId),
            errors,
          );
          const { publicado } = exigir(cursos.get(cursoId), errors);
          return {
            versaoId,
            aula: exigir(versoes.get(versaoId), errors),
            cursoId,
            jornadaId: publicado === null ? null : publicado.jornadaId,
          };
        },
      ),
      documentoAtual: indexacao(v.documentoAtual).handler(
        ({ context, input, errors }) => {
          const { publicacao } = context;
          const { documentoId } = input;
          if (
            publicacao.tipo !== "documento_apoio.publicado" ||
            publicacao.payload.documentoId !== documentoId
          ) {
            throw errors.SEM_PERMISSAO();
          }
          const versaoId = exigir(
            acervo.documentosPublicadosAtuais.get(documentoId),
            errors,
          );
          const { id, dados } = exigir(versoesDocs.get(versaoId), errors);
          return { versaoId, documento: { id, ...dados } };
        },
      ),
      aula: autenticada(v.aula).handler(async ({ context, input, errors }) => {
        if (context.papeis.length === 0) throw errors.SEM_PERMISSAO();
        const versao = exigir(versoes.get(input.versaoId), errors);
        if (versao.id !== input.aulaId) throw errors.NAO_ENCONTRADO();
        if (!context.papeis.includes("plataforma")) {
          const aula = exigir(acervo.catalogo.aulas.get(versao.id), errors);
          const curso = exigir(
            acervo.catalogo.cursos.get(aula.cursoId),
            errors,
          );
          const pacote = await lerPacote();
          if (!cursoNoPacote(curso, pacote)) {
            throw errors.NAO_ENCONTRADO();
          }
        }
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
