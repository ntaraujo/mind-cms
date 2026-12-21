import type { LerBemEstarLigado } from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import { lerBemEstarLigado } from "./servico";

export const criarLeitorBemEstarLigado =
  (abrirBanco: ReturnType<typeof criarServicoBanco>): LerBemEstarLigado =>
  async ({ empresaId }) => {
    return Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(
            lerBemEstarLigado({ empresaId, usuarioId: null }),
            ServicoBanco,
            banco,
          ),
        ),
      ),
    );
  };
