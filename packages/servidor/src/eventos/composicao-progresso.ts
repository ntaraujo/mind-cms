import type { EventoDominio } from "@mind/contrato";
import { Effect } from "effect";

import { consumirFatosBase } from "./composicao-base";
import type { criarServicoProgresso } from "../../modulos/progresso/servico";
import { registrarRecebimentos } from "./consumidor";

export const consumirEventosComProgresso = <E, R>(
  corpos: readonly unknown[],
  progresso: ReturnType<typeof criarServicoProgresso>,
  aposCommit: (evento: EventoDominio) => Effect.Effect<void, E, R>,
) =>
  registrarRecebimentos(
    corpos,
    (transacao, evento) =>
      Effect.gen(function* () {
        yield* consumirFatosBase(transacao, evento);
        if (evento.tipo === "presenca.registrada") {
          yield* progresso.consumirPresenca(transacao, evento);
        }
      }),
    aposCommit,
  );
