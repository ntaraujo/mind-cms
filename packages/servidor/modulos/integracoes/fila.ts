import {
  tipoTarefaWebhook,
  type EventoDominio,
  type TarefaWebhook,
} from "@mind/contrato";
import { Cause, Data, Effect, Result } from "effect";
import { and, eq, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import { entregasWebhook } from "./schema";
import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { transicionarEntrega } from "./maquina";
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

export const haPublicacaoPendente = (
  tx: TransacaoComContexto,
  eventoId: EventoDominio["id"],
) =>
  tx.consultas
    .select({ id: entregasWebhook.id })
    .from(entregasWebhook)
    .where(
      and(
        eq(entregasWebhook.eventoId, eventoId),
        or(
          and(
            isNotNull(entregasWebhook.publicacaoId),
            isNull(entregasWebhook.publicacao),
          ),
          and(
            eq(entregasWebhook.situacao, "aguardando"),
            or(
              isNull(entregasWebhook.publicacao),
              ne(entregasWebhook.publicacao, "aceita"),
            ),
          ),
        ),
      ),
    )
    .for("update")
    .pipe(Effect.map((linhas) => linhas.length > 0));

export const esgotarPublicacoes = (
  tx: TransacaoComContexto,
  eventoId: EventoDominio["id"],
  origem: "dlq" | "alarme",
) =>
  Effect.gen(function* () {
    const situacao = transicionarEntrega("aguardando", { type: "esgotar" });
    if (situacao === null)
      return yield* Effect.fail(
        new Error("Esgotamento de publicação indisponível"),
      );
    const aguardando = and(
      eq(entregasWebhook.eventoId, eventoId),
      eq(entregasWebhook.situacao, "aguardando"),
    );
    if (origem === "alarme")
      yield* tx.consultas
        .update(entregasWebhook)
        .set({ publicacao: "prazo" })
        .where(
          and(
            eq(entregasWebhook.eventoId, eventoId),
            ne(entregasWebhook.situacao, "aguardando"),
            isNotNull(entregasWebhook.publicacaoId),
            isNull(entregasWebhook.publicacao),
            lte(entregasWebhook.publicacaoExpiraEm, new Date().toISOString()),
          ),
        );
    yield* tx.consultas
      .update(entregasWebhook)
      .set({ situacao })
      .where(
        and(
          aguardando,
          or(
            eq(entregasWebhook.publicacao, "falhou"),
            eq(entregasWebhook.publicacao, "prazo"),
          ),
        ),
      );
    yield* tx.consultas
      .update(entregasWebhook)
      .set({ situacao, publicacao: "prazo" })
      .where(
        and(
          aguardando,
          isNull(entregasWebhook.publicacao),
          or(
            lte(entregasWebhook.publicacaoExpiraEm, new Date().toISOString()),
            origem === "alarme"
              ? isNull(entregasWebhook.publicacaoId)
              : undefined,
          ),
        ),
      );
  });

export const publicarEntregas = (
  banco: BancoComContexto,
  fila: Pick<Queue<TarefaWebhook>, "send">,
  evento: EventoDominio,
) =>
  exportavel(evento)
    ? publicarTarefas(banco, fila, evento.empresa, evento.id, "fila")
    : Effect.void;

export const publicarTarefas = (
  banco: BancoComContexto,
  fila: Pick<Queue<TarefaWebhook>, "send">,
  empresaId: TarefaWebhook["empresaId"],
  eventoId: EventoDominio["id"],
  origem: "alarme" | "fila",
) =>
  Effect.gen(function* () {
    const contexto = { empresaId, usuarioId: null };
    const tarefas = yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        if (!(yield* tx.admitirEntregas(eventoId))) return [];
        return yield* entregasPorPublicar(tx, eventoId, origem);
      }),
    );
    const resultados = yield* Effect.forEach(
      tarefas,
      ({ entregaId, publicacaoId, expiraEm }) =>
        Effect.gen(function* () {
          if (publicacaoId === null || expiraEm === null)
            return yield* new FalhaNotificacaoEntregaWebhook({
              entregaId,
              cause: new Error("Tentativa sem referência"),
            });
          const restante = Math.min(10_000, Date.parse(expiraEm) - Date.now());
          const resultado = yield* (
            restante <= 0
              ? Effect.fail(new Cause.TimeoutError())
              : Effect.tryPromise({
                  try: () =>
                    fila.send({
                      tipo: tipoTarefaWebhook,
                      entregaId,
                      empresaId,
                      publicacaoId,
                    }),
                  catch: (causa) =>
                    new FalhaNotificacaoEntregaWebhook({
                      entregaId,
                      cause: causa,
                    }),
                }).pipe(Effect.timeout(restante))
          ).pipe(Effect.result);
          const publicacao = Result.isSuccess(resultado)
            ? "aceita"
            : Cause.isTimeoutError(resultado.failure)
              ? "prazo"
              : "falhou";
          const registro = yield* banco
            .executar(contexto, (tx) =>
              tx.consultas
                .update(entregasWebhook)
                .set({ publicacao })
                .where(
                  and(
                    eq(entregasWebhook.id, entregaId),
                    eq(entregasWebhook.publicacaoId, publicacaoId),
                    ne(entregasWebhook.situacao, "esgotada"),
                    isNull(entregasWebhook.publicacao),
                  ),
                )
                .returning({ id: entregasWebhook.id }),
            )
            .pipe(Effect.timeout("10 seconds"), Effect.result);
          if (Result.isFailure(registro) || registro.success.length !== 1)
            return yield* new FalhaNotificacaoEntregaWebhook({
              entregaId,
              cause: { resultado, registro },
            });
          if (Result.isFailure(resultado)) return yield* resultado.failure;
        }).pipe(Effect.result),
      { concurrency: "unbounded" },
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length !== 0)
      yield* new FalhasPublicacaoEntregasWebhook({ falhas });
  });
