import {
  tarefaWebhookSchema,
  tipoTarefaWebhook,
  type EventoDominio,
  type TarefaWebhook,
} from "@mind/contrato";
import { Effect, Exit, Redacted, Result } from "effect";

import {
  executarTentativaWebhook,
  TentativaWebhookAtiva,
  type EnviarWebhook,
} from "../../modulos/integracoes/entrega";
import { gravarEntregasDoEvento } from "../../modulos/integracoes/consumidor";
import { publicarEntregas } from "../../modulos/integracoes/fila";
import { ServicoBanco, type BancoComContexto } from "../banco/servico";
import {
  FalhaLoteRecebimentos,
  FalhaPublicacoesRecebimento,
  primeiraReentrega,
  prazoDaPublicacaoFalha,
  registrarRecebimentos,
  type ConsumidorEvento,
  type ResultadoSecundarioConfirmado,
} from "./consumidor";
import type { criarReceptorDesfechos } from "./publicador";

export type CorpoFilaCompartilhada = EventoDominio | TarefaWebhook;
export type MensagemFilaCompartilhada = Pick<
  Message<CorpoFilaCompartilhada>,
  "body" | "attempts" | "ack" | "retry"
>;

export interface DependenciasFilaCompartilhada {
  readonly banco: BancoComContexto;
  readonly fila: Pick<Queue<CorpoFilaCompartilhada>, "send">;
  readonly consumidores: readonly ConsumidorEvento[];
  readonly aposCommit: Parameters<typeof registrarRecebimentos>[2];
  readonly despertar: Parameters<typeof registrarRecebimentos>[3];
  readonly enviarWebhook: EnviarWebhook;
  readonly falhasPublicacao: ReturnType<
    typeof criarReceptorDesfechos
  >["falhas"];
}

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
  consumidores,
  aposCommit,
  despertar,
  enviarWebhook,
  falhasPublicacao,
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
      [
        { nome: "integracoes", consumir: gravarEntregasDoEvento },
        ...consumidores,
      ],
      (evento, concluidos) =>
        Effect.gen(function* () {
          const efeitos = yield* Effect.all(
            [
              Effect.exit(Effect.suspend(() => aposCommit(evento, concluidos))),
              Effect.exit(
                Effect.suspend(() =>
                  concluidos.includes("integracoes")
                    ? publicarEntregas(banco, fila, evento)
                    : Effect.void,
                ),
              ),
            ],
            { concurrency: "unbounded" },
          );
          const falhas = efeitos.flatMap((resultado) =>
            Exit.isFailure(resultado) ? [resultado.cause] : [],
          );
          if (falhas.length > 0) {
            const agregado = new AggregateError(
              falhas,
              "Falhas nas notificações pós-commit",
            );
            return yield* Effect.fail(agregado);
          }
        }),
      despertar,
    ).pipe(Effect.provideService(ServicoBanco, banco));

  return (mensagem: MensagemFilaCompartilhada) =>
    Effect.gen(function* () {
      const operacao = ehTarefaWebhook(mensagem.body)
        ? webhook(mensagem).pipe(
            Effect.result,
            Effect.map((resultado) => ({
              resultado,
              secundarios: Array<ResultadoSecundarioConfirmado>(),
            })),
          )
        : dominio(mensagem);
      const { resultado, secundarios } = yield* operacao;
      const publicacoes = falhasPublicacao();
      const falhas = Result.isFailure(resultado) ? [resultado.failure] : [];
      if (falhas.length > 0 || publicacoes.length > 0) {
        const adiarAte = primeiraReentrega([
          ...falhas.map((falha) =>
            falha instanceof FalhaLoteRecebimentos
              ? falha.adiarAte
              : falha instanceof TentativaWebhookAtiva
                ? { origem: "observado" as const, expiraEm: falha.expiraEm }
                : { origem: "sem_prazo" as const, expiraEm: null },
          ),
          ...publicacoes.map(prazoDaPublicacaoFalha),
        ]);
        const causa = new FalhaLoteRecebimentos({
          falhas: [
            ...falhas,
            ...(publicacoes.length > 0
              ? [new FalhaPublicacoesRecebimento({ publicacoes })]
              : []),
          ],
          adiarAte,
        });
        const agora = Date.now();
        if (
          adiarAte.origem !== "sem_prazo" &&
          new Date(adiarAte.expiraEm).getTime() > agora
        ) {
          const delaySeconds = Math.ceil(
            (new Date(adiarAte.expiraEm).getTime() - agora) / 1000,
          );
          mensagem.retry({ delaySeconds });
        } else {
          mensagem.retry();
        }
        return {
          estado: "nova_tentativa" as const,
          causa: Redacted.make(causa),
          secundarios,
        };
      }
      mensagem.ack();
      return { estado: "confirmada" as const, secundarios };
    });
};
