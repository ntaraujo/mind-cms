import { contrato } from "@mind/contrato";

import type { Definidores } from "./contexto";

export const criarRotasRedefinicaoSenhaMock = (definidores: Definidores) => ({
  pedirRedefinicaoSenha: definidores
    .publica(contrato.identidade.pedirRedefinicaoSenha)
    .handler(({ errors }) => {
      throw errors.ENTREGA_INDISPONIVEL();
    }),
  redefinirSenha: definidores
    .publica(contrato.identidade.redefinirSenha)
    .handler(({ errors }) => {
      throw errors.ENTREGA_INDISPONIVEL();
    }),
});
