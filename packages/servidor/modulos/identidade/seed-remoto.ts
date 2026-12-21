import { BunRuntime } from "@effect/platform-bun";
import { Console, Data, Effect } from "effect";

import { carregarIdentidadesLocais, lerSenhaDemo } from "./carga-local";

class DatabaseUrlAppAusente extends Data.TaggedError(
  "DatabaseUrlAppAusente",
)<{}> {}

// Só as contas de demonstração, no banco hospedado já migrado. O papel da
// aplicação grava as identidades, como na carga local.
BunRuntime.runMain(
  Effect.gen(function* () {
    const url = process.env["DATABASE_URL_APP"];
    if (url === undefined || url.trim() === "") {
      return yield* new DatabaseUrlAppAusente();
    }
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
      `Identidades de demonstração carregadas em ${new URL(url).hostname}.`,
    );
  }),
);
