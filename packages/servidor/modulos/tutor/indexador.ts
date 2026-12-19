import {
  usuarioIdSchema,
  type EventoDominio,
  type FonteTutor,
} from "@mind/contrato";
import { Data, Effect } from "effect";

import { ModelosTutor } from "./modelos";
import { indexarPublicacao, type IndicePublicacaoTutor } from "./repositorio";

export class FalhaCargaTutor extends Data.TaggedError("FalhaCargaTutor")<{
  readonly causa: unknown;
}> {}

type EventoPublicacao = Extract<
  EventoDominio,
  {
    tipo: "aula.publicada" | "documento_apoio.publicado";
  }
>;

const usuarioSistema = usuarioIdSchema.parse("sistema");

const fracionar = (fonte: FonteTutor): FonteTutor[] => {
  const trechos: FonteTutor[] = [];
  let restante = fonte.trecho.trim();
  while (restante.length > 0) {
    const limite = 1_000;
    const ultimoEspaco = restante.lastIndexOf(" ", limite);
    const corte =
      restante.length <= limite
        ? restante.length
        : ultimoEspaco > 0
          ? ultimoEspaco
          : limite;
    trechos.push({ ...fonte, trecho: restante.slice(0, corte) });
    restante = restante.slice(corte).trimStart();
  }
  return trechos;
};

export const consumirPublicacaoTutor = (
  evento: EventoPublicacao,
  chave: IndicePublicacaoTutor,
  // A composição fornece a leitura pública da versão exata do evento.
  lerVersao: Effect.Effect<readonly FonteTutor[], FalhaCargaTutor>,
) =>
  indexarPublicacao(
    { empresaId: evento.empresa, usuarioId: usuarioSistema },
    evento,
    chave,
    Effect.gen(function* () {
      const modelos = yield* ModelosTutor;
      const fontes = (yield* lerVersao).flatMap(fracionar);
      return yield* Effect.forEach(fontes, (fonte) =>
        Effect.gen(function* () {
          const [vetor] = yield* modelos.embeddings([
            `${fonte.titulo}\n${fonte.trecho}`,
          ]);
          if (vetor === undefined) {
            return yield* Effect.fail(
              new FalhaCargaTutor({ causa: new Error("Indexação sem vetor") }),
            );
          }
          return { fonte, vetor };
        }),
      );
    }),
  );
