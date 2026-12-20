import { contrato, type ContextoAutenticado } from "@mind/contrato";
import { ORPCError, streamToEventIterator } from "@orpc/server";
import { Effect, Layer, Stream } from "effect";

import type { WorkerEnv } from "../../../../alchemy.run.ts";
import { escopoConfirmacaoIndexacaoTutor } from "../../src/banco/escopo";
import { ServicoBanco, criarServicoBanco } from "../../src/banco/servico";
import { criarPublicadorFila } from "../../src/eventos/fila";
import type { criarDefinidores } from "../../src/rotas/contexto";
import {
  FalhaFronteiraTutor,
  FronteirasTutor,
  perguntarTutor,
  type Fronteiras,
} from "./fluxo";
import { camadaWorkersAI } from "./modelos";
import {
  apagarConversaTutor,
  confirmarIndexacaoAula,
  avaliarRespostaTutor,
  lerHistoricoTutor,
} from "./repositorio";
import { agendarRetencaoTutor, cancelarRetencaoTutor } from "./retencao";

export type FronteirasPublicasTutor = Pick<
  Fronteiras,
  "mascarar" | "fontesAutorizadas" | "retencaoMs"
>;

const camadaBancoTutor = (env: WorkerEnv) =>
  Layer.effect(
    ServicoBanco,
    criarServicoBanco(
      env.CONEXAO_BANCO.connectionString,
      criarPublicadorFila(env.FILA_EVENTOS),
    ),
  );

const erroServidor = (cause: unknown) =>
  new ORPCError("INTERNAL_SERVER_ERROR", {
    message: "O Tutor não pôde concluir a operação.",
    cause,
  });

const autorizarAluno = (contexto: ContextoAutenticado) =>
  contexto.papeis.includes("aluno");

export const criarRotasTutor = (
  { autenticada }: ReturnType<typeof criarDefinidores>,
  env: WorkerEnv,
  publicas: FronteirasPublicasTutor,
) => {
  const banco = camadaBancoTutor(env);
  const fronteiras = Layer.succeed(FronteirasTutor, {
    ...publicas,
    aplicarLimite: (contexto) =>
      Effect.tryPromise({
        try: async () => {
          const resultado = await env.LIMITE_TUTOR.limit({
            key: contexto.usuarioId,
          });
          return resultado.success;
        },
        catch: (causa) =>
          new FalhaFronteiraTutor({ fronteira: "limite", causa }),
      }),
    agendarRetencao: (registro) => agendarRetencaoTutor(env.AGENDA, registro),
  });
  const perguntar = Layer.mergeAll(
    banco,
    fronteiras,
    camadaWorkersAI(env.IA_TUTOR),
  );

  return {
    situacaoIndexacaoAula: autenticada(
      contrato.tutor.situacaoIndexacaoAula,
    ).handler(({ input, context, errors, signal }) => {
      if (!context.papeis.includes("plataforma")) throw errors.SEM_PERMISSAO();
      return Effect.runPromise(
        Effect.scoped(
          confirmarIndexacaoAula(
            {
              escopo: escopoConfirmacaoIndexacaoTutor,
              empresaId: context.empresaId,
              usuarioId: context.usuarioId,
            },
            input,
          ).pipe(
            Effect.provide(banco),
            Effect.timeout("20 seconds"),
            Effect.mapError(erroServidor),
          ),
        ),
        { signal },
      );
    }),
    perguntar: autenticada(contrato.tutor.perguntar).handler(
      ({ input, context, errors }) => {
        if (!autorizarAluno(context)) throw errors.SEM_PERMISSAO();
        const stream = perguntarTutor(context, input).pipe(
          Stream.provide(perguntar),
          Stream.mapError(erroServidor),
        );
        return streamToEventIterator(Stream.toReadableStream(stream));
      },
    ),
    avaliarResposta: autenticada(contrato.tutor.avaliarResposta).handler(
      ({ input, context, errors, signal }) => {
        if (!autorizarAluno(context)) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          Effect.scoped(
            avaliarRespostaTutor(
              context,
              input.respostaId,
              input.avaliacao,
            ).pipe(
              Effect.provide(banco),
              Effect.timeout("20 seconds"),
              Effect.mapError((causa) =>
                causa._tag === "RespostaTutorNaoEncontrada"
                  ? errors.NAO_ENCONTRADO({ cause: causa })
                  : erroServidor(causa),
              ),
            ),
          ),
          { signal },
        );
      },
    ),
    historico: autenticada(contrato.tutor.historico).handler(
      ({ context, errors, signal }) => {
        if (!autorizarAluno(context)) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          Effect.scoped(
            lerHistoricoTutor(context).pipe(
              Effect.provide(banco),
              Effect.timeout("20 seconds"),
              Effect.mapError(erroServidor),
            ),
          ),
          { signal },
        );
      },
    ),
    apagarConversa: autenticada(contrato.tutor.apagarConversa).handler(
      ({ input, context, errors, signal }) => {
        if (!autorizarAluno(context)) throw errors.SEM_PERMISSAO();
        return Effect.runPromise(
          Effect.scoped(
            apagarConversaTutor(context, input.conversaId).pipe(
              Effect.provide(banco),
              Effect.flatMap(() =>
                cancelarRetencaoTutor(env.AGENDA, {
                  empresaId: context.empresaId,
                  usuarioId: context.usuarioId,
                  conversaId: input.conversaId,
                }).pipe(
                  Effect.timeout("15 seconds"),
                  Effect.match({
                    onFailure: () => ({ agenda: "falhou" as const }),
                    onSuccess: () => ({ agenda: "cancelada" as const }),
                  }),
                ),
              ),
              Effect.timeout("35 seconds"),
              Effect.mapError((causa) =>
                causa instanceof ORPCError ? causa : erroServidor(causa),
              ),
            ),
          ),
          { signal },
        );
      },
    ),
  };
};
