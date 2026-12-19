import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import { ErroPublicacao, type PublicadorEventos } from "./publicador";

export const criarPublicadorFila = (
  fila: Pick<Queue<EventoDominio>, "sendBatch">,
): PublicadorEventos => ({
  publicarTopico: (tipo, eventos) =>
    Effect.tryPromise({
      try: () => fila.sendBatch(eventos.map((evento) => ({ body: evento }))),
      catch: (causa) =>
        new ErroPublicacao({
          tipo,
          causa: new Error("Falha ao publicar evento na fila", {
            cause: causa,
          }),
        }),
    }),
});
