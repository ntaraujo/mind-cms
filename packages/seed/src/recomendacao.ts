import {
  regrasRecomendacaoPorEmpresaSchema,
  type EmpresaId,
  type RegraRecomendacao,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import { lerRegrasRecomendacao } from "./regras-recomendacao";

/** O arquivo de regras de recomendação não é um JSON válido do contrato. */
export class RegrasRecomendacaoInvalidas extends Data.TaggedError(
  "RegrasRecomendacaoInvalidas",
)<{ readonly causa: unknown }> {}

export const montarRegrasRecomendacao = () =>
  lerRegrasRecomendacao().pipe(
    Effect.flatMap((texto) =>
      Effect.try({
        try: () => regrasRecomendacaoPorEmpresaSchema.parse(JSON.parse(texto)),
        catch: (causa) => new RegrasRecomendacaoInvalidas({ causa }),
      }),
    ),
  );

export const carregarRegrasRecomendacao = <E>(
  gravar: (
    empresaId: EmpresaId,
    regras: readonly RegraRecomendacao[],
  ) => Effect.Effect<void, E>,
) =>
  montarRegrasRecomendacao().pipe(
    Effect.flatMap((empresas) =>
      Effect.forEach(empresas, ({ empresaId, regras }) =>
        gravar(empresaId, regras),
      ),
    ),
    Effect.asVoid,
  );
