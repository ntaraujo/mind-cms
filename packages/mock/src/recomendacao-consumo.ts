import {
  decidirRecomendacao,
  titularDoFato,
  projetarFontesRecomendacao,
  type EmpresaId,
  type FatoDoConsumidor,
  type FalhaConsumoEventoMock,
  type PerfilAluno,
  type RecomendacaoCalculada,
  type RegraRecomendacao,
  type SinalRecomendacao,
  type UsuarioId,
} from "@mind/contrato";
import { Data, Effect, Semaphore } from "effect";

import type { SaidaEventos } from "./saida";

type FatoIndividual = FatoDoConsumidor<"assincronas", "recomendacao">;

export class TentativaRecomendacaoRecusadaMock extends Data.TaggedError(
  "TentativaRecomendacaoRecusadaMock",
)<{
  readonly eventoId: FatoIndividual["id"];
  readonly motivo: "abortada" | "nao_autorizada";
  readonly cause: unknown;
}> {}

/** O titular foi removido enquanto a recomendação dele era calculada. */
export class TitularRemovidoDuranteRecomendacaoMock extends Data.TaggedError(
  "TitularRemovidoDuranteRecomendacaoMock",
)<{
  readonly eventoId: FatoIndividual["id"];
}> {}

/** A tentativa de consumo foi abortada (prazo da entrega vencido). */
export class TentativaRecomendacaoAbortadaMock extends Data.TaggedError(
  "TentativaRecomendacaoAbortadaMock",
)<{
  readonly eventoId: FatoIndividual["id"];
  readonly cause: unknown;
}> {}

export const criarConsumoRecomendacaoMock = (
  saida: SaidaEventos,
  lerFontes: (
    fato: FatoIndividual,
    signal: AbortSignal,
    confirmar: (
      fontes: ReturnType<typeof projetarFontesRecomendacao>,
    ) => Effect.Effect<void, FalhaConsumoEventoMock>,
  ) => Effect.Effect<void, FalhaConsumoEventoMock>,
  lerPerfil: (empresaId: EmpresaId, usuarioId: UsuarioId) => PerfilAluno | null,
  lerRegras: (
    empresaId: EmpresaId,
  ) => Effect.Effect<readonly RegraRecomendacao[], FalhaConsumoEventoMock>,
) => {
  const titulares = new Map<
    string,
    {
      readonly decisao: RecomendacaoCalculada | null;
      readonly sinais: readonly SinalRecomendacao[];
      readonly recebidos: ReadonlySet<FatoIndividual["id"]>;
    }
  >();
  // Uma fila por titular: os fatos de um mesmo titular são consumidos em ordem.
  const filas = new Map<string, Semaphore.Semaphore>();
  const filaDe = (chave: string) => {
    const existente = filas.get(chave);
    if (existente !== undefined) return existente;
    const fila = Semaphore.makeUnsafe(1);
    filas.set(chave, fila);
    return fila;
  };
  const geracoes = new Map<string, object>();
  const historico = new Map<string, SinalRecomendacao[]>();
  for (const evento of saida.eventos) {
    if (evento.tipo !== "sinal.recebido") continue;
    const chave = JSON.stringify([evento.empresa, evento.payload.usuarioId]);
    const anteriores = historico.get(chave);
    const sinal = {
      id: evento.id,
      ocorridoEm: evento.ocorridoEm,
      payload: evento.payload,
    };
    historico.set(
      chave,
      anteriores === undefined ? [sinal] : [...anteriores, sinal],
    );
  }

  const sinaisIniciais = (empresaId: EmpresaId, usuarioId: UsuarioId) => {
    const anteriores = historico.get(JSON.stringify([empresaId, usuarioId]));
    return anteriores === undefined ? [] : anteriores;
  };

  const sinais = (empresaId: EmpresaId, usuarioId: UsuarioId) => {
    const registro = titulares.get(JSON.stringify([empresaId, usuarioId]));
    return registro === undefined
      ? sinaisIniciais(empresaId, usuarioId)
      : registro.sinais;
  };

  const falhaConsumo = (causa: unknown): FalhaConsumoEventoMock => ({
    _tag: "FalhaRecomendacaoMock",
    causa,
  });

  const abortada = (fato: FatoIndividual, signal: AbortSignal) =>
    signal.aborted
      ? Effect.fail(
          falhaConsumo(
            new TentativaRecomendacaoAbortadaMock({
              eventoId: fato.id,
              cause: signal.reason,
            }),
          ),
        )
      : Effect.void;

  const consumir = (fato: FatoIndividual, signal: AbortSignal) =>
    Effect.gen(function* () {
      const usuarioId = titularDoFato(fato);
      const chave = JSON.stringify([fato.empresa, usuarioId]);
      const existente = geracoes.get(chave);
      const geracao = existente === undefined ? {} : existente;
      if (existente === undefined) geracoes.set(chave, geracao);
      yield* abortada(fato, signal);
      // A vez na fila só chega depois do fato anterior do mesmo titular; a
      // interrupção da tentativa (prazo da entrega) devolve a vez.
      yield* filaDe(chave).withPermits(1)(
        Effect.gen(function* () {
          yield* abortada(fato, signal);
          const registro = titulares.get(chave);
          if (registro?.recebidos.has(fato.id)) return;
          yield* lerFontes(fato, signal, (fontes) =>
            Effect.gen(function* () {
              yield* abortada(fato, signal);
              const regras = yield* lerRegras(fato.empresa);
              yield* abortada(fato, signal);
              if (geracoes.get(chave) !== geracao)
                return yield* Effect.fail(
                  falhaConsumo(
                    new TitularRemovidoDuranteRecomendacaoMock({
                      eventoId: fato.id,
                    }),
                  ),
                );
              const anteriores = sinais(fato.empresa, usuarioId);
              const novosSinais =
                fato.tipo === "sinal.recebido"
                  ? [
                      ...anteriores,
                      {
                        id: fato.id,
                        ocorridoEm: fato.ocorridoEm,
                        payload: fato.payload,
                      },
                    ]
                  : anteriores;
              const decisao = decidirRecomendacao({
                ...fontes,
                perfil: lerPerfil(fato.empresa, usuarioId),
                regras,
                sinais: novosSinais,
                agora: new Date().toISOString(),
              });
              const recebidos = new Set(
                registro === undefined ? [] : registro.recebidos,
              );
              recebidos.add(fato.id);
              if (!saida.tentativaVigente(fato, signal))
                return yield* Effect.fail(
                  falhaConsumo(
                    new TentativaRecomendacaoRecusadaMock({
                      eventoId: fato.id,
                      motivo: signal.aborted ? "abortada" : "nao_autorizada",
                      cause: signal.aborted ? signal.reason : null,
                    }),
                  ),
                );
              const anterior = registro?.decisao;
              const prioridade = decisao.prioridade;
              const confirmar = (): undefined => {
                titulares.set(chave, {
                  decisao: prioridade,
                  sinais: novosSinais,
                  recebidos,
                });
              };
              if (
                prioridade !== null &&
                (anterior === undefined ||
                  anterior === null ||
                  anterior.cursoId !== prioridade.cursoId ||
                  anterior.jornadaId !== prioridade.jornadaId ||
                  anterior.origem.textoVisivel !==
                    prioridade.origem.textoVisivel)
              ) {
                saida.registrarComFato(
                  fato.empresa,
                  new Date(),
                  {
                    tipo: "prioridade.definida",
                    payload: {
                      usuarioId,
                      cursoId: prioridade.cursoId,
                      jornadaId: prioridade.jornadaId,
                      textoVisivel: prioridade.origem.textoVisivel,
                    },
                  },
                  confirmar,
                );
              } else confirmar();
            }),
          );
        }),
      );
    });

  const excluir = (
    evento: FatoDoConsumidor<"sincronas", "recomendacao">,
  ): undefined => {
    geracoes.set(
      JSON.stringify([evento.empresa, evento.payload.usuarioId]),
      {},
    );
    historico.delete(
      JSON.stringify([evento.empresa, evento.payload.usuarioId]),
    );
    titulares.delete(
      JSON.stringify([evento.empresa, evento.payload.usuarioId]),
    );
  };

  return { consumir, sinais, excluir };
};
