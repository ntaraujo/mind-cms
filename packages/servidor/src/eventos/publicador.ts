import type { EventoDominio } from "@mind/contrato";
import { Data, type Effect } from "effect";

export class ErroPublicacao extends Data.TaggedError("ErroPublicacao")<{
  readonly tipo: EventoDominio["tipo"];
  readonly causa: Error;
}> {}

export class FalhaPublicacaoEventos extends Data.TaggedError(
  "FalhaPublicacaoEventos",
)<{
  readonly causas: ReadonlyArray<ErroPublicacao>;
}> {}

export interface PublicadorEventos {
  readonly publicarTopico: (
    tipo: EventoDominio["tipo"],
    eventos: ReadonlyArray<EventoDominio>,
  ) => Effect.Effect<void, ErroPublicacao>;
}
