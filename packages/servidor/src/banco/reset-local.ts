import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Effect } from "effect";
import { Client, Pool } from "pg";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "./config-local";

const database = nomeBancoDaIssue(process.env["MIND_ISSUE"]);
const conexaoAdmin = {
  host: hostPostgresLocal,
  port: portaPostgresLocal,
  user: "postgres",
  password: "",
  ssl: false,
};

/** Falha de uma etapa da recriação do banco local, com a causa original. */
class FalhaResetLocal extends Error {
  readonly _tag = "FalhaResetLocal";
  constructor(
    readonly etapa:
      | "conectar_admin"
      | "recriar_banco"
      | "encerrar_admin"
      | "aplicar_migrations"
      | "encerrar_pool",
    cause: unknown,
  ) {
    super(`Falha ao recriar o banco local: ${etapa}`, { cause });
  }
}

const naEtapa = (etapa: FalhaResetLocal["etapa"]) => (cause: unknown) =>
  new FalhaResetLocal(etapa, cause);

const admin = new Client({ ...conexaoAdmin, database: "postgres" });

await Effect.runPromise(
  Effect.gen(function* () {
    yield* Effect.acquireUseRelease(
      Effect.tryPromise({
        try: () => admin.connect(),
        catch: naEtapa("conectar_admin"),
      }),
      () =>
        Effect.tryPromise({
          try: async () => {
            // O nome tem alfabeto fixo (prefixo + número) e nunca designa o banco integrado.
            await admin.query(`DROP DATABASE IF EXISTS "${database}"`);
            await admin.query(`CREATE DATABASE "${database}"`);
          },
          catch: naEtapa("recriar_banco"),
        }),
      () =>
        Effect.tryPromise({
          try: () => admin.end(),
          catch: naEtapa("encerrar_admin"),
        }),
    );
    yield* Effect.acquireUseRelease(
      Effect.sync(
        () =>
          new Pool({
            ...conexaoAdmin,
            database,
            options: "-c search_path=public",
          }),
      ),
      (cliente) =>
        Effect.tryPromise({
          try: () =>
            migrate(drizzle({ client: cliente }), {
              migrationsFolder: "packages/servidor/migrations",
            }),
          catch: naEtapa("aplicar_migrations"),
        }),
      (cliente) =>
        Effect.tryPromise({
          try: () => cliente.end(),
          catch: naEtapa("encerrar_pool"),
        }),
    );
  }),
);

console.log(`Banco local ${database} recriado e migrations aplicadas.`);
