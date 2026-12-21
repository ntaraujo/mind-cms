import type { TarefaWebhook } from "@mind/contrato";
import { Effect, Redacted, Result } from "effect";

import {
  esgotarEntregaWebhook,
  executarTentativaWebhook,
  type EnviarWebhook,
} from "../../modulos/integracoes/entrega";
import type { BancoComContexto } from "../banco/servico";

type FalhaWebhook = Effect.Error<ReturnType<typeof executarTentativaWebhook>>;
type FalhaEsgotamentoWebhook = Effect.Error<
  ReturnType<typeof esgotarEntregaWebhook>
>;

export type DecidirFalhaWebhook = (entrada: {
  readonly tarefa: TarefaWebhook;
  readonly numero: number;
  readonly causa: Redacted.Redacted<FalhaWebhook>;
}) => Effect.Effect<"confirmar" | "repetir", Error>;

export class FalhaDecisaoWebhook extends Error {
  readonly _tag = "FalhaDecisaoWebhook";
  constructor(
    readonly causaOriginal: Redacted.Redacted<FalhaWebhook>,
    readonly falhaDecisao: Redacted.Redacted<Error>,
  ) {
    super("Falha ao decidir o desfecho da mensagem de webhook");
  }
}

export class FalhaWebhookMorto extends Error {
  readonly _tag = "FalhaWebhookMorto";
  constructor(readonly causa: Redacted.Redacted<FalhaEsgotamentoWebhook>) {
    super("Falha ao registrar o esgotamento do webhook");
  }
}

export const processarMensagemWebhook = (
  banco: BancoComContexto,
  tarefa: TarefaWebhook,
  mensagem: Pick<Message<TarefaWebhook>, "attempts" | "ack" | "retry">,
  enviar: EnviarWebhook,
  decidir: DecidirFalhaWebhook,
) =>
  Effect.gen(function* () {
    const resultado = yield* executarTentativaWebhook(
      banco,
      tarefa,
      mensagem.attempts,
      enviar,
    ).pipe(Effect.result);
    if (Result.isSuccess(resultado)) {
      mensagem.ack();
      return "confirmada";
    }
    const causa = Redacted.make(resultado.failure);
    const decisao = yield* decidir({
      tarefa,
      numero: mensagem.attempts,
      causa,
    }).pipe(
      Effect.timeout("10 seconds"),
      Effect.mapError(
        (falha) => new FalhaDecisaoWebhook(causa, Redacted.make(falha)),
      ),
    );
    if (decisao === "confirmar") {
      mensagem.ack();
      return "confirmada";
    }
    mensagem.retry();
    return "nova_tentativa";
  });

export const processarWebhookMorto = (
  banco: BancoComContexto,
  tarefa: TarefaWebhook,
  mensagem: Pick<Message<TarefaWebhook>, "ack">,
) =>
  esgotarEntregaWebhook(banco, tarefa).pipe(
    Effect.mapError((falha) => new FalhaWebhookMorto(Redacted.make(falha))),
    Effect.tap(() => Effect.sync(() => mensagem.ack())),
  );
