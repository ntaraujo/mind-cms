import { contrato, type ContextoAutenticado } from "@mind/contrato";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import type { criarDefinidores } from "../../src/rotas/contexto";
import {
  ConteudoNaoEncontrado,
  gestao,
  OrdemConteudoInvalida,
  SemPermissaoConteudo,
} from "./gestao";
import { criarLeitorFontesAutorizadas } from "./indice";
import {
  leitura,
  prepararEscopoConteudo,
  type ResolverPacoteConteudo,
} from "./leitura";
import { apresentarAula } from "./apresentacao";

export interface DependenciasConteudo {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly resolverPacote: ResolverPacoteConteudo;
  readonly lerMidia: (
    contexto: ContextoAutenticado,
  ) => Parameters<typeof apresentarAula>[1];
}

interface ErrosConteudo {
  readonly NAO_ENCONTRADO: (options?: { readonly cause: unknown }) => Error;
  readonly SEM_PERMISSAO: (options?: { readonly cause: unknown }) => Error;
  readonly ENTRADA_INVALIDA: (options?: { readonly cause: unknown }) => Error;
}

export const criarRotasConteudo = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  { abrirBanco, resolverPacote, lerMidia }: DependenciasConteudo,
) => {
  const executarEfeito = <A, E>(
    context: ContextoAutenticado,
    errors: ErrosConteudo,
    papel: "leitura" | "gestao",
    corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) =>
    Effect.scoped(
      Effect.gen(function* () {
        const plataforma = papel === "gestao";
        if (
          plataforma
            ? !context.papeis.includes("plataforma")
            : context.papeis.length === 0
        ) {
          return yield* Effect.fail(new SemPermissaoConteudo());
        }
        const escopo = plataforma
          ? { jornadas: [], cursos: [] }
          : yield* resolverPacote(context);
        const banco = yield* abrirBanco;
        return yield* banco.executar(context, (tx) =>
          prepararEscopoConteudo(tx, plataforma, escopo).pipe(
            Effect.andThen(corpo(tx)),
          ),
        );
      }),
    ).pipe(
      // Prazo da operação inteira: ao vencer, falha por prazo (§2.5).
      Effect.timeout("30 seconds"),
      Effect.catchIf(
        (erro) => erro instanceof SemPermissaoConteudo,
        (cause) => Effect.fail(errors.SEM_PERMISSAO({ cause })),
      ),
      Effect.catchIf(
        (erro) => erro instanceof ConteudoNaoEncontrado,
        (cause) => Effect.fail(errors.NAO_ENCONTRADO({ cause })),
      ),
      Effect.catchIf(
        (erro) => erro instanceof OrdemConteudoInvalida,
        (cause) => Effect.fail(errors.ENTRADA_INVALIDA({ cause })),
      ),
    );
  const executar = <A, E>(
    context: ContextoAutenticado,
    errors: ErrosConteudo,
    papel: "leitura" | "gestao",
    corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) => Effect.runPromise(executarEfeito(context, errors, papel, corpo));

  const ler = <A, E>(
    c: ContextoAutenticado,
    e: ErrosConteudo,
    f: (op: ReturnType<typeof leitura>) => Effect.Effect<A, E>,
  ) => executar(c, e, "leitura", (tx) => f(leitura(tx)));
  const gerir = <A, E>(
    c: ContextoAutenticado,
    e: ErrosConteudo,
    f: (op: ReturnType<typeof gestao>) => Effect.Effect<A, E>,
  ) => executar(c, e, "gestao", (tx) => f(gestao(c, tx)));

  const a = contrato.conteudo;
  const g = contrato.conteudoGestao;
  const v = contrato.conteudoVersoes;
  const lerFontesAutorizadas = criarLeitorFontesAutorizadas(
    abrirBanco,
    resolverPacote,
  );
  return {
    conteudo: {
      catalogo: autenticada(a.catalogo).handler(({ context, errors }) =>
        ler(context, errors, (op) => op.catalogo()),
      ),
      jornada: autenticada(a.jornada).handler(({ context, errors, input }) =>
        ler(context, errors, (op) => op.jornada(input.jornadaId)),
      ),
      jornadaParaConclusao: autenticada(a.jornadaParaConclusao).handler(
        ({ context, errors, input }) =>
          ler(context, errors, (op) =>
            op.jornadaParaConclusao(input.jornadaId),
          ),
      ),
      cursosParaProgresso: autenticada(a.cursosParaProgresso).handler(
        ({ context, errors, input, signal }) =>
          Effect.runPromise(
            executarEfeito(context, errors, "leitura", (tx) =>
              leitura(tx).cursosParaProgresso(input.cursosIds),
            ).pipe(Effect.timeout("10 seconds")),
            { signal },
          ),
      ),
      curso: autenticada(a.curso).handler(
        ({ context, errors, input, signal }) =>
          Effect.runPromise(
            executarEfeito(context, errors, "leitura", (tx) =>
              leitura(tx).curso(input),
            ).pipe(Effect.timeout("10 seconds")),
            { signal },
          ),
      ),
      aula: autenticada(a.aula).handler(({ context, errors, input, signal }) =>
        Effect.runPromise(
          executarEfeito(context, errors, "leitura", (tx) =>
            leitura(tx).aula(input.aulaId),
          ).pipe(
            Effect.timeout("10 seconds"),
            Effect.flatMap(({ aula, curso, modulo, anterior, proxima }) =>
              apresentarAula(aula, lerMidia(context)).pipe(
                Effect.map((apresentada) => ({
                  aula: apresentada,
                  curso,
                  modulo,
                  anterior,
                  proxima,
                })),
              ),
            ),
          ),
          { signal },
        ),
      ),
      atividades: autenticada(a.atividades).handler(
        ({ context, errors, input, signal }) =>
          Effect.runPromise(
            executarEfeito(context, errors, "leitura", (tx) =>
              leitura(tx).atividades(input.aulasIds),
            ).pipe(Effect.timeout("10 seconds")),
            { signal },
          ),
      ),
      autorizarMidia: autenticada(a.autorizarMidia).handler(
        ({ context, errors, input, signal }) =>
          Effect.runPromise(
            executarEfeito(context, errors, "leitura", (tx) =>
              leitura(tx).autorizarMidia(input.arquivosIds),
            ).pipe(Effect.timeout("10 seconds")),
            { signal },
          ),
      ),
    },
    conteudoGestao: {
      listarJornadas: autenticada(g.listarJornadas).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.listarJornadas(input)),
      ),
      criarJornada: autenticada(g.criarJornada).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.criarJornada(input)),
      ),
      editarJornada: autenticada(g.editarJornada).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.editarJornada(input.jornadaId, input.dados),
          ),
      ),
      excluirJornada: autenticada(g.excluirJornada).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.excluirJornada(input.jornadaId)),
      ),
      listarCursos: autenticada(g.listarCursos).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.listarCursos(input)),
      ),
      criarCurso: autenticada(g.criarCurso).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.criarCurso(input)),
      ),
      editarCurso: autenticada(g.editarCurso).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.editarCurso(input.cursoId, input.dados),
          ),
      ),
      excluirCurso: autenticada(g.excluirCurso).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.excluirCurso(input.cursoId)),
      ),
      publicarCurso: autenticada(g.publicarCurso).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.publicarCurso(input.cursoId)),
      ),
      listarModulos: autenticada(g.listarModulos).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.listarModulos(input.cursoId)),
      ),
      criarModulo: autenticada(g.criarModulo).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.criarModulo(input.cursoId, input.dados),
          ),
      ),
      editarModulo: autenticada(g.editarModulo).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.editarModulo(input.moduloId, input.dados),
          ),
      ),
      excluirModulo: autenticada(g.excluirModulo).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.excluirModulo(input.moduloId)),
      ),
      reordenarModulos: autenticada(g.reordenarModulos).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.reordenarModulos(input.cursoId, input.ids),
          ),
      ),
      listarAulas: autenticada(g.listarAulas).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.listarAulas(input.moduloId)),
      ),
      criarAula: autenticada(g.criarAula).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.criarAula(input.moduloId, input.dados),
          ),
      ),
      salvarRascunho: autenticada(g.salvarRascunho).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.salvarRascunho(input.aulaId, input.dados),
          ),
      ),
      publicarAula: autenticada(g.publicarAula).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.publicarAula(input.aulaId)),
      ),
      excluirAula: autenticada(g.excluirAula).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.excluirAula(input.aulaId)),
      ),
      reordenarAulas: autenticada(g.reordenarAulas).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.reordenarAulas(input.moduloId, input.ids),
          ),
      ),
      listarDocumentos: autenticada(g.listarDocumentos).handler(
        ({ context, errors }) =>
          gerir(context, errors, (op) => op.listarDocumentos()),
      ),
      criarDocumento: autenticada(g.criarDocumento).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) => op.criarDocumento(input)),
      ),
      editarDocumento: autenticada(g.editarDocumento).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.editarDocumento(input.documentoId, input.dados),
          ),
      ),
      publicarDocumento: autenticada(g.publicarDocumento).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.publicarDocumento(input.documentoId),
          ),
      ),
      excluirDocumento: autenticada(g.excluirDocumento).handler(
        ({ context, errors, input }) =>
          gerir(context, errors, (op) =>
            op.excluirDocumento(input.documentoId),
          ),
      ),
    },
    conteudoVersoes: {
      fontesAutorizadas: autenticada(v.fontesAutorizadas).handler(
        ({ context, errors }) =>
          Effect.runPromise(
            lerFontesAutorizadas(context).pipe(
              Effect.timeout("30 seconds"),
              Effect.catchIf(
                (erro) => erro instanceof SemPermissaoConteudo,
                (cause) => Effect.fail(errors.SEM_PERMISSAO({ cause })),
              ),
            ),
          ),
      ),
      aula: autenticada(v.aula).handler(({ context, errors, input }) =>
        executar(
          context,
          errors,
          context.papeis.includes("plataforma") ? "gestao" : "leitura",
          (tx) => leitura(tx).aulaVersao(input.aulaId, input.versaoId),
        ),
      ),
      documento: autenticada(v.documento).handler(
        ({ context, errors, input }) =>
          executar(context, errors, "gestao", (tx) =>
            leitura(tx).documentoVersao(input.documentoId, input.versaoId),
          ),
      ),
    },
  };
};
