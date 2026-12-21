import { BunRuntime } from "@effect/platform-bun";
import { Data, Effect } from "effect";
import {
  nomeBancoDaIssue,
  hostPostgresLocal,
  portaPostgresLocal,
} from "../../servidor/src/banco/config-local";
import {
  carregarDemonstracao,
  lerConfiguracaoCarga,
} from "./carga-demonstracao";

/** A avaliação do módulo que recria o banco local falhou. */
class FalhaRecriacaoBancoLocal extends Data.TaggedError(
  "FalhaRecriacaoBancoLocal",
)<{ readonly causa: unknown }> {}

const recriar = Effect.gen(function* () {
  const configuracao = yield* lerConfiguracaoCarga();
  const bancoLocal = yield* nomeBancoDaIssue(process.env["MIND_ISSUE"]);
  const destino = `${hostPostgresLocal}:${portaPostgresLocal}/${bancoLocal}`;

  // Importar o módulo recria o banco e aplica as migrations; a carga só começa
  // depois que a avaliação dele termina.
  yield* Effect.tryPromise({
    try: () => import("../../servidor/src/banco/reset-local"),
    catch: (causa) => new FalhaRecriacaoBancoLocal({ causa }),
  });
  yield* carregarDemonstracao(configuracao, {
    url: `postgres://mind_app@${destino}`,
    urlCarga: `postgres://postgres@${destino}`,
    nome: bancoLocal,
  });
});

BunRuntime.runMain(recriar);
