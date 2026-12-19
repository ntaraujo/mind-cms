import {
  empresaIdSchema,
  usuarioIdSchema,
  type AulaPublicadaParaIndice,
  type ContextoAutenticado,
  type FontesPublicadas,
  type VersaoAulaPublicadaRef,
  type VersaoDocumentoPublicadoRef,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { exigirLinha, SemPermissaoConteudo } from "./gestao";
import {
  leitura,
  prepararEscopoConteudo,
  type ResolverPacoteConteudo,
} from "./leitura";
import {
  aulasConteudo,
  cursosPublicados,
  documentosConteudo,
  modulosConteudo,
  versoesAula,
} from "./schema";

const sistema = {
  empresaId: empresaIdSchema.parse("sistema-conteudo"),
  usuarioId: usuarioIdSchema.parse("leitor-indice-conteudo"),
};
const escopoVazio = { cursos: [], jornadas: [] };

/** Capacidade exclusivamente de leitura, fornecida ao consumidor de eventos na composição. */
export const criarLeitorConteudoPublicado = (
  abrirBanco: Effect.Effect<BancoComContexto>,
  resolverPacote: ResolverPacoteConteudo,
) => {
  const global = <A, E>(
    ler: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
  ) =>
    Effect.gen(function* () {
      const banco = yield* abrirBanco;
      return yield* banco.executar(sistema, (tx) =>
        prepararEscopoConteudo(tx, true, escopoVazio).pipe(
          Effect.andThen(ler(tx)),
        ),
      );
    }).pipe(Effect.scoped);

  return {
    aula: ({ aulaId, versaoId }: VersaoAulaPublicadaRef) =>
      global((tx) =>
        Effect.gen(function* () {
          const linhas = yield* tx.consultas
            .select({
              dados: versoesAula.dados,
              cursoId: modulosConteudo.cursoId,
              jornadaId: cursosPublicados.jornadaId,
            })
            .from(versoesAula)
            .innerJoin(aulasConteudo, eq(aulasConteudo.id, versoesAula.aulaId))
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
                eq(versoesAula.aulaId, aulaId),
                eq(versoesAula.id, versaoId),
                eq(versoesAula.publicada, true),
              ),
            );
          const { dados, cursoId, jornadaId } = yield* exigirLinha(
            linhas,
            "versão publicada de aula",
            versaoId,
          );
          return {
            aula: { id: aulaId, ...dados },
            cursoId,
            jornadaId,
          } satisfies AulaPublicadaParaIndice;
        }),
      ),
    documento: ({ documentoId, versaoId }: VersaoDocumentoPublicadoRef) =>
      global((tx) => leitura(tx).documentoVersao(documentoId, versaoId)),
    fontesAutorizadas: (contexto: ContextoAutenticado) =>
      Effect.gen(function* () {
        if (contexto.papeis.length === 0)
          return yield* Effect.fail(new SemPermissaoConteudo());
        const banco = yield* abrirBanco;
        const aulas = yield* banco.executar(contexto, (tx) =>
          resolverPacote(tx).pipe(
            Effect.flatMap((pacote) =>
              prepararEscopoConteudo(tx, false, pacote),
            ),
            Effect.andThen(
              tx.consultas
                .select({
                  aulaId: aulasConteudo.id,
                  versaoId: versoesAula.id,
                  cursoId: modulosConteudo.cursoId,
                })
                .from(aulasConteudo)
                .innerJoin(
                  modulosConteudo,
                  eq(modulosConteudo.id, aulasConteudo.moduloId),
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
        const documentos = yield* global((tx) =>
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
  };
};
