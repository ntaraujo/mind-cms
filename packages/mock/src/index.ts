import { implement } from "@orpc/server";

import { contrato, type ContextoRequisitado } from "@mind/contrato";

const os = implement(contrato).$context<ContextoRequisitado<"autenticado">>();

export const mock = os.router({
  identidade: {
    sessaoAtual: os.identidade.sessaoAtual.handler(({ context }) => ({
      usuarioId: context.usuarioId,
      empresaId: context.empresaId,
      papeis: context.papeis,
    })),
  },
});
