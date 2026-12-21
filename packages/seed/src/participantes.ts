import { participantesDemonstracaoSchema } from "@mind/contrato";
import { Data, Effect } from "effect";

/** Falha ao ler ou decodificar os participantes da demonstração. */
export class FalhaLeituraParticipantes extends Data.TaggedError(
  "FalhaLeituraParticipantes",
)<{
  readonly etapa: "leitura" | "decodificacao";
  readonly causa: unknown;
}> {}

export const carregarParticipantesDemonstracao = () =>
  Effect.tryPromise({
    try: () =>
      Bun.file(
        new URL("../conteudo/demonstracao/participantes.json", import.meta.url),
      ).text(),
    catch: (causa) =>
      new FalhaLeituraParticipantes({ etapa: "leitura", causa }),
  }).pipe(
    Effect.flatMap((texto) =>
      Effect.try({
        try: () => participantesDemonstracaoSchema.parse(JSON.parse(texto)),
        catch: (causa) =>
          new FalhaLeituraParticipantes({ etapa: "decodificacao", causa }),
      }),
    ),
  );
