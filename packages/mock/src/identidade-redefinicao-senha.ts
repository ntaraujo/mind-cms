import { contrato } from "@mind/contrato";
import { Effect } from "effect";

import type { Definidores } from "./contexto";

export const criarRotasRedefinicaoSenhaMock = (definidores: Definidores) => ({
  pedirRedefinicaoSenha: definidores
    .publica(contrato.identidade.pedirRedefinicaoSenha)
    .handler(({ errors }) =>
      Effect.runPromise(Effect.fail(errors.ENTREGA_INDISPONIVEL())),
    ),
  redefinirSenha: definidores
    .publica(contrato.identidade.redefinirSenha)
    .handler(({ errors }) =>
      Effect.runPromise(Effect.fail(errors.ENTREGA_INDISPONIVEL())),
    ),
});
