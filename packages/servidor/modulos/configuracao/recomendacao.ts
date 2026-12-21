import {
  FalhaLeituraConfiguracao,
  type LerAtribuicoesRecomendacao,
} from "@mind/contrato";
import { Effect } from "effect";

import { ServicoBanco, type criarServicoBanco } from "../../src/banco/servico";
import { lerAtribuicoesRecomendacao } from "./servico";

export const criarLeitorAtribuicoesRecomendacao =
  (
    abrirBanco: ReturnType<typeof criarServicoBanco>,
  ): LerAtribuicoesRecomendacao =>
  (contexto) =>
    Effect.scoped(
      Effect.flatMap(abrirBanco, (banco) =>
        Effect.provideService(
          lerAtribuicoesRecomendacao(contexto),
          ServicoBanco,
          banco,
        ),
      ),
    ).pipe(Effect.mapError((causa) => new FalhaLeituraConfiguracao({ causa })));
