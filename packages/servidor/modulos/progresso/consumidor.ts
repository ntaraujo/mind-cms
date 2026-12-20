import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import type { FalhaProgresso } from "./portas";

export const criarConsumidorPresenca =
  (
    aplicar: (
      tx: TransacaoComContexto,
      evento: Extract<EventoDominio, { tipo: "presenca.registrada" }>,
    ) => Effect.Effect<void, FalhaProgresso>,
  ) =>
  (tx: TransacaoComContexto, evento: EventoDominio) =>
    evento.tipo === "presenca.registrada" ? aplicar(tx, evento) : Effect.void;
