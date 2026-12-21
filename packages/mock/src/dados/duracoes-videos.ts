import { duracoesVideosDemonstracaoSchema } from "@mind/contrato";
import { Data, Effect } from "effect";

import type { ArquivosConteudo } from "./catalogo";
import { exigir } from "./markdown";

/** O arquivo de durações dos vídeos não segue o contrato. */
export class DuracoesVideosInvalidasMock extends Data.TaggedError(
  "DuracoesVideosInvalidasMock",
)<{
  readonly caminho: string;
  readonly cause: unknown;
}> {}

export const lerDuracoesVideosDemonstracao = (arquivos: ArquivosConteudo) =>
  Effect.gen(function* () {
    const caminho = "demonstracao/duracoes-videos.json";
    const texto = yield* exigir(
      "conteúdo",
      `o arquivo ${caminho}`,
      arquivos.get(caminho),
    );
    return yield* Effect.try({
      try: () => duracoesVideosDemonstracaoSchema.parse(JSON.parse(texto)),
      catch: (cause) => new DuracoesVideosInvalidasMock({ caminho, cause }),
    });
  });
