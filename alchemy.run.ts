import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

import type { HashSenha } from "./packages/servidor/src/hash-senha.ts";

const origemPostgres = (url: string) => {
  const analisada = new URL(url);
  const porta = analisada.port === "" ? 5432 : Number(analisada.port);
  const senha = decodeURIComponent(analisada.password);
  if (senha === "") {
    throw new Error("URL do Postgres sem senha");
  }
  return {
    scheme: "postgres" as const,
    host: analisada.hostname,
    port: porta,
    database: analisada.pathname.replace(/^\//, ""),
    user: decodeURIComponent(analisada.username),
    password: Redacted.make(senha),
  };
};

const origemPostgresLocal = {
  scheme: "postgres" as const,
  host: "localhost",
  port: 55432,
  database: "mind_cms",
  user: "mind_app",
  password: Redacted.make("mind_app"),
};

export const FilaEventos = Cloudflare.Queues.Queue("FilaEventos");
export const Midia = Cloudflare.R2.Bucket("Midia");

export const Worker = Cloudflare.Worker("Servidor", {
  main: "./packages/servidor/src/worker.ts",
  compatibility: {
    flags: ["nodejs_compat"],
    date: "2026-12-19",
  },
  env: {
    CONEXAO_BANCO: Effect.gen(function* () {
      const urlBanco = yield* Config.Redacted("DATABASE_URL_APP");
      return yield* Cloudflare.Hyperdrive.Connection("ConexaoBanco", {
        origin: origemPostgres(Redacted.value(urlBanco)),
        dev: origemPostgresLocal,
      });
    }),
    FILA_EVENTOS: FilaEventos,
    MIDIA: Midia,
    HASH_SENHA: Cloudflare.DurableObject<HashSenha>("HashSenha"),
  },
});

export type WorkerEnv = Cloudflare.InferEnv<typeof Worker>;

export default Alchemy.Stack(
  "mind-cms",
  {
    providers: Cloudflare.providers(),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const fila = yield* FilaEventos;
    yield* Midia;
    const worker = yield* Worker;
    yield* Cloudflare.Queues.Consumer("ConsumidorEventos", {
      queueId: fila.queueId,
      scriptName: worker.workerName,
    });
    return {
      url: worker.url,
    };
  }),
);
