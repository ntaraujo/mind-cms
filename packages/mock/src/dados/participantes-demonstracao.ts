import { participantesDemonstracaoSchema } from "@mind/contrato";
import { Data, Effect } from "effect";

import type { ArquivosConteudo } from "./catalogo";

const caminho = "demonstracao/participantes.json";

/** O arquivo de participantes de demonstração falta ou não segue o contrato. */
export class ParticipantesDemonstracaoInvalidosMock extends Data.TaggedError(
  "ParticipantesDemonstracaoInvalidosMock",
)<{
  readonly caminho: string;
  readonly cause: unknown;
}> {}

export const carregarParticipantesDemonstracaoMock = (
  arquivos: ArquivosConteudo,
) =>
  Effect.gen(function* () {
    const arquivo = arquivos.get(caminho);
    if (arquivo === undefined)
      return yield* Effect.fail(
        new ParticipantesDemonstracaoInvalidosMock({
          caminho,
          cause: "ausente",
        }),
      );
    return yield* Effect.try({
      try: () => participantesDemonstracaoSchema.parse(JSON.parse(arquivo)),
      catch: (cause) =>
        new ParticipantesDemonstracaoInvalidosMock({ caminho, cause }),
    });
  });
