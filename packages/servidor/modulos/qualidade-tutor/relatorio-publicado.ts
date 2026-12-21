import { leituraRelatorioTutorSchema } from "@mind/contrato";
import { Data, Effect } from "effect";
import artefato from "../../../../avaliacao/relatorios/ultimo.json";

/** O relatório publicado no repositório não segue a forma do contrato. */
export class RelatorioPublicadoInvalido extends Data.TaggedError(
  "RelatorioPublicadoInvalido",
)<{
  readonly causa: unknown;
}> {}

export const lerRelatorioPublicado = () =>
  Effect.suspend(() => {
    const leitura = leituraRelatorioTutorSchema.safeParse(artefato);
    return leitura.success
      ? Effect.succeed(leitura.data)
      : Effect.fail(new RelatorioPublicadoInvalido({ causa: leitura.error }));
  });
