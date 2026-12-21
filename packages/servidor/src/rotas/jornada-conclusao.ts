import type { ClienteContrato, JornadaId } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import { FalhaProgresso } from "../../modulos/progresso/portas";

export const criarJornadaConclusao =
  (conteudo: Pick<ClienteContrato["conteudo"], "jornadaParaConclusao">) =>
  (jornadaId: JornadaId) =>
    Effect.tryPromise({
      try: (signal) => conteudo.jornadaParaConclusao({ jornadaId }, { signal }),
      catch: (causa) =>
        new FalhaProgresso({
          tipo:
            causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO"
              ? "nao_encontrado"
              : causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
                ? "sem_permissao"
                : "interno",
          causa: new Error("Falha ao consultar jornada", { cause: causa }),
        }),
    });
