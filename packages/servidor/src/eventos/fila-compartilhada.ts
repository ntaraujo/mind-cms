import {
  tarefaWebhookSchema,
  tipoTarefaWebhook,
  type EventoDominio,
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
import {
  FalhaLoteRecebimentos,
  registrarRecebimentos,
  type ExecutarComoServico,
} from "./consumidor";

export type CorpoFilaCompartilhada = EventoDominio | TarefaWebhook;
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
    executarComoServico: ExecutarComoServico,
  ) => Effect.Effect<void, Error>;
  readonly aposCommit: (evento: EventoDominio) => Effect.Effect<void, Error>;
  readonly enviarWebhook: EnviarWebhook;
  readonly houveFalhaPublicacao: () => boolean;
}

type ResultadoMensagem =
  | { readonly estado: "confirmada" }
  | { readonly estado: "nova_tentativa"; readonly causa: Error };

const ehTarefaWebhook = (corpo: CorpoFilaCompartilhada) =>
  typeof corpo === "object" &&
  corpo !== null &&
  corpo.tipo === tipoTarefaWebhook;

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
  houveFalhaPublicacao,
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
    registrarRecebimentos(
      [mensagem.body],
      (tx, evento, executarComoServico) =>
        processarEvento(tx, evento, executarComoServico).pipe(
          Effect.andThen(gravarEntregasDoEvento(tx, evento)),
        ),
      (evento) =>
        Effect.gen(function* () {
          const efeitos = yield* Effect.all([
            aposCommit(evento).pipe(Effect.result),
            publicarEntregas(banco, fila, evento).pipe(Effect.result),
          ]);
          const falhas = efeitos.flatMap((resultado) =>
            Result.isFailure(resultado) ? [resultado.failure] : [],
          );
          if (falhas.length > 0) {
            const agregado = new AggregateError(
              falhas,
              "Falhas nas notificações pós-commit",
            );
            return yield* Effect.fail(agregado);
          }
        }),
      mensagem.attempts > 1,
    ).pipe(Effect.provideService(ServicoBanco, banco));

  return (
    mensagem: MensagemFilaCompartilhada,
  ): Effect.Effect<ResultadoMensagem> =>
    Effect.gen(function* () {
      const operacao = ehTarefaWebhook(mensagem.body)
        ? webhook(mensagem)
        : dominio(mensagem);
      const resultado = yield* operacao.pipe(Effect.result);
      if (Result.isFailure(resultado)) {
        const falha = resultado.failure;
        const agora = Date.now();
        if (
          falha instanceof FalhaLoteRecebimentos &&
          falha.adiarAte !== null &&
          new Date(falha.adiarAte).getTime() > agora
        ) {
          const delaySeconds = Math.ceil(
            (new Date(falha.adiarAte).getTime() - agora) / 1000,
          );
          mensagem.retry({ delaySeconds });
        } else {
          mensagem.retry();
        }
        return { estado: "nova_tentativa", causa: resultado.failure };
      }
      if (houveFalhaPublicacao()) {
        mensagem.retry();
        return {
          estado: "nova_tentativa",
          causa: new Error("Falha de notificação após confirmação"),
        };
      }
      mensagem.ack();
      return { estado: "confirmada" };
    });
};
