import type { ClienteContrato, ContextoInicialServico } from "@mind/contrato";
import { Effect } from "effect";

import {
  FalhaLeituraAulaTutorMock,
  FalhaLeituraDocumentoTutorMock,
  type EventoIndexacaoTutorMock,
} from "./indice-tutor";

export const criarLeitorPublicacaoTutorMock = (
  clienteDaTentativa: (
    contexto: ContextoInicialServico,
  ) => ClienteContrato["conteudoPublicacaoServico"] &
    ClienteContrato["midiaTutorServico"],
) => ({
  lerLegenda: (
    entrada: Parameters<ClienteContrato["midiaTutorServico"]["lerLegenda"]>[0],
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) =>
    Effect.tryPromise({
      try: () => clienteDaTentativa(contexto).lerLegenda(entrada, { signal }),
      catch: (causa): unknown => causa,
    }),
  lerAulaAtual: (
    _evento: Extract<EventoIndexacaoTutorMock, { tipo: "aula.publicada" }>,
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) =>
    Effect.tryPromise({
      try: () => clienteDaTentativa(contexto).aulaAtual(undefined, { signal }),
      catch: (causa) => new FalhaLeituraAulaTutorMock({ causa }),
    }),
  lerDocumentoAtual: (
    _evento: Extract<
      EventoIndexacaoTutorMock,
      { tipo: "documento_apoio.publicado" }
    >,
    contexto: ContextoInicialServico,
    signal: AbortSignal,
  ) =>
    Effect.tryPromise({
      try: () =>
        clienteDaTentativa(contexto).documentoAtual(undefined, { signal }),
      catch: (causa) => new FalhaLeituraDocumentoTutorMock({ causa }),
    }),
});
