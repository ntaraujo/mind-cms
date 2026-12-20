import type { ContextoServicoVinculo, VinculoPorFato } from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Data, Effect } from "effect";
import { Pool } from "pg";

import { membroIdentidade, usuarioIdentidade } from "./schema";

export class ErroLeituraVinculo extends Data.TaggedError("ErroLeituraVinculo")<{
  readonly causa: unknown;
}> {}

export const criarLeituraVinculoPorFato =
  (url: string) => (contexto: ContextoServicoVinculo) => {
    const { empresa, payload } = contexto.fato;
    const { usuarioId } = payload;
    const escopo = `identidade-servico:vinculo:${[...empresa].length}:${empresa}:${usuarioId}`;

    return Effect.acquireUseRelease(
      Effect.sync(
        () =>
          new Pool({
            connectionString: url,
            max: 1,
            connectionTimeoutMillis: 5_000,
            statement_timeout: 5_000,
          }),
      ),
      (client) =>
        Effect.tryPromise({
          try: () =>
            drizzle({ client }).transaction(async (tx) => {
              await tx.execute(
                sql`select set_config('app.identidade_credenciais', '', true), set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true), set_config('app.identidade_chave_hash', '', true), set_config('app.escopo', ${escopo}, true), set_config('app.identidade_contexto_empresa', '', true)`,
              );
              const [aluno] = await tx
                .select({ banido: usuarioIdentidade.banned })
                .from(membroIdentidade)
                .innerJoin(
                  usuarioIdentidade,
                  eq(usuarioIdentidade.id, membroIdentidade.userId),
                )
                .where(
                  and(
                    eq(membroIdentidade.organizationId, empresa),
                    eq(membroIdentidade.userId, usuarioId),
                    eq(membroIdentidade.role, "aluno"),
                  ),
                );
              const resultado: VinculoPorFato =
                aluno !== undefined && aluno.banido !== true
                  ? { situacao: "ativo", empresaId: empresa, usuarioId }
                  : { situacao: "ausente" };
              return resultado;
            }),
          catch: (causa) => new ErroLeituraVinculo({ causa }),
        }),
      (client) => Effect.promise(() => client.end()),
    );
  };
