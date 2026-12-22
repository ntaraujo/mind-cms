import {
  contrato,
  marcaAuditoria,
  type ClienteContrato,
  type ContextoAutenticado,
  type ConversaTutor,
  type CursorPagina,
  type PaginaEntrada,
} from "@mind/contrato";
import { ORPCError, streamToEventIterator } from "@orpc/server";
import { Data, Effect, Layer, Stream } from "effect";

import type {
  AutorizarAcesso,
  criarDefinidores,
} from "../../src/rotas/contexto";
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

/** A conversa guardada sem nenhuma resposta, o que o armazenamento não admite. */
class ConversaSemResposta extends Data.TaggedError("ConversaSemResposta")<{
  readonly conversaId: ConversaTutor["id"];
}> {}

/** A conversa vale pela última resposta; só é guardada com uma. */
const chaveConversa = ({ id, respostas }: ConversaTutor) => {
  const ultima = respostas.at(-1);
  return ultima === undefined
    ? Effect.fail(new ConversaSemResposta({ conversaId: id }))
    : Effect.succeed<CursorPagina>({ instante: ultima.respondidaEm, id });
};

/** Uma página do histórico, continuando depois do cursor recebido. */
const paginarConversas = (
  conversas: readonly ConversaTutor[],
  { limite, cursor }: PaginaEntrada,
) =>
  Effect.forEach(conversas, (conversa) =>
    Effect.map(chaveConversa(conversa), (chave) => ({ conversa, chave })),
  ).pipe(
    Effect.map((chaveadas) => {
      const ordenadas = [...chaveadas].sort((a, b) =>
        vemAntes(a.chave, b.chave) ? -1 : vemAntes(b.chave, a.chave) ? 1 : 0,
      );
      const restantes =
        cursor === null
          ? ordenadas
          : ordenadas.filter(({ chave }) => vemAntes(cursor, chave));
      const pagina = restantes.slice(0, limite);
      const ultima = pagina.at(-1);
      return {
        itens: pagina.map(({ conversa }) => conversa),
        proximoCursor:
          restantes.length > limite && ultima !== undefined
            ? ultima.chave
            : null,
      };
    }),
  );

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
  autorizar: AutorizarAcesso,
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
      ({ input, context, signal }) => {
        return Effect.runPromise(
          autorizar(
            context,
            contrato.tutor.buscarCursos[marcaAuditoria],
            context.papeis.includes("aluno"),
          ).pipe(
            Effect.andThen(
              buscarCursosTutor(context, input.consulta).pipe(
                Effect.provide(camadas),
                Effect.mapError(erroServidor),
              ),
            ),
          ),
          { signal },
        );
      },
    ),
    situacaoIndexacaoAula: autenticada(
      contrato.tutor.situacaoIndexacaoAula,
    ).handler(({ input, context, errors, signal }) => {
      const autorizacao = autorizarConfirmacaoIndexacaoTutor(context);
      return Effect.runPromise(
        autorizacao === null
          ? autorizar(
              context,
              contrato.tutor.situacaoIndexacaoAula[marcaAuditoria],
              false,
            ).pipe(Effect.andThen(Effect.fail(errors.SEM_PERMISSAO())))
          : dependencias.armazenamento
              .confirmarIndexacaoAula(autorizacao, input)
              .pipe(
                Effect.timeout("20 seconds"),
                Effect.mapError(erroServidor),
              ),
        { signal },
      );
    }),
    perguntar: autenticada(contrato.tutor.perguntar).handler(
      ({ input, context }) => {
        return Effect.runPromise(
          autorizar(
            context,
            contrato.tutor.perguntar[marcaAuditoria],
            context.papeis.includes("aluno"),
          ).pipe(
            Effect.map(() =>
              streamToEventIterator(
                Stream.toReadableStream(
                  perguntarTutor(context, input).pipe(Stream.provide(camadas)),
                ),
              ),
            ),
          ),
        );
      },
    ),
    historico: autenticada(contrato.tutor.historico).handler(
      ({ context, input, signal }) => {
        return Effect.runPromise(
          autorizar(
            context,
            contrato.tutor.historico[marcaAuditoria],
            context.papeis.includes("aluno"),
          ).pipe(
            Effect.andThen(
              dependencias.armazenamento.historico(context).pipe(
                Effect.flatMap((conversas) =>
                  paginarConversas(conversas, input),
                ),
                Effect.timeout("20 seconds"),
                Effect.mapError(erroServidor),
              ),
            ),
          ),
          { signal },
        );
      },
    ),
    avaliarResposta: autenticada(contrato.tutor.avaliarResposta).handler(
      ({ context, input, errors, signal }) => {
        return Effect.runPromise(
          autorizar(
            context,
            contrato.tutor.avaliarResposta[marcaAuditoria],
            context.papeis.includes("aluno"),
          ).pipe(
            Effect.andThen(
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
            ),
          ),
          { signal },
        );
      },
    ),
    apagarConversa: autenticada(contrato.tutor.apagarConversa).handler(
      ({ context, input, errors, signal }) => {
        return Effect.runPromise(
          autorizar(
            context,
            contrato.tutor.apagarConversa[marcaAuditoria],
            context.papeis.includes("aluno"),
          ).pipe(
            Effect.andThen(
              dependencias.armazenamento
                .apagarConversa(context, input.conversaId)
                .pipe(
                  Effect.flatMap(() =>
                    dependencias
                      .cancelarRetencao(context, input.conversaId)
                      .pipe(
                        Effect.timeoutOrElse({
                          duration: "15 seconds",
                          orElse: () =>
                            Effect.fail(
                              new FalhaFronteiraTutor({
                                fronteira: "retencao",
                                causa: new Error(
                                  "Prazo do cancelamento esgotado",
                                ),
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
            ),
          ),
          { signal },
        );
      },
    ),
  };
};
