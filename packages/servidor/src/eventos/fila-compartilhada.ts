import {
  eventoDominioSchema,
  tarefaIndexacaoTutorSchema,
  tarefaWebhookSchema,
  tipoTarefaIndexacaoTutor,
  tipoTarefaWebhook,
  type EventoDominio,
  type TarefaIndexacaoTutor,
  type TarefaWebhook,
} from "@mind/contrato";
import { Effect, Result } from "effect";

import {
  executarTentativaWebhook,
  type EnviarWebhook,
} from "../../modulos/integracoes/entrega";
import { gravarEntregasDoEvento } from "../../modulos/integracoes/consumidor";
import { publicarEntregas } from "../../modulos/integracoes/fila";
import {
  ServicoBanco,
  type BancoComContexto,
  type TransacaoComContexto,
} from "../banco/servico";
import { EventoInvalido, registrarRecebimentos } from "./consumidor";

export type CorpoFilaCompartilhada =
  EventoDominio | TarefaWebhook | TarefaIndexacaoTutor;
export type MensagemFilaCompartilhada = Pick<
  Message<CorpoFilaCompartilhada>,
  "body" | "attempts" | "ack" | "retry"
>;

export interface DependenciasFilaCompartilhada {
  readonly banco: BancoComContexto;
  readonly fila: Pick<Queue<CorpoFilaCompartilhada>, "send">;
  readonly processarEvento: (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
  ) => Effect.Effect<void, Error>;
  readonly aposCommit: (evento: EventoDominio) => Effect.Effect<void, Error>;
  readonly enviarWebhook: EnviarWebhook;
  readonly indexarTutor: (
    evento: TarefaIndexacaoTutor["evento"],
  ) => Effect.Effect<void, Error>;
}

type ResultadoMensagem =
  | { readonly estado: "confirmada" }
  | { readonly estado: "nova_tentativa"; readonly causa: Error };

const tipoDaMensagem = (corpo: CorpoFilaCompartilhada) =>
  typeof corpo === "object" && corpo !== null ? corpo.tipo : undefined;

const publicarIndexacaoTutor = (
  fila: DependenciasFilaCompartilhada["fila"],
  evento: EventoDominio,
) => {
  if (
    evento.tipo !== "aula.publicada" &&
    evento.tipo !== "documento_apoio.publicado"
  ) {
    return Effect.void;
  }
  return Effect.tryPromise({
    try: () => fila.send({ tipo: tipoTarefaIndexacaoTutor, evento }),
    catch: (causa) =>
      new Error("Falha ao notificar indexação do Tutor", { cause: causa }),
  }).pipe(Effect.timeout("10 seconds"));
};

/** Um único item Cloudflare por invocação: a ligação do consumidor exige batchSize 1.
 * O operador liga este ponto só com o assinador e a DLQ compartilhada configurados.
 * Não reencaminha por conta própria: retry individual delega à DLQ nativa.
 */
export const criarConsumidorFilaCompartilhada = ({
  banco,
  fila,
  processarEvento,
  aposCommit,
  enviarWebhook,
  indexarTutor,
}: DependenciasFilaCompartilhada) => {
  const webhook = (mensagem: MensagemFilaCompartilhada) =>
    Effect.gen(function* () {
      const tarefa = tarefaWebhookSchema.safeParse(mensagem.body);
      if (!tarefa.success) {
        return yield* Effect.fail(
          new Error("Mensagem de webhook inválida", { cause: tarefa.error }),
        );
      }
      yield* executarTentativaWebhook(
        banco,
        tarefa.data,
        mensagem.attempts,
        enviarWebhook,
      );
    });

  const dominio = (mensagem: MensagemFilaCompartilhada) =>
    Effect.gen(function* () {
      const publicado = eventoDominioSchema.safeParse(mensagem.body);
      if (!publicado.success) {
        return yield* Effect.fail(
          new EventoInvalido({ causa: publicado.error }),
        );
      }
      const evento = publicado.data;
      const recebimento = registrarRecebimentos(
        [evento],
        (tx, recebido) =>
          processarEvento(tx, recebido).pipe(
            Effect.andThen(gravarEntregasDoEvento(tx, recebido)),
          ),
        (recebido) =>
          Effect.gen(function* () {
            const efeitos = yield* Effect.all([
              aposCommit(recebido).pipe(Effect.result),
              publicarEntregas(banco, fila, recebido).pipe(Effect.result),
            ]);
            const falhas = efeitos.flatMap((resultado) =>
              Result.isFailure(resultado) ? [resultado.failure] : [],
            );
            if (falhas.length > 0) {
              return yield* Effect.fail(
                new AggregateError(
                  falhas,
                  "Falhas nas notificações pós-commit",
                ),
              );
            }
          }),
      ).pipe(Effect.provideService(ServicoBanco, banco));
      const resultados = yield* Effect.all(
        [
          publicarIndexacaoTutor(fila, evento).pipe(Effect.result),
          recebimento.pipe(Effect.result),
        ],
        { concurrency: "unbounded" },
      );
      const falhas = resultados.flatMap((resultado) =>
        Result.isFailure(resultado) ? [resultado.failure] : [],
      );
      if (falhas.length > 0) {
        return yield* Effect.fail(
          new AggregateError(falhas, "Falhas na distribuição do evento"),
        );
      }
    });

  const indexacao = (mensagem: MensagemFilaCompartilhada) =>
    Effect.gen(function* () {
      const tarefa = tarefaIndexacaoTutorSchema.safeParse(mensagem.body);
      if (!tarefa.success) {
        return yield* Effect.fail(
          new Error("Mensagem de indexação do Tutor inválida", {
            cause: tarefa.error,
          }),
        );
      }
      yield* indexarTutor(tarefa.data.evento);
    });

  const processarMensagem = (mensagem: MensagemFilaCompartilhada) => {
    switch (tipoDaMensagem(mensagem.body)) {
      case tipoTarefaWebhook:
        return webhook(mensagem);
      case tipoTarefaIndexacaoTutor:
        return indexacao(mensagem);
      default:
        return dominio(mensagem);
    }
  };

  return (
    mensagem: MensagemFilaCompartilhada,
  ): Effect.Effect<ResultadoMensagem> =>
    Effect.gen(function* () {
      const resultado = yield* processarMensagem(mensagem).pipe(Effect.result);
      if (Result.isFailure(resultado)) {
        mensagem.retry();
        return { estado: "nova_tentativa", causa: resultado.failure };
      }
      mensagem.ack();
      return { estado: "confirmada" };
    });
};
