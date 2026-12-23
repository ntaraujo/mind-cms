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
  type ArquivoMidiaId,
  type ContextoAutenticado,
  type EmpresaId,
  type CursoId,
  type CursoPublicadoProgresso,
  type JornadaComCursos,
  type ModuloEditor,
  type ModuloId,
  type PacoteContratado,
} from "@mind/contrato";
import { Effect } from "effect";

import type { AcervoMock } from "./conteudo-dados";
import type { CursoCatalogo } from "./dados/catalogo";
import type { ConteudoEvento } from "./saida";
import type { criarDefinidores } from "./contexto";

interface ErrosMock {
  NAO_ENCONTRADO: () => Error;
  SEM_PERMISSAO: () => Error;
  ENTRADA_INVALIDA: () => Error;
}

const exigir = <T>(
  valor: T | undefined | null,
  errors: ErrosMock,
): Effect.Effect<T, Error> =>
  valor === undefined || valor === null
    ? Effect.fail(errors.NAO_ENCONTRADO())
    : Effect.succeed(valor);
const plataforma = (
  context: ContextoAutenticado,
  errors: ErrosMock,
): Effect.Effect<void, Error> =>
  context.papeis.includes("plataforma")
    ? Effect.void
    : Effect.fail(errors.SEM_PERMISSAO());
const posicaoFinal = (itens: readonly { posicao: number }[]) =>
  itens.reduce((atual, item) => Math.max(atual, item.posicao), 0) + 1;
const porPosicao = (a: { posicao: number }, b: { posicao: number }) =>
  a.posicao - b.posicao;
const apagar = <I, T>(
  mapa: Map<I, T>,
  id: I,
  errors: ErrosMock,
): Effect.Effect<void, Error> =>
  Effect.suspend(() =>
    mapa.delete(id) ? Effect.void : Effect.fail(errors.NAO_ENCONTRADO()),
  );
/** A nova ordem é a dos ids recebidos; eles precisam ser exatamente os itens. */
const reordenar = <I, T extends { id: I; posicao: number }>(
  mapa: Map<I, T>,
  itens: readonly T[],
  ids: readonly I[],
  errors: ErrosMock,
) =>
  Effect.gen(function* () {
    const conjunto = new Set(ids);
    if (
      conjunto.size !== ids.length ||
      conjunto.size !== itens.length ||
      itens.some(({ id }) => !conjunto.has(id))
    ) {
      return yield* Effect.fail(errors.ENTRADA_INVALIDA());
    }
    for (const item of itens) {
      mapa.set(item.id, { ...item, posicao: ids.indexOf(item.id) + 1 });
    }
  });

const cursoNoPacote = ({ base }: CursoCatalogo, pacote: PacoteContratado) =>
  pacote.jornadas.includes(base.jornadaId) || pacote.cursos.includes(base.id);

export const criarLeiturasMockConteudo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  acervo: AcervoMock,
  pacoteVigente: Effect.Effect<PacoteContratado, unknown>,
) => {
  const { catalogo } = acervo;
  const cursosVisiveis = (contexto: ContextoAutenticado, erros: ErrosMock) =>
    Effect.gen(function* () {
      if (contexto.papeis.length === 0)
        return yield* Effect.fail(erros.SEM_PERMISSAO());
      const pacote = yield* pacoteVigente;
      return [...catalogo.cursos.values()].filter((curso) =>
        cursoNoPacote(curso, pacote),
      );
    });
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
    catalogo: autenticada(rotas.catalogo).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const visiveis = yield* cursosVisiveis(context, errors);
          return { jornadas: agruparPorJornada(visiveis) };
        }),
      ),
    ),
    jornada: autenticada(rotas.jornada).handler(({ input, context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const visiveis = yield* cursosVisiveis(context, errors);
          return yield* exigir(
            agruparPorJornada(visiveis).find(
              ({ jornada }) => jornada.id === input.jornadaId,
            ),
            errors,
          );
        }),
      ),
    ),
    jornadaParaConclusao: autenticada(rotas.jornadaParaConclusao).handler(
      ({ input, context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (context.papeis.length === 0)
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const pacote = yield* pacoteVigente;
            const cursos = acervo.cursosPublicadosDaJornada(
              pacote,
              input.jornadaId,
            );
            if (cursos.length === 0)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const jornada = yield* exigir(
              acervo.jornadas.get(input.jornadaId),
              errors,
            );
            return {
              id: jornada.id,
              titulo: `Jornada ${jornada.nome}`,
              cursos,
            };
          }),
        ),
    ),
    cursosParaProgresso: autenticada(rotas.cursosParaProgresso).handler(
      ({ input, context, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const visiveis = yield* cursosVisiveis(context, errors);
            return yield* Effect.forEach(input.cursosIds, (cursoId) =>
              exigir(
                visiveis.find(({ base }) => base.id === cursoId),
                errors,
              ).pipe(
                Effect.map(({ base }): CursoPublicadoProgresso => ({
                  id: base.id,
                  jornadaId: base.jornadaId,
                  titulo: base.titulo,
                  aulas: base.modulos.flatMap((modulo) =>
                    modulo.aulas.map(
                      ({ id, tipo, duracaoMinutos, duracaoSegundos }) =>
                        tipo === "video"
                          ? { id, tipo, duracaoMinutos, duracaoSegundos }
                          : { id, tipo, duracaoMinutos },
                    ),
                  ),
                })),
              ),
            );
          }).pipe(Effect.timeout("10 seconds")),
          { signal },
        ),
    ),
    curso: autenticada(rotas.curso).handler(
      ({ input, context, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const visiveis = yield* cursosVisiveis(context, errors);
            const cursoId =
              "cursoId" in input
                ? input.cursoId
                : catalogo.aulas.get(input.aulaId)?.cursoId;
            // O curso é procurado dentro das jornadas que existem: o curso visível
            // e a sua jornada saem juntos, sem consulta que possa faltar.
            const [encontrado] = catalogo.jornadas.flatMap((jornada) =>
              visiveis
                .filter(
                  ({ base }) =>
                    base.id === cursoId && base.jornadaId === jornada.id,
                )
                .map(({ base }) => ({
                  curso: {
                    id: base.id,
                    jornadaId: base.jornadaId,
                    titulo: base.titulo,
                    subtitulo: base.subtitulo,
                    duracaoMinutos: base.duracaoMinutos,
                    totalAulas: base.totalAulas,
                    tipos: base.tipos,
                    encontro: null,
                    descricao: base.descricao,
                    objetivos: base.objetivos,
                    modulos: base.modulos,
                  },
                  jornada,
                })),
            );
            return yield* exigir(encontrado, errors);
          }).pipe(Effect.timeout("10 seconds")),
          { signal },
        ),
    ),
    atividades: autenticada(rotas.atividades).handler(
      ({ input, context, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const cursos = yield* cursosVisiveis(context, errors);
            const jornadas = new Set(catalogo.jornadas.map(({ id }) => id));
            const visiveis = new Set(
              cursos
                .filter(({ base }) => jornadas.has(base.jornadaId))
                .map(({ base }) => base.id),
            );
            return [...new Set(input.aulasIds)].flatMap((aulaId) => {
              const aula = catalogo.aulas.get(aulaId);
              if (aula === undefined || !visiveis.has(aula.cursoId)) return [];
              const { blocos } = aula.publicada;
              const reflexao = blocos.find((bloco) => bloco.tipo === "reflita");
              const paragrafo = blocos
                .find((bloco) => bloco.tipo === "aplique")
                ?.conteudo.find((no) => no.tipo === "paragrafo");
              return [
                {
                  aulaId,
                  cursoId: aula.cursoId,
                  perguntaReflexao:
                    reflexao === undefined ? null : reflexao.pergunta,
                  paragrafoAplicacao:
                    paragrafo === undefined
                      ? null
                      : paragrafo.trechos.map(({ texto }) => texto).join(""),
                },
              ];
            });
          }).pipe(Effect.timeout("10 seconds")),
          { signal },
        ),
    ),
    autorizarMidia: autenticada(rotas.autorizarMidia).handler(
      ({ input, context, errors, signal }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            const cursos = yield* cursosVisiveis(context, errors);
            const referencias = new Set(input.arquivosIds);
            const autorizados = new Set<ArquivoMidiaId>();
            for (const curso of cursos) {
              for (const aula of curso.aulas) {
                for (const bloco of aula.publicada.blocos) {
                  switch (bloco.tipo) {
                    case "video":
                      if (referencias.has(bloco.arquivoId))
                        autorizados.add(bloco.arquivoId);
                      if (referencias.has(bloco.legendaId))
                        autorizados.add(bloco.legendaId);
                      break;
                    case "imagem":
                    case "material":
                      if (referencias.has(bloco.arquivoId))
                        autorizados.add(bloco.arquivoId);
                      break;
                  }
                }
              }
            }
            return input.arquivosIds.filter((arquivoId) =>
              autorizados.has(arquivoId),
            );
          }).pipe(Effect.timeout("10 seconds")),
          { signal },
        ),
    ),
  };
};

export const criarMockConteudo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  acervo: AcervoMock,
  pacoteVigente: Effect.Effect<PacoteContratado, unknown>,
  registrar: (empresaId: EmpresaId, em: Date, fato: ConteudoEvento) => void,
  lerPacoteDaSessao: (
    contexto: ContextoAutenticado,
  ) => PacoteContratado | undefined,
) => {
  const { jornadas, cursos, modulos, aulas, versoes, documentos, versoesDocs } =
    acervo;
  const modulosRemovidos = new Map<ModuloId, CursoId>();
  const aulasRemovidas = new Map<AulaId, ModuloId>();

  const modulosDoCurso = (id: CursoId) =>
    [...modulos.values()].filter((m) => m.cursoId === id).sort(porPosicao);
  const aulasDoModulo = (id: ModuloId) =>
    [...aulas.values()].filter((a) => a.moduloId === id).sort(porPosicao);
  // A remoção em cascata recebe o que existe: o curso, os módulos e as aulas
  // são percorridos a partir dos mapas, sem procurar por id o que pode faltar.
  const removerAula = (aula: AulaEditor) => {
    aulas.delete(aula.id);
    aulasRemovidas.set(aula.id, aula.moduloId);
  };
  const removerModulo = (modulo: ModuloEditor) => {
    modulos.delete(modulo.id);
    modulosRemovidos.set(modulo.id, modulo.cursoId);
    for (const aula of aulasDoModulo(modulo.id)) removerAula(aula);
  };
  const removerCurso = (id: CursoId) => {
    cursos.delete(id);
    for (const modulo of modulosDoCurso(id)) removerModulo(modulo);
    for (const [moduloId, cursoId] of modulosRemovidos) {
      if (cursoId !== id) continue;
      for (const [aulaId, aulaModuloId] of aulasRemovidas) {
        if (aulaModuloId !== moduloId) continue;
        acervo.aulasPublicadasAtuais.delete(aulaId);
        acervo.versoesPublicadasAulas.delete(aulaId);
        for (const [versaoId, versao] of versoes)
          if (versao.id === aulaId) versoes.delete(versaoId);
        aulasRemovidas.delete(aulaId);
      }
      modulosRemovidos.delete(moduloId);
    }
    acervo.apagarTopologia(id);
  };

  /** Uma página pela ordem do id, como o servidor: depois do cursor, até o limite. */
  const paginaPorId = <I extends string, T extends { readonly id: I }>(
    todos: readonly T[],
    {
      limite,
      cursor,
    }: { readonly limite: number; readonly cursor: { readonly id: I } | null },
  ) => {
    const ordenados = [...todos]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .filter((item) => cursor === null || item.id > cursor.id);
    const itens = ordenados.slice(0, limite);
    const ultimo = itens.at(-1);
    return {
      itens,
      proximoCursor:
        ordenados.length > limite && ultimo !== undefined
          ? { id: ultimo.id }
          : null,
    };
  };

  const g = contrato.conteudoGestao;
  const v = contrato.conteudoVersoes;
  return {
    conteudoGestao: {
      listarJornadas: autenticada(g.listarJornadas).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              return paginaPorId(
                [...jornadas.values()].map(
                  ({ id, pilar, nome, tema, descricao }) => ({
                    id,
                    pilar,
                    nome,
                    tema,
                    descricao,
                  }),
                ),
                input,
              );
            }),
          ),
      ),
      criarJornada: autenticada(g.criarJornada).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const id = jornadaIdSchema.parse(crypto.randomUUID());
              const jornada = { id, ...input };
              jornadas.set(id, jornada);
              acervo.atualizarPublicados();
              return jornada;
            }),
          ),
      ),
      editarJornada: autenticada(g.editarJornada).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(jornadas.get(input.jornadaId), errors);
              const jornada = { id: input.jornadaId, ...input.dados };
              jornadas.set(jornada.id, jornada);
              acervo.atualizarPublicados();
              return jornada;
            }),
          ),
      ),
      excluirJornada: autenticada(g.excluirJornada).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* apagar(jornadas, input.jornadaId, errors);
              for (const curso of cursos.values()) {
                if (curso.rascunho.jornadaId === input.jornadaId)
                  removerCurso(curso.id);
                else if (curso.publicado?.jornadaId === input.jornadaId)
                  cursos.set(curso.id, { ...curso, publicado: null });
              }
              acervo.atualizarPublicados();
            }),
          ),
      ),
      listarCursos: autenticada(g.listarCursos).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              return paginaPorId(
                [...cursos.values()]
                  .filter(
                    (curso) =>
                      input.jornadaId === null ||
                      curso.rascunho.jornadaId === input.jornadaId,
                  )
                  .map(({ id, rascunho, publicado }) => ({
                    id,
                    rascunho,
                    publicado,
                  })),
                input,
              );
            }),
          ),
      ),
      criarCurso: autenticada(g.criarCurso).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(jornadas.get(input.jornadaId), errors);
              const id = cursoIdSchema.parse(crypto.randomUUID());
              const curso = { id, rascunho: input, publicado: null };
              cursos.set(id, curso);
              return curso;
            }),
          ),
      ),
      editarCurso: autenticada(g.editarCurso).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(jornadas.get(input.dados.jornadaId), errors);
              const curso = {
                ...(yield* exigir(cursos.get(input.cursoId), errors)),
                rascunho: input.dados,
              };
              cursos.set(curso.id, curso);
              return curso;
            }),
          ),
      ),
      excluirCurso: autenticada(g.excluirCurso).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(cursos.get(input.cursoId), errors);
              removerCurso(input.cursoId);
              acervo.atualizarPublicados();
            }),
          ),
      ),
      publicarCurso: autenticada(g.publicarCurso).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const atual = yield* exigir(cursos.get(input.cursoId), errors);
              const curso = { ...atual, publicado: atual.rascunho };
              cursos.set(curso.id, curso);
              acervo.fotografarTopologia(curso.id);
              acervo.atualizarPublicados();
              registrar(context.empresaId, new Date(), {
                tipo: "curso.publicado",
                payload: { cursoId: curso.id },
              });
              return curso;
            }),
          ),
      ),
      listarModulos: autenticada(g.listarModulos).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(cursos.get(input.cursoId), errors);
              return modulosDoCurso(input.cursoId);
            }),
          ),
      ),
      criarModulo: autenticada(g.criarModulo).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(cursos.get(input.cursoId), errors);
              const id = moduloIdSchema.parse(crypto.randomUUID());
              const modulo = {
                id,
                cursoId: input.cursoId,
                posicao: posicaoFinal(modulosDoCurso(input.cursoId)),
                ...input.dados,
              };
              modulos.set(id, modulo);
              return modulo;
            }),
          ),
      ),
      editarModulo: autenticada(g.editarModulo).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const modulo = {
                ...(yield* exigir(modulos.get(input.moduloId), errors)),
                ...input.dados,
              };
              modulos.set(modulo.id, modulo);
              return modulo;
            }),
          ),
      ),
      excluirModulo: autenticada(g.excluirModulo).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              removerModulo(yield* exigir(modulos.get(input.moduloId), errors));
            }),
          ),
      ),
      reordenarModulos: autenticada(g.reordenarModulos).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(cursos.get(input.cursoId), errors);
              yield* reordenar(
                modulos,
                modulosDoCurso(input.cursoId),
                input.ids,
                errors,
              );
            }),
          ),
      ),
      listarAulas: autenticada(g.listarAulas).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(modulos.get(input.moduloId), errors);
              return aulasDoModulo(input.moduloId);
            }),
          ),
      ),
      criarAula: autenticada(g.criarAula).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(modulos.get(input.moduloId), errors);
              const id = aulaIdSchema.parse(crypto.randomUUID());
              const aula: AulaEditor = {
                id,
                moduloId: input.moduloId,
                posicao: posicaoFinal(aulasDoModulo(input.moduloId)),
                rascunho: { id, ...input.dados },
                publicada: null,
                versaoPublicadaId: null,
              };
              aulas.set(id, aula);
              acervo.aulasPublicadasAtuais.set(id, null);
              return aula;
            }),
          ),
      ),
      salvarRascunho: autenticada(g.salvarRascunho).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const atual = yield* exigir(aulas.get(input.aulaId), errors);
              const aula = {
                ...atual,
                rascunho: { id: atual.id, ...input.dados },
              };
              aulas.set(aula.id, aula);
              return aula;
            }),
          ),
      ),
      publicarAula: autenticada(g.publicarAula).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const atual = yield* exigir(aulas.get(input.aulaId), errors);
              const versaoId = versaoConteudoIdSchema.parse(
                crypto.randomUUID(),
              );
              aulas.set(atual.id, {
                ...atual,
                publicada: atual.rascunho,
                versaoPublicadaId: versaoId,
              });
              versoes.set(versaoId, atual.rascunho);
              acervo.versoesPublicadasAulas.set(atual.id, versaoId);
              acervo.aulasPublicadasAtuais.set(atual.id, atual.rascunho);
              acervo.atualizarPublicados();
              const { cursoId } = yield* exigir(
                modulos.get(atual.moduloId),
                errors,
              );
              registrar(context.empresaId, new Date(), {
                tipo: "aula.publicada",
                payload: { aulaId: atual.id, cursoId, versaoId },
              });
              return { versaoId };
            }),
          ),
      ),
      excluirAula: autenticada(g.excluirAula).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              removerAula(yield* exigir(aulas.get(input.aulaId), errors));
            }),
          ),
      ),
      reordenarAulas: autenticada(g.reordenarAulas).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* exigir(modulos.get(input.moduloId), errors);
              yield* reordenar(
                aulas,
                aulasDoModulo(input.moduloId),
                input.ids,
                errors,
              );
            }),
          ),
      ),
      listarDocumentos: autenticada(g.listarDocumentos).handler(
        ({ context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              return [...documentos.values()];
            }),
          ),
      ),
      criarDocumento: autenticada(g.criarDocumento).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const id = documentoApoioIdSchema.parse(crypto.randomUUID());
              const documento = { id, rascunho: input, publicado: null };
              documentos.set(id, documento);
              return documento;
            }),
          ),
      ),
      editarDocumento: autenticada(g.editarDocumento).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const documento = {
                ...(yield* exigir(documentos.get(input.documentoId), errors)),
                rascunho: input.dados,
              };
              documentos.set(documento.id, documento);
              return documento;
            }),
          ),
      ),
      publicarDocumento: autenticada(g.publicarDocumento).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const atual = yield* exigir(
                documentos.get(input.documentoId),
                errors,
              );
              const versaoId = versaoConteudoIdSchema.parse(
                crypto.randomUUID(),
              );
              documentos.set(atual.id, { ...atual, publicado: atual.rascunho });
              versoesDocs.set(versaoId, {
                id: atual.id,
                dados: atual.rascunho,
              });
              acervo.documentosPublicadosAtuais.set(atual.id, versaoId);
              registrar(context.empresaId, new Date(), {
                tipo: "documento_apoio.publicado",
                payload: { documentoId: atual.id, versaoId },
              });
              return { versaoId };
            }),
          ),
      ),
      excluirDocumento: autenticada(g.excluirDocumento).handler(
        ({ context, errors, input }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              yield* apagar(documentos, input.documentoId, errors);
              acervo.documentosPublicadosAtuais.delete(input.documentoId);
              for (const [id, doc] of versoesDocs)
                if (doc.id === input.documentoId) versoesDocs.delete(id);
            }),
          ),
      ),
    },
    conteudoVersoes: {
      fontesAutorizadas: autenticada(v.fontesAutorizadas).handler(
        ({ context, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              if (!context.papeis.includes("aluno"))
                return yield* Effect.fail(errors.SEM_PERMISSAO());
              const pacote = yield* exigir(lerPacoteDaSessao(context), errors);
              const aulas = yield* Effect.forEach(
                [...acervo.catalogo.cursos.values()]
                  .filter((curso) => cursoNoPacote(curso, pacote))
                  .flatMap(({ base }) =>
                    base.modulos.flatMap(({ aulas }) =>
                      aulas.map(({ id }) => ({ aulaId: id, cursoId: base.id })),
                    ),
                  ),
                ({ aulaId, cursoId }) =>
                  exigir(
                    acervo.versoesPublicadasAulas.get(aulaId),
                    errors,
                  ).pipe(
                    Effect.map((versaoId) => ({ aulaId, versaoId, cursoId })),
                  ),
              );
              const documentos = [...acervo.documentosPublicadosAtuais].map(
                ([documentoId, versaoId]) => ({ documentoId, versaoId }),
              );
              return { aulas, documentos };
            }),
          ),
      ),
      aula: autenticada(v.aula).handler(({ context, input, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (context.papeis.length === 0)
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const versao = yield* exigir(versoes.get(input.versaoId), errors);
            if (versao.id !== input.aulaId)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            if (!context.papeis.includes("plataforma")) {
              const aula = yield* exigir(
                acervo.catalogo.aulas.get(versao.id),
                errors,
              );
              const curso = yield* exigir(
                acervo.catalogo.cursos.get(aula.cursoId),
                errors,
              );
              const pacote = yield* pacoteVigente;
              if (!cursoNoPacote(curso, pacote)) {
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              }
            }
            return versao;
          }),
        ),
      ),
      documento: autenticada(v.documento).handler(
        ({ context, input, errors }) =>
          Effect.runPromise(
            Effect.gen(function* () {
              yield* plataforma(context, errors);
              const { id, dados } = yield* exigir(
                versoesDocs.get(input.versaoId),
                errors,
              );
              if (id !== input.documentoId)
                return yield* Effect.fail(errors.NAO_ENCONTRADO());
              return { id, ...dados };
            }),
          ),
      ),
    },
  };
};
