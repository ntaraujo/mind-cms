import {
  empresaIdSchema,
  usuarioIdSchema,
  type AulaId,
  type ContextoAutenticado,
  type DocumentoApoioId,
  type FontesPublicadas,
  type PublicacaoAtualAulaParaIndice,
  type PublicacaoAtualDocumentoParaIndice,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { exigirLinha, SemPermissaoConteudo } from "./gestao";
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
    aulaAtual: (aulaId: AulaId) =>
      global((tx) =>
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
          } satisfies PublicacaoAtualAulaParaIndice;
        }),
      ),
    documentoAtual: (documentoId: DocumentoApoioId) =>
      global((tx) =>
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
                eq(versoesDocumento.id, documentosConteudo.versaoPublicadaId),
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
          } satisfies PublicacaoAtualDocumentoParaIndice;
        }),
      ),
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
