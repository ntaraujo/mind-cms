import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Console, Data, Effect } from "effect";
import { Client, Pool } from "pg";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "./config-local";

const conexaoAdmin = {
  host: hostPostgresLocal,
  port: portaPostgresLocal,
  user: "postgres",
  password: "",
  ssl: false,
};

/** Falha de uma etapa da recriação do banco local, com a causa original. */
class FalhaResetLocal extends Data.TaggedError("FalhaResetLocal")<{
  readonly etapa:
    | "conectar_admin"
    | "apagar_banco"
    | "criar_banco"
    | "encerrar_admin"
    | "aplicar_migrations"
    | "encerrar_pool";
  readonly causa: unknown;
}> {}

const naEtapa = (etapa: FalhaResetLocal["etapa"]) => (causa: unknown) =>
  new FalhaResetLocal({ etapa, causa });

const admin = new Client({ ...conexaoAdmin, database: "postgres" });

// A recriação da carga de demonstração importa este arquivo e espera o fim da
// avaliação do módulo: por isso o efeito roda aqui no nível do módulo.
await Effect.runPromise(
  Effect.gen(function* () {
    const database = yield* nomeBancoDaIssue(process.env["MIND_ISSUE"]);
    yield* Effect.acquireUseRelease(
      Effect.tryPromise({
        try: () => admin.connect(),
        catch: naEtapa("conectar_admin"),
      }),
      // O nome tem alfabeto fixo (prefixo + número) e nunca designa o banco integrado.
      () =>
        Effect.tryPromise({
          try: () => admin.query(`DROP DATABASE IF EXISTS "${database}"`),
          catch: naEtapa("apagar_banco"),
        }).pipe(
          Effect.andThen(
            Effect.tryPromise({
              try: () => admin.query(`CREATE DATABASE "${database}"`),
              catch: naEtapa("criar_banco"),
            }),
          ),
        ),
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
    yield* Console.log(
      `Banco local ${database} recriado e migrations aplicadas.`,
    );
  }),
);
