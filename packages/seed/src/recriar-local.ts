import { BunRuntime } from "@effect/platform-bun";
import { Effect } from "effect";
import {
  nomeBancoDaIssue,
  hostPostgresLocal,
  portaPostgresLocal,
} from "../../servidor/src/banco/config-local";
import { recriarBancoLocal } from "../../servidor/src/banco/reset-local";
import {
  carregarDemonstracao,
  lerConfiguracaoCarga,
} from "./carga-demonstracao";

const recriar = Effect.gen(function* () {
  const configuracao = yield* lerConfiguracaoCarga();
  const bancoLocal = yield* nomeBancoDaIssue(process.env["MIND_ISSUE"]);
  const destino = `${hostPostgresLocal}:${portaPostgresLocal}/${bancoLocal}`;

  yield* recriarBancoLocal;
  yield* carregarDemonstracao(configuracao, {
    url: `postgres://mind_app@${destino}`,
    urlCarga: `postgres://postgres@${destino}`,
    nome: bancoLocal,
  });
});

BunRuntime.runMain(recriar);
