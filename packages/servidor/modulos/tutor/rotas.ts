import {
  contrato,
  type ClienteContrato,
  type ContextoAutenticado,
  type ConversaTutor,
  type CursorPagina,
  type PaginaEntrada,
} from "@mind/contrato";
import { ORPCError, streamToEventIterator } from "@orpc/server";
import { Effect, Layer, Stream } from "effect";

import type { criarDefinidores } from "../../src/rotas/contexto";
import { buscarCursosTutor } from "./busca-cursos";
import {
  FalhaFronteiraTutor,
  FronteirasTutor,
  perguntarTutor,
  type Fronteiras,
} from "./fluxo";
import { ModelosTutor } from "./modelos";
import {
  ArmazenamentoTutor,
  autorizarConfirmacaoIndexacaoTutor,
  type ArmazenamentoTutorPorta,
} from "./portas";

/** Do mais novo para o mais antigo; o id desempata o mesmo instante. */
const vemAntes = (a: CursorPagina, b: CursorPagina) =>
  a.instante !== b.instante
    ? Date.parse(a.instante) > Date.parse(b.instante)
    : a.id > b.id;

/** A conversa vale pela última resposta; só é guardada com uma. */
const chaveConversa = ({ id, respostas }: ConversaTutor): CursorPagina => {
  const ultima = respostas.at(-1);
  if (ultima === undefined)
    throw new Error(`A conversa ${id} foi guardada sem resposta`);
  return { instante: ultima.respondidaEm, id };
};

/** Uma página do histórico, continuando depois do cursor recebido. */
const paginarConversas = (
  conversas: readonly ConversaTutor[],
  { limite, cursor }: PaginaEntrada,
) => {
  const ordenadas = [...conversas].sort((a, b) =>
    vemAntes(chaveConversa(a), chaveConversa(b))
      ? -1
      : vemAntes(chaveConversa(b), chaveConversa(a))
        ? 1
        : 0,
  );
  const restantes =
    cursor === null
      ? ordenadas
      : ordenadas.filter((conversa) =>
          vemAntes(cursor, chaveConversa(conversa)),
        );
  const pagina = restantes.slice(0, limite);
  const ultima = pagina.at(-1);
  return {
    itens: pagina,
    proximoCursor:
      restantes.length > limite && ultima !== undefined
        ? chaveConversa(ultima)
        : null,
  };
};

export interface DependenciasRotasTutor {
  readonly armazenamento: ArmazenamentoTutorPorta;
  readonly modelos: typeof ModelosTutor.Service;
  readonly privacidade: (
    contexto: ContextoAutenticado,
  ) => Pick<ClienteContrato["privacidade"], "mascararTexto">;
  readonly aplicarLimite: Fronteiras["aplicarLimite"];
  readonly fontesAutorizadas: Fronteiras["fontesAutorizadas"];
  readonly retencaoMs: Fronteiras["retencaoMs"];
  readonly agendarRetencao: Fronteiras["agendarRetencao"];
  readonly relatarFalhaPergunta: Fronteiras["relatarFalhaPergunta"];
  readonly relatarFalhaAgendamento: Fronteiras["relatarFalhaAgendamento"];
  readonly relatarFalhaCancelamento: (
    causa: FalhaFronteiraTutor,
  ) => Effect.Effect<void>;
  readonly cancelarRetencao: (
    contexto: ContextoAutenticado,
    conversaId: Parameters<ArmazenamentoTutorPorta["apagarConversa"]>[1],
  ) => Effect.Effect<void, FalhaFronteiraTutor>;
}

const erroServidor = (cause: unknown) =>
  new ORPCError("INTERNAL_SERVER_ERROR", {
    message: "O Tutor não pôde concluir a operação.",
    cause,
  });

export const criarRotasTutor = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  dependencias: DependenciasRotasTutor,
) => {
  const fronteiras = Layer.succeed(FronteirasTutor, {
    mascarar: (contexto, texto) =>
      Effect.tryPromise({
        try: () => dependencias.privacidade(contexto).mascararTexto({ texto }),
        catch: (causa) =>
          new FalhaFronteiraTutor({ fronteira: "privacidade", causa }),
      }).pipe(
        Effect.map((resultado) => ({
          texto: resultado.texto,
          houveMascara: resultado.tiposMascarados.length > 0,
        })),
      ),
    aplicarLimite: dependencias.aplicarLimite,
    fontesAutorizadas: dependencias.fontesAutorizadas,
    retencaoMs: dependencias.retencaoMs,
    agendarRetencao: dependencias.agendarRetencao,
    relatarFalhaPergunta: dependencias.relatarFalhaPergunta,
    relatarFalhaAgendamento: dependencias.relatarFalhaAgendamento,
  });
  const camadas = Layer.mergeAll(
    fronteiras,
    Layer.succeed(ModelosTutor, dependencias.modelos),
    Layer.succeed(ArmazenamentoTutor, dependencias.armazenamento),
  );

  return {
    buscarCursos: autenticada(contrato.tutor.buscarCursos).handler(
      ({ input, context, errors, signal }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          buscarCursosTutor(context, input.consulta).pipe(
            Effect.provide(camadas),
            Effect.mapError(erroServidor),
          ),
          { signal },
        );
      },
    ),
    situacaoIndexacaoAula: autenticada(
      contrato.tutor.situacaoIndexacaoAula,
    ).handler(({ input, context, errors, signal }) => {
      const autorizacao = autorizarConfirmacaoIndexacaoTutor(context);
      if (autorizacao === null) throw errors.SEM_PERMISSAO();
      return Effect.runPromise(
        dependencias.armazenamento
          .confirmarIndexacaoAula(autorizacao, input)
          .pipe(Effect.timeout("20 seconds"), Effect.mapError(erroServidor)),
        { signal },
      );
    }),
    perguntar: autenticada(contrato.tutor.perguntar).handler(
      ({ input, context, errors }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return streamToEventIterator(
          Stream.toReadableStream(
            perguntarTutor(context, input).pipe(Stream.provide(camadas)),
          ),
        );
      },
    ),
    historico: autenticada(contrato.tutor.historico).handler(
      ({ context, errors, input, signal }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          dependencias.armazenamento.historico(context).pipe(
            Effect.map((conversas) => paginarConversas(conversas, input)),
            Effect.timeout("20 seconds"),
            Effect.mapError(erroServidor),
          ),
          { signal },
        );
      },
    ),
    avaliarResposta: autenticada(contrato.tutor.avaliarResposta).handler(
      ({ context, input, errors, signal }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          dependencias.armazenamento
            .avaliarResposta(context, input.respostaId, input.avaliacao)
            .pipe(
              Effect.timeout("20 seconds"),
              Effect.mapError((causa) =>
                causa._tag === "RespostaTutorNaoEncontrada"
                  ? errors.NAO_ENCONTRADO({ cause: causa })
                  : erroServidor(causa),
              ),
            ),
          { signal },
        );
      },
    ),
    apagarConversa: autenticada(contrato.tutor.apagarConversa).handler(
      ({ context, input, errors, signal }) => {
        if (!context.papeis.includes("aluno")) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          dependencias.armazenamento
            .apagarConversa(context, input.conversaId)
            .pipe(
              Effect.flatMap(() =>
                dependencias.cancelarRetencao(context, input.conversaId).pipe(
                  Effect.timeoutOrElse({
                    duration: "15 seconds",
                    orElse: () =>
                      Effect.fail(
                        new FalhaFronteiraTutor({
                          fronteira: "retencao",
                          causa: new Error("Prazo do cancelamento esgotado"),
                        }),
                      ),
                  }),
                  Effect.matchEffect({
                    onFailure: (causa) =>
                      dependencias
                        .relatarFalhaCancelamento(causa)
                        .pipe(Effect.as({ agenda: "falhou" as const })),
                    onSuccess: () =>
                      Effect.succeed({ agenda: "cancelada" as const }),
                  }),
                ),
              ),
              Effect.timeout("35 seconds"),
              Effect.mapError((causa) =>
                causa._tag === "ConversaTutorNaoEncontrada"
                  ? errors.NAO_ENCONTRADO({ cause: causa })
                  : erroServidor(causa),
              ),
            ),
          { signal },
        );
      },
    ),
  };
};
