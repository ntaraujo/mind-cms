import {
  eventoDominioSchema,
  type EmpresaId,
  type ErroEventoInvalido,
  type EventoConfiguracaoGlobal,
  type EventoDominio,
  type EventoDominioId,
  type UsuarioId,
} from "@mind/contrato";
import * as Drizzle from "@alchemy.run/drizzle/Postgres";
import { Clock, Context, Data, Duration, Effect, Ref, Result } from "effect";
import type { SqlError } from "effect/sql/SqlError";
import * as Redacted from "effect/Redacted";
import { and, asc, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core/errors";

import {
  FalhaPublicacaoEventos,
  type PublicadorEventos,
} from "../eventos/publicador";
import { eventosRecebidos, eventosSaida } from "./schema";

export type ErroBanco = EffectDrizzleQueryError | SqlError;

class FalhaDecodificacaoSaida extends Data.TaggedError(
  "FalhaDecodificacaoSaida",
)<{
  readonly causa: ErroEventoInvalido;
}> {}

class PrazoPublicacaoPerfil extends Data.TaggedError("PrazoPublicacaoPerfil")<{
  readonly eventoId: EventoDominioId;
}> {}

type FalhaSaida =
  FalhaPublicacaoEventos | FalhaDecodificacaoSaida | PrazoPublicacaoPerfil;

class FalhaRegistroPublicacao extends Data.TaggedError(
  "FalhaRegistroPublicacao",
)<{
  readonly publicacao: FalhaSaida;
  readonly gravacao: ErroBanco | FalhaSaida;
}> {}

class FalhaRecuperacaoDeSaidas extends Data.TaggedError(
  "FalhaRecuperacaoDeSaidas",
)<{
  readonly causas: ReadonlyArray<
    ErroBanco | FalhaSaida | FalhaRegistroPublicacao
  >;
}> {}

class ReciboGlobalIndisponivel extends Data.TaggedError(
  "ReciboGlobalIndisponivel",
)<{ readonly eventoId: EventoDominioId }> {}

export interface ContextoBanco {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId | null;
}

interface ContextoPerfilRecomendacao extends ContextoBanco {
  readonly usuarioId: UsuarioId;
}

export interface ContextoGlobalConfiguracao {
  readonly escopo: "configuracao-global";
  readonly usuarioId: UsuarioId;
}

export type ContextoExecucaoBanco = ContextoBanco | ContextoGlobalConfiguracao;

type BancoPg = Effect.Success<ReturnType<typeof Drizzle.Postgres>>;
type TransacaoPg = Parameters<Parameters<BancoPg["transaction"]>[0]>[0];

type RecebimentoRecomendacao = {
  readonly tipo: "recomendacao";
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
};

type EscopoRecebimento =
  | { readonly tipo: "comum" }
  | { readonly tipo: "recomendacao-global" }
  | RecebimentoRecomendacao;

const chaveDoEscopo = (escopo: EscopoRecebimento) =>
  escopo.tipo === "recomendacao"
    ? JSON.stringify([escopo.tipo, escopo.empresaId, escopo.usuarioId])
    : escopo.tipo;

const chaveDoRecibo = (eventoId: EventoDominioId, escopo: string) =>
  and(eq(eventosRecebidos.id, eventoId), eq(eventosRecebidos.escopo, escopo));

const LIMITE_PUBLICACAO_PERFIL_MS = 10_000;

const motivoDaFalha = {
  FalhaPublicacaoEventos: "transporte",
  FalhaDecodificacaoSaida: "evento_invalido",
  PrazoPublicacaoPerfil: "prazo",
} satisfies Record<
  FalhaSaida["_tag"],
  NonNullable<typeof eventosRecebidos.$inferInsert.falhaPublicacao>["motivo"]
>;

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
  readonly executarRecebimentoComSaida: <E, R>(
    contexto: ContextoBanco,
    evento: EventoDominio,
    alunoId: UsuarioId,
    consumir: (
      transacao: TransacaoComContexto,
    ) => Effect.Effect<EventoDominio | null, E, R>,
  ) => Effect.Effect<void, E | ErroBanco, R>;
  readonly executarPerfilComSaida: <E, R>(
    contexto: ContextoPerfilRecomendacao,
    consumir: (
      transacao: TransacaoComContexto,
    ) => Effect.Effect<
      Extract<EventoDominio, { tipo: "prioridade.definida" }> | null,
      E,
      R
    >,
  ) => Effect.Effect<
    void,
    E | ErroBanco | FalhaPublicacaoEventos | FalhaRecuperacaoDeSaidas,
    R
  >;
  readonly registrarEmpresasDoRecalculoGlobal: (
    evento: EventoConfiguracaoGlobal,
    ator: UsuarioId,
    empresasAfetadas: readonly EmpresaId[],
  ) => Effect.Effect<
    readonly EmpresaId[],
    ErroBanco | FalhaPublicacaoEventos | ReciboGlobalIndisponivel
  >;
  readonly publicarSaidasDoRecebimento: (
    contexto: ContextoBanco,
    eventoId: EventoDominioId,
  ) => Effect.Effect<
    void,
    ErroBanco | FalhaPublicacaoEventos | FalhaRecuperacaoDeSaidas
  >;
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
              const inseridos = yield* tx
                .insert(eventosRecebidos)
                .values({
                  id: evento.id,
                  tipo: evento.tipo,
                  escopo: chaveDoEscopo(escopo),
                  empresaId:
                    escopo.tipo === "recomendacao"
                      ? escopo.empresaId
                      : evento.empresa,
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

    const executarRecebimentoComSaida = <E, R>(
      contexto: ContextoBanco,
      evento: EventoDominio,
      alunoId: UsuarioId,
      consumir: (
        transacao: TransacaoComContexto,
      ) => Effect.Effect<EventoDominio | null, E, R>,
    ) =>
      db
        .transaction((tx) =>
          executarNivel(tx, contexto, (transacao) =>
            Effect.gen(function* () {
              const escopo: RecebimentoRecomendacao = {
                tipo: "recomendacao",
                empresaId: contexto.empresaId,
                usuarioId: alunoId,
              };
              if (!(yield* transacao.registrarRecebimento(evento, escopo)))
                return;
              const saida = yield* consumir(transacao);
              if (saida === null) return;
              yield* transacao.registrarEvento(saida);
              yield* tx
                .update(eventosRecebidos)
                .set({ saidaId: saida.id })
                .where(chaveDoRecibo(evento.id, chaveDoEscopo(escopo)));
            }),
          ),
        )
        .pipe(Effect.asVoid);

    const registrarEmpresasDoRecalculoGlobal = (
      evento: EventoConfiguracaoGlobal,
      ator: UsuarioId,
      empresasAfetadas: readonly EmpresaId[],
    ) =>
      executar({ escopo: "configuracao-global", usuarioId: ator }, (tx) =>
        Effect.gen(function* () {
          const escopo = {
            tipo: "recomendacao-global",
          } satisfies EscopoRecebimento;
          yield* tx.registrarRecebimento(evento, escopo);
          const recibo = chaveDoRecibo(evento.id, chaveDoEscopo(escopo));
          const [linha] = yield* tx.consultas
            .select({ empresas: eventosRecebidos.empresasDoRecalculo })
            .from(eventosRecebidos)
            .where(recibo)
            .for("update");
          if (linha === undefined)
            return yield* new ReciboGlobalIndisponivel({ eventoId: evento.id });
          const empresas = new Set(linha.empresas);
          for (const empresa of empresasAfetadas) empresas.add(empresa);
          const empresasDoRecalculo = [...empresas];
          if (
            linha.empresas === null ||
            empresasDoRecalculo.length !== linha.empresas.length
          )
            yield* tx.consultas
              .update(eventosRecebidos)
              .set({ empresasDoRecalculo })
              .where(recibo);
          return empresasDoRecalculo;
        }),
      );

    const publicarSaidasPendentes = (
      contexto: ContextoBanco,
      filtro: SQL,
      saidaInicialDoPerfil: EventoDominioId | null,
    ) =>
      Effect.gen(function* () {
        const pendentes = yield* executar(contexto, (tx) =>
          tx.consultas
            .select({
              id: eventosRecebidos.id,
              escopo: eventosRecebidos.escopo,
            })
            .from(eventosRecebidos)
            .where(
              and(
                filtro,
                eq(eventosRecebidos.empresaId, contexto.empresaId),
                isNotNull(eventosRecebidos.saidaId),
                isNull(eventosRecebidos.publicadoEm),
              ),
            )
            .orderBy(
              asc(eventosRecebidos.escopo),
              asc(eventosRecebidos.recebidoEm),
              asc(eventosRecebidos.id),
            ),
        );
        const resultados = yield* Effect.forEach(pendentes, ({ id, escopo }) =>
          Effect.gen(function* () {
            const falhaDoEnvio = yield* Ref.make<FalhaSaida | null>(null);
            const registro = yield* executar(contexto, (tx) =>
              Effect.gen(function* () {
                const recibo = chaveDoRecibo(id, escopo);
                const [saida] = yield* tx.consultas
                  .select({
                    id: eventosSaida.id,
                    tipo: eventosSaida.tipo,
                    versao: eventosSaida.versao,
                    empresa: eventosSaida.empresaId,
                    ocorridoEm: eventosSaida.ocorridoEm,
                    payload: eventosSaida.payload,
                    prazo: eventosRecebidos.prazoPublicacaoEm,
                  })
                  .from(eventosRecebidos)
                  .innerJoin(
                    eventosSaida,
                    eq(eventosRecebidos.saidaId, eventosSaida.id),
                  )
                  .where(and(recibo, isNull(eventosRecebidos.publicadoEm)))
                  .for("update", { of: eventosRecebidos });
                if (saida === undefined) return;
                const eventoPersistido = eventoDominioSchema.safeParse({
                  id: saida.id,
                  tipo: saida.tipo,
                  versao: saida.versao,
                  empresa: saida.empresa,
                  ocorridoEm: new Date(saida.ocorridoEm).toISOString(),
                  payload: saida.payload,
                });
                const enviar: Effect.Effect<
                  void,
                  FalhaPublicacaoEventos | FalhaDecodificacaoSaida
                > = eventoPersistido.success
                  ? publicarEventos([eventoPersistido.data])
                  : Effect.fail(
                      new FalhaDecodificacaoSaida({
                        causa: eventoPersistido.error,
                      }),
                    );
                if (saida.prazo === null) {
                  yield* enviar;
                } else {
                  const agora = yield* Clock.currentTimeMillis;
                  const limite =
                    saida.id === saidaInicialDoPerfil
                      ? Date.parse(saida.prazo) - agora
                      : LIMITE_PUBLICACAO_PERFIL_MS;
                  const prazoVencido = new PrazoPublicacaoPerfil({
                    eventoId: saida.id,
                  });
                  const tentativa =
                    limite <= 0
                      ? Effect.fail(prazoVencido)
                      : enviar.pipe(
                          Effect.timeoutOrElse({
                            duration: Duration.millis(limite),
                            orElse: () => Effect.fail(prazoVencido),
                          }),
                        );
                  const resultado = yield* tentativa.pipe(Effect.result);
                  if (Result.isFailure(resultado)) {
                    yield* Ref.set(falhaDoEnvio, resultado.failure);
                    yield* tx.consultas
                      .update(eventosRecebidos)
                      .set({
                        falhaPublicacao: {
                          motivo: motivoDaFalha[resultado.failure._tag],
                          em: new Date(
                            yield* Clock.currentTimeMillis,
                          ).toISOString(),
                        },
                      })
                      .where(recibo);
                    return;
                  }
                }
                yield* tx.consultas
                  .update(eventosRecebidos)
                  .set({ publicadoEm: new Date().toISOString() })
                  .where(recibo);
              }),
            ).pipe(Effect.result);
            const falha = yield* Ref.get(falhaDoEnvio);
            if (Result.isFailure(registro))
              return yield* Effect.fail(
                falha === null
                  ? registro.failure
                  : new FalhaRegistroPublicacao({
                      publicacao: falha,
                      gravacao: registro.failure,
                    }),
              );
            if (falha !== null) return yield* Effect.fail(falha);
          }).pipe(Effect.result),
        );
        const causas = resultados.flatMap((resultado) =>
          Result.isFailure(resultado) ? [resultado.failure] : [],
        );
        if (causas.length > 0)
          return yield* new FalhaRecuperacaoDeSaidas({ causas });
      });

    const publicarSaidasDoRecebimento = (
      contexto: ContextoBanco,
      eventoId: EventoDominioId,
    ) =>
      publicarSaidasPendentes(
        contexto,
        eq(eventosRecebidos.id, eventoId),
        null,
      );

    const executarPerfilComSaida: BancoComContexto["executarPerfilComSaida"] = (
      contexto,
      consumir,
    ) =>
      Effect.gen(function* () {
        const escopo = JSON.stringify([
          "recomendacao-perfil",
          contexto.empresaId,
          contexto.usuarioId,
        ]);
        const gravado = yield* db.transaction((tx) =>
          executarNivel(tx, contexto, (transacao) =>
            Effect.gen(function* () {
              const saida = yield* consumir(transacao);
              if (saida === null) return null;
              yield* transacao.registrarEvento(saida);
              yield* tx.insert(eventosRecebidos).values({
                id: saida.id,
                tipo: saida.tipo,
                escopo,
                empresaId: contexto.empresaId,
                saidaId: saida.id,
                prazoPublicacaoEm: new Date(
                  (yield* Clock.currentTimeMillis) +
                    LIMITE_PUBLICACAO_PERFIL_MS,
                ).toISOString(),
              });
              return saida.id;
            }),
          ),
        );
        yield* publicarSaidasPendentes(
          contexto,
          eq(eventosRecebidos.escopo, escopo),
          gravado.valor,
        );
      });

    return {
      executar,
      executarRecebimentoComSaida,
      executarPerfilComSaida,
      registrarEmpresasDoRecalculoGlobal,
      publicarSaidasDoRecebimento,
    } satisfies BancoComContexto;
  });
