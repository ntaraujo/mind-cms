import {
  projetarAtribuicoesRecomendacao,
  type UsuarioId,
} from "@mind/contrato";
import { createRouterClient } from "@orpc/server";
import { Effect } from "effect";

import type { criarRotasConfiguracao } from "../../modulos/configuracao/rotas";

export const criarFonteConfiguracaoRecomendacao = (
  rotas: ReturnType<typeof criarRotasConfiguracao>,
) => {
  const cliente = createRouterClient(rotas, {
    context: { capacidadeServico: null },
  });
  return {
    titular: () =>
      Effect.tryPromise((signal) => cliente.minhaConfiguracao({}, { signal })),
    administrativa: (usuarioId: UsuarioId) =>
      Effect.all({
        obrigatorios: Effect.tryPromise((signal) =>
          cliente.cadeia({ chave: "trilhaObrigatoria", usuarioId }, { signal }),
        ),
        prioridades: Effect.tryPromise((signal) =>
          cliente.cadeia({ chave: "prioridadeTrilha", usuarioId }, { signal }),
        ),
      }).pipe(
        Effect.map(({ obrigatorios, prioridades }) =>
          projetarAtribuicoesRecomendacao(
            obrigatorios.map(({ vencedora }) => vencedora),
            prioridades.map(({ vencedora }) => vencedora),
          ),
        ),
      ),
  };
};
