import { contrato, leituraRelatorioTutorSchema } from "@mind/contrato";
import { Effect } from "effect";
import type { criarDefinidores } from "./contexto";
import { relatorioTutorDemonstracao } from "./dados/relatorio-tutor-demonstracao";

/**
 * No mock, a tela lê um relatório fictício de demonstração (ver o arquivo de
 * dados). O servidor continua lendo o artefato real da avaliação.
 */
export const criarMockQualidadeTutor = ({
  autenticada,
}: ReturnType<typeof criarDefinidores>) => ({
  ultimoRelatorio: autenticada(contrato.qualidadeTutor.ultimoRelatorio).handler(
    ({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          return leituraRelatorioTutorSchema.parse(relatorioTutorDemonstracao);
        }),
      ),
  ),
});
