import { BunRuntime } from "@effect/platform-bun";
import { Effect, Redacted } from "effect";
import {
  carregarDemonstracao,
  ConfiguracaoCargaInvalida,
  lerConfiguracaoCarga,
  obrigatoria,
} from "./carga-demonstracao";

// Carga no banco hospedado, depois das migrations e com ele ainda vazio. Não
// apaga nada: para refazer, recrie o banco e aplique as migrations de novo.
const carregar = Effect.gen(function* () {
  const configuracao = yield* lerConfiguracaoCarga();
  const url = yield* obrigatoria("DATABASE_URL_APP");
  const urlCarga = yield* obrigatoria("DATABASE_URL");
  const nome = yield* Effect.try({
    try: () => new URL(url).hostname,
    catch: (causa) =>
      new ConfiguracaoCargaInvalida({
        mensagem: "DATABASE_URL_APP inválida",
        causa: Redacted.make(causa),
      }),
  });
  yield* carregarDemonstracao(configuracao, { url, urlCarga, nome });
});

BunRuntime.runMain(carregar);
