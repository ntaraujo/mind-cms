import type { SeloPublico } from "@mind/contrato";
import { eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import type { ErroBanco, TransacaoComContexto } from "../../src/banco/servico";
import { FalhaProgresso } from "./portas";
import { certificados } from "./schema";

export interface LeituraPublicaSelo {
  readonly executarPorCodigo: (
    codigoSelo: string,
    ler: (
      tx: TransacaoComContexto,
    ) => Effect.Effect<SeloPublico, FalhaProgresso | ErroBanco>,
  ) => Effect.Effect<SeloPublico, FalhaProgresso>;
}

export const criarLerSelo =
  (banco: LeituraPublicaSelo) => (codigoSelo: string) =>
    banco
      .executarPorCodigo(codigoSelo, (tx) =>
        Effect.gen(function* () {
          yield* tx.consultas.execute(
            sql`select set_config('app.codigo_selo', ${codigoSelo}, true)`,
          );
          const linhas = yield* tx.consultas
            .select({
              codigoSelo: certificados.codigoSelo,
              tipo: certificados.tipo,
              titulo: certificados.titulo,
              pessoa: certificados.pessoa,
              emitidoEm: certificados.emitidoEm,
            })
            .from(certificados)
            .where(eq(certificados.codigoSelo, codigoSelo))
            .limit(1);
          const selo = linhas[0];
          if (selo === undefined) {
            return yield* new FalhaProgresso({
              tipo: "nao_encontrado",
              causa: new Error("Selo não encontrado"),
            });
          }
          yield* tx.consultas.execute(
            sql`select set_config('app.codigo_selo', ${""}, true)`,
          );
          return { ...selo, emitidoEm: selo.emitidoEm.toISOString() };
        }),
      )
      .pipe(
        Effect.timeout("5 seconds"),
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      );
