import type { EventoDominio } from "@mind/contrato";
import { Data, Effect, Redacted } from "effect";
import { and, eq } from "drizzle-orm";
import { coordenacoes } from "../banco/schema";
import { excluirConversasTitular } from "../../modulos/tutor/repositorio";

import {
  confirmarPublicacaoTutor,
  lerPublicacaoTutor,
  prepararPublicacaoTutor,
  EmbeddingsTutor,
  type LeitorPublicacaoTutor,
} from "../../modulos/tutor/indexador";
import type { criarModelosWorkersAI } from "../../modulos/tutor/modelos";
import type {
  BancoComContexto,
  ContextoExecucaoBanco,
  TransacaoComContexto,
} from "../banco/servico";
import type { ExecutarComoServico } from "./consumidor";

type AutorizacaoTentativa = Parameters<Parameters<ExecutarComoServico>[1]>[0];

export class AutorizacaoIndexacaoTutorInvalida extends Data.TaggedError(
  "AutorizacaoIndexacaoTutorInvalida",
)<{}> {}

export class IndexacaoEmCurso extends Data.TaggedError("IndexacaoEmCurso")<{
  readonly expiraEm: string;
}> {}

export class ReservaIndexacaoVencida extends Data.TaggedError(
  "ReservaIndexacaoVencida",
)<{
  readonly geracao: string;
}> {}

export const encerrarReservaVencida = (
  tx: TransacaoComContexto,
  evento: EventoDominio,
) =>
  Effect.gen(function* () {
    const [reserva] = yield* tx.consultas
      .select({
        geracao: coordenacoes.geracao,
        limiteEm: coordenacoes.limiteEm,
      })
      .from(coordenacoes)
      .where(
        and(
          eq(coordenacoes.tipo, "tutor.indexar"),
          eq(coordenacoes.eventoId, evento.id),
          eq(coordenacoes.estado, "armada"),
        ),
      )
      .for("update");
    if (reserva === undefined) return;
    if (Date.parse(reserva.limiteEm) > Date.now())
      return yield* new IndexacaoEmCurso({ expiraEm: reserva.limiteEm });
    yield* tx.consultas
      .update(coordenacoes)
      .set({ estado: "prazo" })
      .where(eq(coordenacoes.geracao, reserva.geracao));
  });

const autorizar = (
  transacao: TransacaoComContexto,
  evento: EventoDominio,
  autorizacao: AutorizacaoTentativa,
) =>
  Effect.gen(function* () {
    const capacidade = autorizacao.contexto.capacidadeServico;
    const contexto =
      capacidade === null ? null : autorizacao.autenticar(capacidade);
    if (
      contexto === null ||
      capacidade === null ||
      autorizacao.transacaoDaCapacidade(capacidade) !== transacao ||
      contexto.servico !== "tutor" ||
      contexto.fato !== evento ||
      (contexto.fato.tipo !== "aula.publicada" &&
        contexto.fato.tipo !== "documento_apoio.publicado")
    ) {
      return yield* new AutorizacaoIndexacaoTutorInvalida();
    }
    return contexto.fato;
  });

export const criarConsumidorIndexacaoTutor = (
  modelos: ReturnType<typeof criarModelosWorkersAI>,
  criarLeitor: (
    transacao: TransacaoComContexto,
    autorizacao: AutorizacaoTentativa,
  ) => LeitorPublicacaoTutor,
) => ({
  nome: "tutor" as const,
  prepararConsumo: (
    banco: BancoComContexto,
    contexto: ContextoExecucaoBanco,
    evento: EventoDominio,
    vincular: (tx: TransacaoComContexto) => ExecutarComoServico,
  ) =>
    Effect.gen(function* () {
      if (evento.tipo === "privacidade.exclusao_solicitada") {
        return (tx: TransacaoComContexto) =>
          Effect.gen(function* () {
            const geracoes = yield* tx.consultas
              .select({ geracao: coordenacoes.geracao })
              .from(coordenacoes)
              .where(
                and(
                  eq(coordenacoes.tipo, "tutor.expirar"),
                  eq(coordenacoes.empresaId, evento.empresa),
                  eq(coordenacoes.usuarioId, evento.payload.usuarioId),
                  eq(coordenacoes.estado, "armada"),
                ),
              )
              .orderBy(coordenacoes.geracao)
              .for("update");
            for (const { geracao } of geracoes)
              yield* tx.cancelarAgendamento(geracao);
            yield* excluirConversasTitular(tx, evento);
          });
      }
      if (
        evento.tipo !== "aula.publicada" &&
        evento.tipo !== "documento_apoio.publicado"
      )
        return () => Effect.void;
      const limite = Date.now() + 100_000;
      const geracao = crypto.randomUUID();
      const reservada = yield* banco.executar(contexto, (tx) =>
        Effect.gen(function* () {
          if (!(yield* tx.recebimentoPendente(evento, "tutor"))) return false;
          yield* encerrarReservaVencida(tx, evento);
          yield* tx.consultas.insert(coordenacoes).values({
            geracao,
            empresaId: evento.empresa,
            eventoId: evento.id,
            tipo: "tutor.indexar",
            executarEm: new Date().toISOString(),
            limiteEm: new Date(limite).toISOString(),
            estado: "armada",
          });
          return true;
        }),
      );
      if (!reservada) return () => Effect.void;
      const vigente = and(
        eq(coordenacoes.geracao, geracao),
        eq(coordenacoes.estado, "armada"),
      );
      const preparada = yield* Effect.gen(function* () {
        const leitura = yield* banco.executar(contexto, (tx) =>
          vincular(tx)("tutor", (tentativa) =>
            Effect.gen(function* () {
              const fato = yield* autorizar(tx, evento, tentativa);
              return yield* lerPublicacaoTutor(
                tx,
                criarLeitor(tx, tentativa),
                fato,
              );
            }),
          ),
        );
        if (leitura === null) return null;
        if (Date.now() >= limite)
          return yield* new ReservaIndexacaoVencida({ geracao });
        return yield* prepararPublicacaoTutor(leitura).pipe(
          Effect.provideService(EmbeddingsTutor, modelos.embeddings),
        );
      }).pipe(
        Effect.tapError((causa) =>
          banco
            .executar(contexto, (tx) =>
              tx.consultas
                .update(coordenacoes)
                .set({ estado: Date.now() >= limite ? "prazo" : "falhou" })
                .where(vigente),
            )
            .pipe(
              Effect.mapError(
                (registro) =>
                  new AggregateError(
                    [causa, registro],
                    "Falha ao encerrar a preparação do Tutor",
                  ),
              ),
            ),
        ),
      );
      return (
        tx: TransacaoComContexto,
        fato: EventoDominio,
        executar: ExecutarComoServico,
      ) =>
        executar("tutor", (tentativa) =>
          Effect.gen(function* () {
            const [reserva] = yield* tx.consultas
              .update(coordenacoes)
              .set({ estado: "concluida" })
              .where(vigente)
              .returning({ geracao: coordenacoes.geracao });
            if (reserva === undefined || Date.now() >= limite)
              return yield* new ReservaIndexacaoVencida({ geracao });
            if (preparada === null) return;
            const confirmado = yield* autorizar(tx, fato, tentativa);
            if (confirmado !== evento)
              return yield* new AutorizacaoIndexacaoTutorInvalida();
            const falha = yield* confirmarPublicacaoTutor(
              tx,
              criarLeitor(tx, tentativa),
              confirmado,
              preparada,
            );
            if (falha !== null)
              return {
                tipo: "falha_transcricao_tutor" as const,
                falha: Redacted.make(falha),
              };
            return undefined;
          }),
        ).pipe(Effect.timeout(Math.max(0, limite - Date.now())));
    }).pipe(Effect.timeout("100 seconds")),
});
