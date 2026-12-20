import {
  contrato,
  empresaIdSchema,
  usuarioIdSchema,
  type ContextoAutenticado,
  type ContextoIndexacaoConteudo,
  type EmpresaId,
  type FontesPublicadas,
  type RotaImplementavel,
} from "@mind/contrato";
import { implement } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import {
  ConteudoNaoEncontrado,
  exigirLinha,
  SemPermissaoConteudo,
} from "./gestao";
import { prepararEscopoConteudo, type ResolverPacoteConteudo } from "./leitura";
import {
  aulasConteudo,
  cursosPublicados,
  documentosConteudo,
  modulosConteudo,
  modulosPublicados,
  versoesAula,
  versoesDocumento,
} from "./schema";

const usuarioLeituraIndice = usuarioIdSchema.parse("leitor-indice-conteudo");
const lerParaIndice = <A, E>(
  abrirBanco: Effect.Effect<BancoComContexto>,
  empresaId: EmpresaId,
  ler: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
) =>
  Effect.gen(function* () {
    const banco = yield* abrirBanco;
    return yield* banco.executar(
      { empresaId, usuarioId: usuarioLeituraIndice },
      (tx) =>
        prepararEscopoConteudo(tx, true, { cursos: [], jornadas: [] }).pipe(
          Effect.andThen(ler(tx)),
        ),
    );
  }).pipe(Effect.scoped);

export const criarRotasIndexacaoConteudo = (
  abrirBanco: Effect.Effect<BancoComContexto>,
) => {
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
  const v = contrato.conteudoVersoes;
  return {
    aulaAtual: indexacao(v.aulaAtual).handler(({ context, input, errors }) => {
      const { publicacao } = context;
      const { aulaId } = input;
      if (
        publicacao.tipo !== "aula.publicada" ||
        publicacao.payload.aulaId !== aulaId
      ) {
        throw errors.SEM_PERMISSAO();
      }
      return Effect.runPromise(
        lerParaIndice(abrirBanco, publicacao.empresa, (tx) =>
          Effect.gen(function* () {
            const linhas = yield* tx.consultas
              .select({
                versaoId: versoesAula.id,
                dados: versoesAula.dados,
                cursoId: modulosConteudo.cursoId,
                jornadaId: cursosPublicados.jornadaId,
              })
              .from(aulasConteudo)
              .innerJoin(
                versoesAula,
                and(
                  eq(versoesAula.aulaId, aulasConteudo.id),
                  eq(versoesAula.id, aulasConteudo.versaoPublicadaId),
                ),
              )
              .innerJoin(
                modulosConteudo,
                eq(modulosConteudo.id, aulasConteudo.moduloId),
              )
              .leftJoin(
                cursosPublicados,
                eq(cursosPublicados.id, modulosConteudo.cursoId),
              )
              .where(
                and(
                  eq(aulasConteudo.id, aulaId),
                  eq(versoesAula.publicada, true),
                ),
              );
            const { versaoId, dados, cursoId, jornadaId } = yield* exigirLinha(
              linhas,
              "publicação atual de aula",
              aulaId,
            );
            return {
              versaoId,
              aula: { id: aulaId, ...dados },
              cursoId,
              jornadaId,
            };
          }),
        ).pipe(
          Effect.catchIf(
            (erro) => erro instanceof ConteudoNaoEncontrado,
            (cause) => Effect.fail(errors.NAO_ENCONTRADO({ cause })),
          ),
        ),
      );
    }),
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
        return Effect.runPromise(
          lerParaIndice(abrirBanco, publicacao.empresa, (tx) =>
            Effect.gen(function* () {
              const linhas = yield* tx.consultas
                .select({
                  versaoId: versoesDocumento.id,
                  dados: versoesDocumento.dados,
                })
                .from(documentosConteudo)
                .innerJoin(
                  versoesDocumento,
                  and(
                    eq(versoesDocumento.documentoId, documentosConteudo.id),
                    eq(
                      versoesDocumento.id,
                      documentosConteudo.versaoPublicadaId,
                    ),
                  ),
                )
                .where(eq(documentosConteudo.id, documentoId));
              const { versaoId, dados } = yield* exigirLinha(
                linhas,
                "publicação atual de documento",
                documentoId,
              );
              return {
                versaoId,
                documento: { id: documentoId, ...dados },
              };
            }),
          ).pipe(
            Effect.catchIf(
              (erro) => erro instanceof ConteudoNaoEncontrado,
              (cause) => Effect.fail(errors.NAO_ENCONTRADO({ cause })),
            ),
          ),
        );
      },
    ),
  };
};

const empresaLeituraDocumentos = empresaIdSchema.parse("sistema-conteudo");

export const criarLeitorConteudoPublicado = (
  abrirBanco: Effect.Effect<BancoComContexto>,
  resolverPacote: ResolverPacoteConteudo,
) => ({
  fontesAutorizadas: (contexto: ContextoAutenticado) =>
    Effect.gen(function* () {
      if (contexto.papeis.length === 0)
        return yield* Effect.fail(new SemPermissaoConteudo());
      const pacote = yield* resolverPacote(contexto);
      const banco = yield* abrirBanco;
      const aulas = yield* banco.executar(contexto, (tx) =>
        prepararEscopoConteudo(tx, false, pacote).pipe(
          Effect.andThen(
            tx.consultas
              .select({
                aulaId: aulasConteudo.id,
                versaoId: versoesAula.id,
                cursoId: modulosPublicados.cursoId,
              })
              .from(aulasConteudo)
              .innerJoin(
                modulosPublicados,
                eq(modulosPublicados.id, aulasConteudo.moduloId),
              )
              .innerJoin(
                versoesAula,
                and(
                  eq(versoesAula.id, aulasConteudo.versaoPublicadaId),
                  eq(versoesAula.publicada, true),
                ),
              ),
          ),
        ),
      );
      const documentos = yield* lerParaIndice(
        abrirBanco,
        empresaLeituraDocumentos,
        (tx) =>
          tx.consultas
            .select({
              documentoId: documentosConteudo.id,
              versaoId: documentosConteudo.versaoPublicadaId,
            })
            .from(documentosConteudo)
            .pipe(
              Effect.map((linhas) =>
                linhas.flatMap(({ documentoId, versaoId }) =>
                  versaoId === null ? [] : [{ documentoId, versaoId }],
                ),
              ),
            ),
      );
      return { aulas, documentos } satisfies FontesPublicadas;
    }).pipe(Effect.scoped),
});
