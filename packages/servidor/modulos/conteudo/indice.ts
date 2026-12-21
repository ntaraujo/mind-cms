import {
  type ContextoAutenticado,
  type FontesPublicadas,
} from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { SemPermissaoConteudo } from "./gestao";
import { prepararEscopoConteudo, type ResolverPacoteConteudo } from "./leitura";
import {
  aulasPublicadas,
  aulasTopologiaPublicada,
  documentosPublicados,
  modulosPublicados,
  versoesAula,
} from "./schema";

export const criarLeitorFontesAutorizadas =
  (
    abrirBanco: Effect.Effect<BancoComContexto>,
    resolverPacote: ResolverPacoteConteudo,
  ) =>
  (contexto: ContextoAutenticado) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno"))
          return yield* new SemPermissaoConteudo();
        const pacote = yield* resolverPacote(contexto);
        const banco = yield* abrirBanco;
        return yield* banco.executar(contexto, (tx) =>
          prepararEscopoConteudo(tx, false, pacote).pipe(
            Effect.andThen(
              Effect.gen(function* () {
                const aulas = yield* tx.consultas
                  .select({
                    aulaId: aulasTopologiaPublicada.aulaId,
                    versaoId: versoesAula.id,
                    cursoId: modulosPublicados.cursoId,
                  })
                  .from(aulasTopologiaPublicada)
                  .innerJoin(
                    modulosPublicados,
                    eq(modulosPublicados.id, aulasTopologiaPublicada.moduloId),
                  )
                  .innerJoin(
                    aulasPublicadas,
                    eq(aulasPublicadas.aulaId, aulasTopologiaPublicada.aulaId),
                  )
                  .innerJoin(
                    versoesAula,
                    and(
                      eq(versoesAula.id, aulasPublicadas.versaoId),
                      eq(versoesAula.publicada, true),
                    ),
                  );
                yield* tx.consultas.execute(
                  sql`select set_config('app.conteudo_papeis_sessao', ${JSON.stringify(contexto.papeis)}, true)`,
                );
                const documentos = yield* tx.consultas
                  .select({
                    documentoId: documentosPublicados.documentoId,
                    versaoId: documentosPublicados.versaoId,
                  })
                  .from(documentosPublicados);
                return { aulas, documentos } satisfies FontesPublicadas;
              }),
            ),
          ),
        );
      }),
    );
