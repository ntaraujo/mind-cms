import { Effect, Layer } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import {
  ArmazenamentoTutor,
  ConversaTutorNaoEncontrada,
  FalhaArmazenamentoTutor,
  RespostaTutorNaoEncontrada,
} from "./portas";
import {
  apagarConversaTutor,
  avaliarRespostaTutor,
  buscarTrechos,
  confirmarIndexacaoAula,
  gravarResposta,
  lerHistoricoTutor,
} from "./repositorio";

export const camadaArmazenamentoTutor = Layer.effect(
  ArmazenamentoTutor,
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    return ArmazenamentoTutor.of({
      confirmarIndexacaoAula: (contexto, referencia) =>
        confirmarIndexacaoAula(contexto, referencia).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) => new FalhaArmazenamentoTutor({ causa })),
        ),
      buscarTrechos: (contexto, autorizacao, vetor, aulaAberta) =>
        buscarTrechos(contexto, autorizacao, vetor, aulaAberta).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) => new FalhaArmazenamentoTutor({ causa })),
        ),
      gravarResposta: (contexto, resposta, retencao) =>
        gravarResposta(contexto, resposta, retencao).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) =>
            causa instanceof ConversaTutorNaoEncontrada ||
            causa._tag === "FalhaFronteiraTutor"
              ? causa
              : new FalhaArmazenamentoTutor({ causa }),
          ),
        ),
      historico: (contexto) =>
        lerHistoricoTutor(contexto).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) => new FalhaArmazenamentoTutor({ causa })),
        ),
      avaliarResposta: (contexto, respostaId, avaliacao) =>
        avaliarRespostaTutor(contexto, respostaId, avaliacao).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) =>
            causa instanceof RespostaTutorNaoEncontrada
              ? causa
              : new FalhaArmazenamentoTutor({ causa }),
          ),
        ),
      apagarConversa: (contexto, conversaId) =>
        apagarConversaTutor(contexto, conversaId).pipe(
          Effect.provideService(ServicoBanco, banco),
          Effect.mapError((causa) => new FalhaArmazenamentoTutor({ causa })),
        ),
    });
  }),
);
