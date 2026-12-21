import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect } from "effect";

import {
  hostPostgresLocal,
  nomeBancoDaIssue,
  portaPostgresLocal,
} from "../../src/banco/config-local";
import { carregarIdentidadesLocais, lerSenhaDemo } from "./carga-local";

BunRuntime.runMain(
  Effect.gen(function* () {
    const banco = yield* nomeBancoDaIssue(process.env["MIND_ISSUE"]);
    const url = `postgres://mind_app@${hostPostgresLocal}:${portaPostgresLocal}/${banco}`;
    yield* carregarIdentidadesLocais(
      url,
      {
        aluno: yield* lerSenhaDemo("MIND_DEMO_SENHA_ALUNO"),
        admin: yield* lerSenhaDemo("MIND_DEMO_SENHA_ADMIN"),
        plataforma: yield* lerSenhaDemo("MIND_DEMO_SENHA_PLATAFORMA"),
      },
      new Date(),
    );
    yield* Console.log(
      `Identidades de demonstração carregadas no banco local ${banco}.`,
    );
  }),
);
