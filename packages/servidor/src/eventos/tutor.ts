import type { EventoDominio } from "@mind/contrato";
import { Data, Effect } from "effect";

import {
  consumirPublicacaoTutor,
  EmbeddingsTutor,
  type LeitorPublicacaoTutor,
} from "../../modulos/tutor/indexador";
import type { criarModelosWorkersAI } from "../../modulos/tutor/modelos";
import type { TransacaoComContexto } from "../banco/servico";
import type { ExecutarComoServico } from "./consumidor";

type AutorizacaoTentativa = Parameters<Parameters<ExecutarComoServico>[1]>[0];

export class AutorizacaoIndexacaoTutorInvalida extends Data.TaggedError(
  "AutorizacaoIndexacaoTutorInvalida",
)<{}> {}

export const criarConsumidorIndexacaoTutor =
  (
    modelos: ReturnType<typeof criarModelosWorkersAI>,
    criarLeitor: (autorizacao: AutorizacaoTentativa) => LeitorPublicacaoTutor,
  ) =>
  (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
    autorizacao: AutorizacaoTentativa,
  ) =>
    Effect.gen(function* () {
      const capacidade = autorizacao.contexto.capacidadeServico;
      const contexto =
        capacidade === null ? null : autorizacao.autenticar(capacidade);
      if (
        contexto === null ||
        contexto.servico !== "tutor" ||
        contexto.fato !== evento ||
        (contexto.fato.tipo !== "aula.publicada" &&
          contexto.fato.tipo !== "documento_apoio.publicado")
      ) {
        return yield* new AutorizacaoIndexacaoTutorInvalida();
      }
      return yield* consumirPublicacaoTutor(
        transacao,
        criarLeitor(autorizacao),
        contexto.fato,
      ).pipe(Effect.provideService(EmbeddingsTutor, modelos.embeddings));
    });
