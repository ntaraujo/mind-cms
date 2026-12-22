import { Effect, Layer } from "effect";

import { camadaArmazenamentoTutor } from "../../modulos/tutor/armazenamento";
import {
  ArmazenamentoTutor,
  type VerificarTitularTutor,
} from "../../modulos/tutor/portas";
import { ServicoBanco, type criarServicoBanco } from "../banco/servico";

export const criarArmazenamentoTutor = (
  abrirBanco: ReturnType<typeof criarServicoBanco>,
  verificar: VerificarTitularTutor,
) => {
  const camada = camadaArmazenamentoTutor(verificar).pipe(
    Layer.provide(Layer.effect(ServicoBanco, abrirBanco)),
  );
  return ArmazenamentoTutor.of({
    buscarCursosPorVetor: (contexto, autorizacao, vetor) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.buscarCursosPorVetor(contexto, autorizacao, vetor),
          ),
          Effect.provide(camada),
        ),
      ),
    confirmarIndexacaoAula: (autorizacao, referencia) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.confirmarIndexacaoAula(autorizacao, referencia),
          ),
          Effect.provide(camada),
        ),
      ),
    buscarTrechos: (contexto, autorizacao, vetor, aulaAberta) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.buscarTrechos(
              contexto,
              autorizacao,
              vetor,
              aulaAberta,
            ),
          ),
          Effect.provide(camada),
        ),
      ),
    listarTrechos: (contexto, autorizacao, aulaAberta, limite) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.listarTrechos(
              contexto,
              autorizacao,
              aulaAberta,
              limite,
            ),
          ),
          Effect.provide(camada),
        ),
      ),
    gravarResposta: (contexto, resposta, retencao) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.gravarResposta(contexto, resposta, retencao),
          ),
          Effect.provide(camada),
        ),
      ),
    historico: (contexto) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) => armazenamento.historico(contexto)),
          Effect.provide(camada),
        ),
      ),
    avaliarResposta: (contexto, respostaId, avaliacao) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.avaliarResposta(contexto, respostaId, avaliacao),
          ),
          Effect.provide(camada),
        ),
      ),
    apagarConversa: (contexto, conversaId) =>
      Effect.scoped(
        ArmazenamentoTutor.pipe(
          Effect.flatMap((armazenamento) =>
            armazenamento.apagarConversa(contexto, conversaId),
          ),
          Effect.provide(camada),
        ),
      ),
  });
};
