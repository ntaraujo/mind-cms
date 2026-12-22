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
  // O roteador é montado por requisição: a tela inicial e o lembrete leem o
  // mesmo progresso do titular, uma vez só.
  const titular = Effect.runSync(
    Effect.cached(
      Effect.tryPromise((signal) =>
        cliente.paraRecomendacao(undefined, { signal }),
      ),
    ),
  );
  return {
    titular: () => titular,
    administrativa: (usuarioId: UsuarioId) =>
      Effect.tryPromise((signal) => cliente.doAluno({ usuarioId }, { signal })),
  };
};
