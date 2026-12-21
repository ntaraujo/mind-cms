import { Data, Effect } from "effect";

/** Falha ao ler o arquivo de regras de recomendação da demonstração. */
export class FalhaLeituraRegrasRecomendacao extends Data.TaggedError(
  "FalhaLeituraRegrasRecomendacao",
)<{ readonly causa: unknown }> {}

export const lerRegrasRecomendacao = () =>
  Effect.tryPromise({
    try: () =>
      Bun.file(
        new URL(
          "../conteudo/demonstracao/regras-recomendacao.json",
          import.meta.url,
        ),
      ).text(),
    catch: (causa) => new FalhaLeituraRegrasRecomendacao({ causa }),
  });
