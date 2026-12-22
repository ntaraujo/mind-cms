import {
  tipoTarefaWebhook,
  type EventoDominio,
  type TarefaWebhook,
} from "@mind/contrato";
import { Cause, Data, Effect, Result } from "effect";
import type { BancoComContexto } from "../../src/banco/servico";
import { entregasPorPublicar, exportavel } from "./consumidor";

export class FalhaNotificacaoEntregaWebhook extends Data.TaggedError(
  "FalhaNotificacaoEntregaWebhook",
)<{
  readonly entregaId: TarefaWebhook["entregaId"];
  readonly cause: unknown;
}> {}

export class FalhasPublicacaoEntregasWebhook extends Data.TaggedError(
  "FalhasPublicacaoEntregasWebhook",
)<{
  readonly falhas: ReadonlyArray<
    FalhaNotificacaoEntregaWebhook | Cause.TimeoutError
  >;
}> {}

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
      (entrega) =>
        Effect.tryPromise({
          try: () => fila.send({ tipo: tipoTarefaWebhook, ...entrega }),
          catch: (causa) =>
            new FalhaNotificacaoEntregaWebhook({
              entregaId: entrega.entregaId,
              cause: causa,
            }),
        }).pipe(Effect.timeout("10 seconds"), Effect.result),
      { concurrency: "unbounded" },
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length !== 0)
      yield* new FalhasPublicacaoEntregasWebhook({ falhas });
  });
