import { contrato, leituraRelatorioTutorSchema } from "@mind/contrato";
import { Effect } from "effect";
import artefato from "../../../avaliacao/relatorios/ultimo.json";
import type { criarDefinidores } from "./contexto";

export const criarMockQualidadeTutor = ({
  autenticada,
}: ReturnType<typeof criarDefinidores>) => ({
  ultimoRelatorio: autenticada(contrato.qualidadeTutor.ultimoRelatorio).handler(
    ({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          return leituraRelatorioTutorSchema.parse(artefato);
        }),
      ),
  ),
});
