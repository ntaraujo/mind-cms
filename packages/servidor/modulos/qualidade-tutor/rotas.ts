import { Effect } from "effect";
import { contrato, type LeituraRelatorioTutor } from "@mind/contrato";
import { exigir, type criarDefinidores } from "../../src/rotas/contexto";
import type { RelatorioPublicadoInvalido } from "./relatorio-publicado";

export const criarRotasQualidadeTutor = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  lerRelatorio: () => Effect.Effect<
    LeituraRelatorioTutor,
    RelatorioPublicadoInvalido
  >,
) => ({
  ultimoRelatorio: autenticada(contrato.qualidadeTutor.ultimoRelatorio).handler(
    ({ context, errors }) => {
      return Effect.runPromise(
        exigir(context.papeis.includes("plataforma"), () =>
          errors.SEM_PERMISSAO(),
        ).pipe(Effect.andThen(lerRelatorio)),
      );
    },
  ),
});
