import type { AgendamentoDuravel } from "@mind/contrato";
import { DurableObject } from "cloudflare:workers";
import { Data, Effect } from "effect";

const chaveRegistro = "agendamento";

/** O armazenamento do Durable Object falhou. */
export class FalhaArmazenamentoAgenda extends Data.TaggedError(
  "FalhaArmazenamentoAgenda",
)<{ readonly etapa: string; readonly causa: unknown }> {}

/** O alarme chegou antes do vencimento do agendamento. */
export class AlarmeAntecipado extends Data.TaggedError("AlarmeAntecipado")<{
  readonly executarEm: string;
}> {}

/** Fronteira com o armazenamento do Durable Object, que só fala Promise. */
const armazenar = <A>(etapa: string, chamada: () => Promise<A>) =>
  Effect.tryPromise({
    try: chamada,
    catch: (causa) => new FalhaArmazenamentoAgenda({ etapa, causa }),
  });

/** Um identificador por operação agendada, sem varredura global nem dados de negócio. */
export abstract class AgendaDuravel<
  Ambiente,
  Acao,
> extends DurableObject<Ambiente> {
  protected abstract executar(
    agendamento: AgendamentoDuravel<Acao>,
  ): Effect.Effect<void, unknown>;

  agendar(agendamento: AgendamentoDuravel<Acao>) {
    const registro = { geracao: crypto.randomUUID(), agendamento };
    return Effect.runPromise(
      armazenar("agendar", () =>
        this.ctx.storage.transaction((transacao) =>
          Effect.runPromise(
            armazenar("registrar", () =>
              transacao.put(chaveRegistro, registro),
            ).pipe(
              Effect.andThen(
                armazenar("alarme", () =>
                  transacao.setAlarm(Date.parse(agendamento.executarEm)),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  cancelar() {
    return Effect.runPromise(
      armazenar("cancelar", () =>
        this.ctx.storage.transaction((transacao) =>
          Effect.runPromise(
            armazenar("remover_alarme", () => transacao.deleteAlarm()).pipe(
              Effect.andThen(
                armazenar("remover_registro", () =>
                  transacao.delete(chaveRegistro),
                ),
              ),
              Effect.asVoid,
            ),
          ),
        ),
      ),
    );
  }

  override alarm(info: AlarmInvocationInfo) {
    const armazenamento = this.ctx.storage;
    const executar = (agendamento: AgendamentoDuravel<Acao>) =>
      this.executar(agendamento);
    return Effect.runPromise(
      Effect.gen(function* () {
        const registro = yield* armazenar("ler", () =>
          armazenamento.get<{
            geracao: string;
            agendamento: AgendamentoDuravel<Acao>;
          }>(chaveRegistro),
        );
        if (registro === undefined) return;
        const { agendamento, geracao } = registro;
        if (info.isRetry)
          console.warn("ReentregaAgenda", { geracao, numero: info.retryCount });
        if (Date.now() < Date.parse(agendamento.executarEm)) {
          return yield* new AlarmeAntecipado({
            executarEm: agendamento.executarEm,
          });
        }
        yield* executar(agendamento);
        yield* armazenar("concluir", () =>
          armazenamento.transaction((tx) =>
            Effect.runPromise(
              Effect.gen(function* () {
                const atual = yield* armazenar("conferir", () =>
                  tx.get<typeof registro>(chaveRegistro),
                );
                if (atual !== undefined && atual.geracao === geracao)
                  yield* armazenar("retirar", () => tx.delete(chaveRegistro));
              }),
            ),
          ),
        );
      }),
    );
  }
}
