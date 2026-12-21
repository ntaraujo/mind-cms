import type { LerAtribuicoesRecomendacao } from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import { lerAtribuicoesRecomendacao } from "./servico";

export const criarLeitorAtribuicoesRecomendacao =
  (
    abrirBanco: ReturnType<typeof criarServicoBanco>,
  ): LerAtribuicoesRecomendacao =>
  async (contexto, recorte) =>
    Effect.runPromise(
      Effect.scoped(
        Effect.flatMap(abrirBanco, (banco) =>
          Effect.provideService(
            lerAtribuicoesRecomendacao(contexto, recorte),
            ServicoBanco,
            banco,
          ),
        ),
      ),
    );
