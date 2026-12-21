import type { UsuarioId } from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import type { criarRotasProgresso } from "../../modulos/progresso/rotas";

export const criarFonteProgressoRecomendacao = (
  rotas: ReturnType<typeof criarRotasProgresso>,
) => {
  const cliente = createRouterClient(rotas, {
    context: { capacidadeServico: null },
  });
  return {
    titular: () =>
      Effect.tryPromise((signal) =>
        cliente.paraRecomendacao(undefined, { signal }),
      ),
    administrativa: (usuarioId: UsuarioId) =>
      Effect.tryPromise((signal) => cliente.doAluno({ usuarioId }, { signal })),
  };
};
