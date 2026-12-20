import {
  tarefaWebhookSchema,
  type EventoDominio,
  type TarefaWebhook,
} from "@mind/contrato";
import { Effect, Result } from "effect";
import type { BancoComContexto } from "../../src/banco/servico";
import { entregasPorPublicar, exportavel } from "./consumidor";
import { executarTentativaWebhook, type EnviarWebhook } from "./entrega";

export const publicarEntregas = (
  banco: BancoComContexto,
  fila: Pick<Queue<TarefaWebhook>, "send">,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    if (!exportavel(evento)) return;
    const tarefas = yield* banco.executar(
      { empresaId: evento.empresa, usuarioId: null },
      (tx) => entregasPorPublicar(tx, evento),
    );
    const resultados = yield* Effect.forEach(
      tarefas,
      (tarefa) =>
        Effect.tryPromise({
          try: () => fila.send(tarefa),
          catch: (causa) =>
            new Error("Falha ao notificar uma entrega persistida", {
              cause: causa,
            }),
        }).pipe(Effect.timeout("10 seconds"), Effect.result),
      { concurrency: "unbounded" },
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length !== 0)
      yield* Effect.fail(
        new AggregateError(falhas, "Falhas ao publicar entregas de webhooks"),
      );
  });

export const consumirLoteWebhooks = (
  banco: BancoComContexto,
  mensagens: readonly Message<TarefaWebhook>[],
  enviar: EnviarWebhook,
) =>
  Effect.forEach(
    mensagens,
    (mensagem) =>
      Effect.gen(function* () {
        const tarefa = tarefaWebhookSchema.safeParse(mensagem.body);
        if (!tarefa.success) {
          // Deixa o diagnóstico e a fila de mortas preservarem a falha de entrada.
          mensagem.retry();
          return;
        }
        const resultado = yield* executarTentativaWebhook(
          banco,
          tarefa.data,
          mensagem.attempts,
          enviar,
        ).pipe(Effect.result);
        if (Result.isFailure(resultado)) mensagem.retry();
        else mensagem.ack();
      }),
    { concurrency: "unbounded", discard: true },
  );
