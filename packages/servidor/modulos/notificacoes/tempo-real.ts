import {
  type ContextoAutenticado,
  type EmpresaId,
  type NotificacaoId,
  type UsuarioId,
} from "@mind/contrato";
import { ORPCError, withEventMeta } from "@orpc/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { Cause, Data, Effect, Queue, Ref, Stream } from "effect";
import type {
  criarServicoBanco,
  TransacaoComContexto,
} from "../../src/banco/servico";
import {
  campos,
  doDono,
  montar,
  registrarLeituraNotificacoes,
} from "./repositorio";
import { notificacoesEnviadas } from "./schema";
import {
  cabecalhoUsuarioCanalNotificacoes,
  enderecoCanalNotificacoes,
  type NotificacoesDaEmpresa,
} from "./canal-tempo-real";

/**
 * A abertura do fluxo: registra a leitura sensível e acha a posição do
 * cursor na mesma transação. Cursor de outra sessão devolve `null`, e o
 * fluxo falha depois do commit, com a leitura registrada como antes.
 */
const abrirLeitura = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  ultimoId: NotificacaoId | null,
) =>
  Effect.gen(function* () {
    yield* registrarLeituraNotificacoes(tx, contexto, "acompanhar");
    if (ultimoId === null) return 0n;
    const [cursor] = yield* tx.consultas
      .select({ sequencia: notificacoesEnviadas.sequencia })
      .from(notificacoesEnviadas)
      .where(and(doDono(contexto), eq(notificacoesEnviadas.id, ultimoId)));
    return cursor === undefined ? null : cursor.sequencia;
  });

export const acordarNotificacoes = (
  namespace: DurableObjectNamespace<NotificacoesDaEmpresa>,
  empresaId: EmpresaId,
  usuarioId: UsuarioId,
) =>
  Effect.tryPromise({
    try: () => namespace.getByName(empresaId).despertar(usuarioId),
    catch: (cause) =>
      new Error("Falha no despertar de Notificações", { cause }),
  }).pipe(Effect.timeout("30 seconds"));

export class FalhaConexaoNotificacoes extends Data.TaggedError(
  "FalhaConexaoNotificacoes",
)<{ readonly causa: unknown }> {}

export class CanalNotificacoesSemWebSocket extends Data.TaggedError(
  "CanalNotificacoesSemWebSocket",
)<{}> {}

export class WebSocketNotificacoesEncerrado extends Data.TaggedError(
  "WebSocketNotificacoesEncerrado",
)<{ readonly causa: CloseEvent }> {}

export class WebSocketNotificacoesComErro extends Data.TaggedError(
  "WebSocketNotificacoesComErro",
)<{ readonly causa: Event }> {}

export class PrazoConexaoNotificacoes extends Data.TaggedError(
  "PrazoConexaoNotificacoes",
)<{}> {}

type FimDoCanal = WebSocketNotificacoesEncerrado | WebSocketNotificacoesComErro;

/**
 * Cada mensagem do canal acorda uma leitura; enquanto uma leitura está
 * pendente, novas mensagens não acumulam (uma basta). O canal é liberado
 * quando o fluxo termina, falha ou é abandonado.
 */
const despertaresDoCanal = (socket: WebSocket) =>
  Stream.callback<void, FimDoCanal>(
    (fila) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const acordar = () => {
            Queue.offerUnsafe(fila, undefined);
          };
          const fechado = (causa: CloseEvent) => {
            Queue.failCauseUnsafe(
              fila,
              Cause.fail(new WebSocketNotificacoesEncerrado({ causa })),
            );
          };
          const erro = (causa: Event) => {
            Queue.failCauseUnsafe(
              fila,
              Cause.fail(new WebSocketNotificacoesComErro({ causa })),
            );
          };
          socket.addEventListener("message", acordar);
          socket.addEventListener("close", fechado);
          socket.addEventListener("error", erro);
          socket.accept();
          // A primeira leitura não espera mensagem: entrega o que já existe.
          acordar();
          return { acordar, fechado, erro };
        }),
        ({ acordar, fechado, erro }) =>
          Effect.sync(() => {
            socket.removeEventListener("message", acordar);
            socket.removeEventListener("close", fechado);
            socket.removeEventListener("error", erro);
            if (socket.readyState === WebSocket.OPEN)
              socket.close(1000, "Fluxo encerrado");
          }),
      ),
    { bufferSize: 1, strategy: "dropping" },
  );

export const criarFluxoNotificacoes =
  (
    namespace: DurableObjectNamespace<NotificacoesDaEmpresa>,
    abrirBanco: ReturnType<typeof criarServicoBanco>,
  ) =>
  (contexto: ContextoAutenticado, ultimoId: NotificacaoId | null) => {
    const consultar = <A, E>(
      corpo: (tx: TransacaoComContexto) => Effect.Effect<A, E>,
    ) =>
      Effect.scoped(
        abrirBanco.pipe(
          Effect.flatMap((banco) => banco.executar(contexto, corpo)),
          Effect.timeout("30 seconds"),
        ),
      );
    return Stream.unwrap(
      Effect.gen(function* () {
        const inicial = yield* consultar((tx) =>
          abrirLeitura(tx, contexto, ultimoId),
        );
        if (inicial === null)
          return yield* Effect.fail(
            new ORPCError("ENTRADA_INVALIDA", {
              status: 400,
              message: "Cursor de notificação inválido para esta sessão",
            }),
          );
        const cursor = yield* Ref.make(inicial);
        const resposta = yield* Effect.tryPromise({
          try: (signalConexao) =>
            namespace
              .getByName(contexto.empresaId)
              .fetch(enderecoCanalNotificacoes, {
                headers: {
                  upgrade: "websocket",
                  [cabecalhoUsuarioCanalNotificacoes]: contexto.usuarioId,
                },
                signal: signalConexao,
              }),
          catch: (causa) => new FalhaConexaoNotificacoes({ causa }),
        }).pipe(Effect.timeout("30 seconds"));
        const socket = resposta.webSocket;
        if (socket === null) return yield* new CanalNotificacoesSemWebSocket();
        return despertaresDoCanal(socket).pipe(
          Stream.mapEffect(() =>
            Ref.get(cursor).pipe(
              Effect.flatMap((desde) =>
                consultar((tx) =>
                  tx.consultas
                    .select({
                      sequencia: notificacoesEnviadas.sequencia,
                      ...campos,
                    })
                    .from(notificacoesEnviadas)
                    .where(
                      and(
                        doDono(contexto),
                        gt(notificacoesEnviadas.sequencia, desde),
                      ),
                    )
                    .orderBy(asc(notificacoesEnviadas.sequencia)),
                ),
              ),
            ),
          ),
          Stream.flattenIterable,
          Stream.tap((linha) =>
            Ref.set(cursor, linha.sequencia).pipe(
              Effect.andThen(
                Effect.sync(() => {
                  if (socket.readyState === WebSocket.OPEN)
                    socket.send(String(linha.sequencia));
                }),
              ),
            ),
          ),
          Stream.map((linha) => {
            const item = montar(linha);
            return withEventMeta(item, { id: item.id });
          }),
          Stream.interruptWhen(
            Effect.sleep("10 minutes").pipe(
              Effect.andThen(Effect.fail(new PrazoConexaoNotificacoes())),
            ),
          ),
        );
      }),
    );
  };
