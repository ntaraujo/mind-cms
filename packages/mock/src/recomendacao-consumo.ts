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
import { Data, Effect } from "effect";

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

export const criarConsumoRecomendacaoMock = (
  saida: SaidaEventos,
  lerFontes: (
    fato: FatoIndividual,
    signal: AbortSignal,
    confirmar: (fontes: ReturnType<typeof projetarFontesRecomendacao>) => void,
  ) => Promise<void>,
  lerPerfil: (usuarioId: UsuarioId) => PerfilAluno | null,
  lerRegras: (empresaId: EmpresaId) => readonly RegraRecomendacao[],
) => {
  const celula = saida.criarCelulaRecomendacao();
  const filas = new Map<string, Promise<void>>();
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

  const consumir = (fato: FatoIndividual, signal: AbortSignal) =>
    Effect.try({
      try: () => {
        const chave = JSON.stringify([fato.empresa, fato.payload.usuarioId]);
        const existente = geracoes.get(chave);
        const geracao = existente === undefined ? {} : existente;
        if (existente === undefined) geracoes.set(chave, geracao);
        const anterior = filas.get(chave);
        const turno = Promise.withResolvers<void>();
        filas.set(chave, turno.promise);
        let liberado = false;
        const liberar = () => {
          if (liberado) return;
          liberado = true;
          const concluir = () => {
            turno.resolve();
            if (filas.get(chave) === turno.promise) filas.delete(chave);
          };
          if (anterior === undefined) concluir();
          else void anterior.then(concluir);
        };
        signal.addEventListener("abort", liberar, { once: true });
        return { chave, geracao, anterior, liberar };
      },
      catch: falhaConsumo,
    }).pipe(
      Effect.flatMap(({ chave, geracao, anterior, liberar }) =>
        Effect.tryPromise({
          try: async () => {
            signal.throwIfAborted();
            if (anterior !== undefined) await anterior;
            signal.throwIfAborted();
            const registro = celula.ler(fato.empresa, fato.payload.usuarioId);
            if (registro?.recebidos.has(fato.id)) return;
            await lerFontes(fato, signal, (fontes) => {
              signal.throwIfAborted();
              if (geracoes.get(chave) !== geracao)
                throw new Error("Titular removido durante recomendação");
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
                perfil: lerPerfil(fato.payload.usuarioId),
                regras: lerRegras(fato.empresa),
                sinais: novosSinais,
                agora: new Date().toISOString(),
              });
              const recebidos = new Set(
                registro === undefined ? [] : registro.recebidos,
              );
              recebidos.add(fato.id);
              saida.confirmarRecomendacao(
                celula,
                fato,
                { decisao: decisao.prioridade, sinais: novosSinais, recebidos },
                signal,
              );
            });
          },
          catch: falhaConsumo,
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              signal.removeEventListener("abort", liberar);
              liberar();
            }),
          ),
        ),
      ),
    );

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
