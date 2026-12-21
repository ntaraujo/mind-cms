import {
  eventoDominioSchema,
  usuarioIdSchema,
  type ErroEventoInvalido,
  type AtorServico,
  type ContextoInicialServico,
  type ContextoServico,
  type EventoDominio,
  type EventoDominioId,
} from "@mind/contrato";
import { Data, Effect, Result } from "effect";
import { eq } from "drizzle-orm";

import { eventosSaida } from "../banco/schema";
import {
  DisputaPreparacaoPublicacao,
  DisputaTentativaPublicacao,
  ServicoBanco,
  TentativaPublicacaoEmCurso,
  type ContextoExecucaoBanco,
  type EventoSaidaInvalido,
  type TransacaoComContexto,
} from "../banco/servico";
import type { DesfechoEvento } from "./publicador";

export class EventoInvalido extends Data.TaggedError("EventoInvalido")<{
  readonly causa: ErroEventoInvalido;
}> {}

export class FatoNaoConfirmado extends Data.TaggedError("FatoNaoConfirmado")<{
  readonly eventoId: EventoDominioId;
}> {}

export class IdentidadeFatoDivergente extends Data.TaggedError(
  "IdentidadeFatoDivergente",
)<{
  readonly eventoId: EventoDominioId;
}> {}

export class FalhaRecebimento<Causa> extends Data.TaggedError(
  "FalhaRecebimento",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Causa;
}> {}

export class FalhaAposCommit<Causa> extends Data.TaggedError(
  "FalhaAposCommit",
)<{
  readonly eventoId: EventoDominioId;
  readonly causa: Causa;
}> {}

export class FalhaLoteRecebimentos<Falha> extends Data.TaggedError(
  "FalhaLoteRecebimentos",
)<{
  readonly falhas: ReadonlyArray<Falha>;
  readonly adiarAte: string | null;
}> {}

export class FalhaPublicacoesRecebimento extends Data.TaggedError(
  "FalhaPublicacoesRecebimento",
)<{
  readonly publicacoes: ReadonlyArray<DesfechoEvento>;
}> {}

export class FalhaReentrega extends Data.TaggedError("FalhaReentrega")<{
  readonly eventoId: EventoDominioId;
  readonly causas: ReadonlyArray<
    | TentativaPublicacaoEmCurso
    | DisputaTentativaPublicacao
    | EventoSaidaInvalido
  >;
}> {}

const usuarioSistema = usuarioIdSchema.parse("sistema");

const congelarFato = (valor: object) => {
  for (const campo of Object.values(valor)) {
    if (typeof campo === "object" && campo !== null) congelarFato(campo);
  }
  Object.freeze(valor);
};

export type ExecutarComoServico = <A, E, R>(
  servico: AtorServico,
  executar: (autorizacao: {
    readonly contexto: ContextoInicialServico;
    readonly autenticar: (capacidade: object) => ContextoServico | null;
  }) => Effect.Effect<A, E, R>,
) => Effect.Effect<A, E, R>;

export const registrarRecebimentos = <E, R, EP, RP>(
  corpos: ReadonlyArray<unknown>,
  consumir: (
    transacao: TransacaoComContexto,
    evento: EventoDominio,
    executarComoServico: ExecutarComoServico,
  ) => Effect.Effect<void, E, R>,
  aposCommit: (evento: EventoDominio) => Effect.Effect<void, EP, RP>,
  reentregaAutorizada: boolean,
) =>
  Effect.gen(function* () {
    const banco = yield* ServicoBanco;
    const resultados = yield* Effect.forEach(corpos, (corpo) =>
      Effect.gen(function* () {
        const resultado = eventoDominioSchema.safeParse(corpo);
        if (!resultado.success) {
          return yield* Effect.fail(
            new EventoInvalido({ causa: resultado.error }),
          );
        }
        const envelope = resultado.data;
        const contexto: ContextoExecucaoBanco =
          envelope.empresa === null
            ? { escopo: "configuracao-global", usuarioId: usuarioSistema }
            : { empresaId: envelope.empresa, usuarioId: usuarioSistema };
        const resultadoBanco = yield* banco
          .executarComDesfechos(contexto, (transacao) =>
            Effect.gen(function* () {
              const [registro] = yield* transacao.consultas
                .select()
                .from(eventosSaida)
                .where(eq(eventosSaida.id, envelope.id));
              if (registro === undefined) {
                return yield* new FatoNaoConfirmado({ eventoId: envelope.id });
              }
              const fato = eventoDominioSchema.safeParse({
                id: registro.id,
                tipo: registro.tipo,
                versao: registro.versao,
                empresa: registro.empresaId,
                ocorridoEm: new Date(registro.ocorridoEm).toISOString(),
                payload: registro.payload,
              });
              if (!fato.success) {
                return yield* new EventoInvalido({ causa: fato.error });
              }
              const evento = fato.data;
              congelarFato(evento);
              if (
                evento.id !== envelope.id ||
                evento.tipo !== envelope.tipo ||
                evento.versao !== envelope.versao ||
                evento.empresa !== envelope.empresa
              ) {
                return yield* new IdentidadeFatoDivergente({
                  eventoId: envelope.id,
                });
              }
              const novo = yield* transacao.registrarRecebimento(evento);
              if (novo) {
                let tentativaAtiva = true;
                const executarComoServico: ExecutarComoServico = (
                  servico,
                  executar,
                ) =>
                  Effect.suspend(() => {
                    let ativa = true;
                    const capacidade = {};
                    return Effect.suspend(() =>
                      executar({
                        contexto: { capacidadeServico: capacidade },
                        autenticar: (apresentada) =>
                          tentativaAtiva && ativa && apresentada === capacidade
                            ? { servico, fato: evento }
                            : null,
                      }),
                    ).pipe(
                      Effect.ensuring(
                        Effect.sync(() => {
                          ativa = false;
                        }),
                      ),
                    );
                  });
                yield* transacao
                  .consumirRecebimento(evento, (transacaoOrigem) =>
                    Effect.suspend(() =>
                      consumir(transacaoOrigem, evento, executarComoServico),
                    ),
                  )
                  .pipe(
                    Effect.ensuring(
                      Effect.sync(() => {
                        tentativaAtiva = false;
                      }),
                    ),
                  );
              }
              const causas =
                !novo && reentregaAutorizada
                  ? yield* transacao.reentregarRecebimento(evento)
                  : [];
              return { evento, causas };
            }),
          )
          .pipe(
            Effect.mapError(
              (causa) => new FalhaRecebimento({ eventoId: envelope.id, causa }),
            ),
          );
        const recebido = resultadoBanco.valor;
        const apos = yield* aposCommit(recebido.evento).pipe(
          Effect.mapError(
            (causa) =>
              new FalhaAposCommit({ eventoId: recebido.evento.id, causa }),
          ),
          Effect.result,
        );
        const falhasAposCommit = Result.isFailure(apos) ? [apos.failure] : [];
        const publicacoesFalhas = resultadoBanco.publicacoes.filter(
          (publicacao) =>
            publicacao.estado !== "ja_aceita" &&
            (publicacao.estado !== "publicado" ||
              Result.isFailure(publicacao.publicacao) ||
              Result.isFailure(publicacao.registro)),
        );
        const falhasReentrega =
          recebido.causas.length > 0
            ? [
                new FalhaReentrega({
                  eventoId: recebido.evento.id,
                  causas: recebido.causas,
                }),
              ]
            : [];
        const falhasPublicacoes =
          publicacoesFalhas.length > 0
            ? [
                new FalhaPublicacoesRecebimento({
                  publicacoes: publicacoesFalhas,
                }),
              ]
            : [];
        const prazosRecebimento = recebido.causas.flatMap((causa) =>
          (causa instanceof TentativaPublicacaoEmCurso ||
            causa instanceof DisputaTentativaPublicacao) &&
          causa.expiraEm !== null
            ? [causa.expiraEm]
            : [],
        );
        const prazosPublicacao = publicacoesFalhas.flatMap((publicacao) => {
          if (publicacao.estado === "ja_aceita") return [];
          if (
            publicacao.estado === "preparacao_falhou" &&
            publicacao.causa.causa instanceof DisputaPreparacaoPublicacao
          ) {
            const disputa = publicacao.causa.causa;
            const observado =
              disputa.estado === "em_curso" ? disputa.expiraEm : null;
            return observado === null ? [] : [observado];
          }
          if (publicacao.estado === "preparacao_falhou") {
            return [publicacao.expiraEm];
          }
          return Result.isFailure(publicacao.registro)
            ? [publicacao.expiraEm]
            : [];
        });
        const adiarAte = [...prazosRecebimento, ...prazosPublicacao].reduce<
          string | null
        >(
          (maior, prazo) =>
            maior === null ||
            new Date(prazo).getTime() > new Date(maior).getTime()
              ? prazo
              : maior,
          null,
        );
        if (falhasReentrega.length > 0 || falhasPublicacoes.length > 0) {
          return yield* new FalhaLoteRecebimentos({
            falhas: [
              ...falhasAposCommit,
              ...falhasReentrega,
              ...falhasPublicacoes,
            ],
            adiarAte,
          });
        }
        if (Result.isFailure(apos)) return yield* apos.failure;
      }).pipe(Effect.result),
    );
    const falhas = resultados.flatMap((resultado) =>
      Result.isFailure(resultado) ? [resultado.failure] : [],
    );
    if (falhas.length > 0) {
      const adiarAte = falhas.reduce<string | null>((maior, falha) => {
        if (
          !(falha instanceof FalhaLoteRecebimentos) ||
          falha.adiarAte === null
        ) {
          return maior;
        }
        if (
          maior === null ||
          new Date(falha.adiarAte).getTime() > new Date(maior).getTime()
        ) {
          return falha.adiarAte;
        }
        return maior;
      }, null);
      return yield* new FalhaLoteRecebimentos({ falhas, adiarAte });
    }
  });
