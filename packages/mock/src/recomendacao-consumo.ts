import {
  decidirRecomendacao,
  projetarFontesRecomendacao,
  type EmpresaId,
  type EventoDominio,
  type FalhaConsumoEventoMock,
  type PerfilAluno,
  type RegraRecomendacao,
  type SinalRecomendacao,
  type UsuarioId,
} from "@mind/contrato";
import { Data, Effect, Semaphore } from "effect";

import type { SaidaEventos } from "./saida";

type FatoIndividual = Extract<
  EventoDominio,
  {
    tipo:
      | "matricula.criada"
      | "aula.concluida"
      | "curso.concluido"
      | "trilha.concluida"
      | "sinal.recebido";
  }
>;

type FatoColetivo = Extract<
  EventoDominio,
  { tipo: "evento.agendado" | "configuracao.alterada" }
>;

export class FatoColetivoRecomendacaoMockNaoImplementado extends Data.TaggedError(
  "FatoColetivoRecomendacaoMockNaoImplementado",
)<{
  readonly eventoId: FatoColetivo["id"];
  readonly tipo: FatoColetivo["tipo"];
}> {}

export const consumirFatoColetivoRecomendacaoMock = (fato: FatoColetivo) =>
  Effect.fail({
    _tag: "FalhaRecomendacaoMock",
    causa: new FatoColetivoRecomendacaoMockNaoImplementado({
      eventoId: fato.id,
      tipo: fato.tipo,
    }),
  } satisfies FalhaConsumoEventoMock);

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
  const celula = saida.criarCelulaRecomendacao();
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
    const registro = celula.ler(empresaId, usuarioId);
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
      const chave = JSON.stringify([fato.empresa, fato.payload.usuarioId]);
      const existente = geracoes.get(chave);
      const geracao = existente === undefined ? {} : existente;
      if (existente === undefined) geracoes.set(chave, geracao);
      yield* abortada(fato, signal);
      // A vez na fila só chega depois do fato anterior do mesmo titular; a
      // interrupção da tentativa (prazo da entrega) devolve a vez.
      yield* filaDe(chave).withPermits(1)(
        Effect.gen(function* () {
          yield* abortada(fato, signal);
          const registro = celula.ler(fato.empresa, fato.payload.usuarioId);
          if (registro?.recebidos.has(fato.id)) return;
          yield* lerFontes(fato, signal, (fontes) =>
            Effect.gen(function* () {
              yield* abortada(fato, signal);
              if (geracoes.get(chave) !== geracao)
                return yield* Effect.fail(
                  falhaConsumo(
                    new TitularRemovidoDuranteRecomendacaoMock({
                      eventoId: fato.id,
                    }),
                  ),
                );
              const anteriores = sinais(fato.empresa, fato.payload.usuarioId);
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
                perfil: lerPerfil(fato.empresa, fato.payload.usuarioId),
                regras: yield* lerRegras(fato.empresa),
                sinais: novosSinais,
                agora: new Date().toISOString(),
              });
              const recebidos = new Set(
                registro === undefined ? [] : registro.recebidos,
              );
              recebidos.add(fato.id);
              yield* saida
                .confirmarRecomendacao(
                  celula,
                  fato,
                  {
                    decisao: decisao.prioridade,
                    sinais: novosSinais,
                    recebidos,
                  },
                  signal,
                )
                .pipe(Effect.mapError(falhaConsumo));
            }),
          );
        }),
      );
    });

  saida.ouvir((evento) => {
    if (
      evento.tipo === "privacidade.exclusao_solicitada" ||
      evento.tipo === "usuario.removido"
    ) {
      geracoes.set(
        JSON.stringify([evento.empresa, evento.payload.usuarioId]),
        {},
      );
      historico.delete(
        JSON.stringify([evento.empresa, evento.payload.usuarioId]),
      );
      celula.excluir(evento.empresa, evento.payload.usuarioId);
    }
  });

  return { consumir, sinais };
};
