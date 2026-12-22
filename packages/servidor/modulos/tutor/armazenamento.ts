import { Effect, Layer } from "effect";

import { ServicoBanco } from "../../src/banco/servico";
import {
  ArmazenamentoTutor,
  ConversaTutorNaoEncontrada,
  FalhaArmazenamentoTutor,
  RespostaTutorNaoEncontrada,
  type VerificarTitularTutor,
} from "./portas";
import {
  apagarConversaTutor,
  avaliarRespostaTutor,
  buscarCursosPorVetor,
  buscarTrechos,
  confirmarIndexacaoAula,
  gravarResposta,
  lerHistoricoTutor,
  listarTrechos,
} from "./repositorio";

export const camadaArmazenamentoTutor = (verificar: VerificarTitularTutor) =>
  Layer.effect(
    ArmazenamentoTutor,
    Effect.gen(function* () {
      const banco = yield* ServicoBanco;
      return ArmazenamentoTutor.of({
        buscarCursosPorVetor: (contexto, autorizacao, vetor) =>
          buscarCursosPorVetor(contexto, autorizacao, vetor).pipe(
            Effect.provideService(ServicoBanco, banco),
            Effect.mapError((causa) => new FalhaArmazenamentoTutor({ causa })),
          ),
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
        listarTrechos: (contexto, autorizacao, aulaAberta, limite) =>
          listarTrechos(contexto, autorizacao, aulaAberta, limite).pipe(
            Effect.provideService(ServicoBanco, banco),
            Effect.mapError((causa) => new FalhaArmazenamentoTutor({ causa })),
          ),
        gravarResposta: (contexto, resposta, retencao) =>
          gravarResposta(contexto, resposta, retencao, verificar).pipe(
            Effect.provideService(ServicoBanco, banco),
            Effect.mapError((causa) =>
              causa instanceof ConversaTutorNaoEncontrada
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
          avaliarRespostaTutor(contexto, respostaId, avaliacao, verificar).pipe(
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
            Effect.mapError((causa) =>
              causa instanceof ConversaTutorNaoEncontrada
                ? causa
                : new FalhaArmazenamentoTutor({ causa }),
            ),
          ),
      });
    }),
  );
