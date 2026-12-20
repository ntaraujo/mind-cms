import type { EmpresaId, EventoDominio, UsuarioId } from "@mind/contrato";
import * as Drizzle from "@alchemy.run/drizzle/Postgres";
import { Context, Effect, Ref, Result } from "effect";
import type { SqlError } from "effect/sql/SqlError";
import * as Redacted from "effect/Redacted";
import { sql } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";

import {
  FalhaPublicacaoEventos,
  type PublicadorEventos,
} from "../eventos/publicador";
import { eventosRecebidos, eventosSaida } from "./schema";

export type ErroBanco = EffectDrizzleQueryError | SqlError;

export interface ContextoBanco {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId | null;
}

export interface ContextoGlobalConfiguracao {
  readonly escopo: "configuracao-global";
  readonly usuarioId: UsuarioId;
}

export type ContextoExecucaoBanco = ContextoBanco | ContextoGlobalConfiguracao;

type BancoPg = Effect.Success<ReturnType<typeof Drizzle.Postgres>>;
type TransacaoPg = Parameters<Parameters<BancoPg["transaction"]>[0]>[0];

type EscopoRecebimento =
  | { readonly tipo: "comum" }
  | {
      readonly tipo: "recomendacao";
      readonly empresaId: EmpresaId;
      readonly usuarioId: UsuarioId;
    };

export interface TransacaoComContexto {
  readonly consultas: Pick<
    TransacaoPg,
    "select" | "insert" | "update" | "delete" | "execute"
  >;
  readonly registrarEvento: (
    evento: EventoDominio,
  ) => Effect.Effect<void, ErroBanco>;
  readonly registrarRecebimento: (
    evento: EventoDominio,
    escopo: EscopoRecebimento,
  ) => Effect.Effect<boolean, ErroBanco>;
  readonly transacaoAninhada: <A, E, R>(
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco, R>;
}

export interface BancoComContexto {
  readonly executar: <A, E, R>(
    contexto: ContextoExecucaoBanco,
    corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | ErroBanco | FalhaPublicacaoEventos, R>;
}

export class ServicoBanco extends Context.Service<
  ServicoBanco,
  BancoComContexto
>()("@mind/servidor/banco") {}

export const criarServicoBanco = (url: string, publicador: PublicadorEventos) =>
  Effect.gen(function* () {
    const db = yield* Drizzle.Postgres(Effect.succeed(Redacted.make(url)), {
      client: { prepare: false },
    });

    type ResultadoNivel<A> = {
      readonly valor: A;
      readonly eventos: ReadonlyArray<EventoDominio>;
    };

    const publicarEventos = (eventos: ReadonlyArray<EventoDominio>) =>
      Effect.gen(function* () {
        if (eventos.length === 0) {
          return;
        }
        const porTipo = new Map<EventoDominio["tipo"], Array<EventoDominio>>();
        for (const evento of eventos) {
          const atuais = porTipo.get(evento.tipo);
          if (atuais === undefined) {
            porTipo.set(evento.tipo, [evento]);
          } else {
            atuais.push(evento);
          }
        }
        const resultados = yield* Effect.forEach(
          [...porTipo.entries()],
          ([tipo, eventosDoTipo]) =>
            publicador.publicarTopico(tipo, eventosDoTipo).pipe(Effect.result),
        );
        const causas = resultados.flatMap((resultado) =>
          Result.isFailure(resultado) ? [resultado.failure] : [],
        );
        if (causas.length > 0) {
          return yield* Effect.fail(new FalhaPublicacaoEventos({ causas }));
        }
      });

    const executarNivel = <A, E, R>(
      tx: TransacaoPg,
      contexto: ContextoExecucaoBanco,
      corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
    ): Effect.Effect<ResultadoNivel<A>, E | ErroBanco, R> =>
      Effect.gen(function* () {
        const global = "escopo" in contexto;
        const empresa = global ? "" : contexto.empresaId;
        const escopo = global ? contexto.escopo : "empresa";
        yield* tx.execute(
          sql`select set_config('app.escopo', ${escopo}, true), set_config('app.empresa_id', ${empresa}, true), set_config('app.usuario_id', coalesce(${contexto.usuarioId}::text, ''), true)`,
        );

        const eventos = yield* Ref.make<ReadonlyArray<EventoDominio>>([]);

        const transacao: TransacaoComContexto = {
          consultas: tx,
          registrarEvento: (evento) =>
            Effect.gen(function* () {
              yield* tx.insert(eventosSaida).values({
                id: evento.id,
                tipo: evento.tipo,
                versao: evento.versao,
                empresaId: evento.empresa,
                ocorridoEm: evento.ocorridoEm,
                payload: evento.payload,
              });
              yield* Ref.update(eventos, (atuais) => [...atuais, evento]);
            }),
          registrarRecebimento: (evento, escopo) =>
            Effect.gen(function* () {
              const recorte =
                escopo.tipo === "comum"
                  ? {
                      escopo: escopo.tipo,
                      empresaId: evento.empresa,
                    }
                  : {
                      escopo: JSON.stringify([
                        escopo.tipo,
                        escopo.empresaId,
                        escopo.usuarioId,
                      ]),
                      empresaId: escopo.empresaId,
                    };
              const inseridos = yield* tx
                .insert(eventosRecebidos)
                .values({
                  id: evento.id,
                  tipo: evento.tipo,
                  ...recorte,
                })
                .onConflictDoNothing({
                  target: [eventosRecebidos.id, eventosRecebidos.escopo],
                })
                .returning({ id: eventosRecebidos.id });
              return inseridos.length === 1;
            }),
          transacaoAninhada: (corpoFilho) =>
            Effect.gen(function* () {
              const filho = yield* tx.transaction((txFilho) =>
                executarNivel(txFilho, contexto, corpoFilho),
              );
              yield* Ref.update(eventos, (atuais) => [
                ...atuais,
                ...filho.eventos,
              ]);
              return filho.valor;
            }),
        };

        const valor = yield* corpo(transacao);
        const coletados = yield* Ref.get(eventos);
        return { valor, eventos: coletados };
      });

    const executar = <A, E, R>(
      contexto: ContextoExecucaoBanco,
      corpo: (transacao: TransacaoComContexto) => Effect.Effect<A, E, R>,
    ) =>
      Effect.gen(function* () {
        const resultado = yield* db.transaction((tx) =>
          executarNivel(tx, contexto, corpo),
        );
        yield* publicarEventos(resultado.eventos);
        return resultado.valor;
      });

    return { executar } satisfies BancoComContexto;
  });
