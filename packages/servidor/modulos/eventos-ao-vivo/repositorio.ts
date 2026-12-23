import {
  eventoAoVivoIdSchema,
  type CursorPagina,
  type CodigoQr,
  type EventoAoVivoId,
  type SessaoId,
  type UsuarioId,
  type EventoAoVivoResumo,
  type IngressoAoVivo,
  type PresencaAoVivo,
  type SessaoAoVivo,
} from "@mind/contrato";
import { and, asc, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type {
  ContextoBanco,
  TransacaoComContexto,
} from "../../src/banco/servico";
import {
  eventosAoVivo,
  ingressosAoVivo,
  inscricoesAoVivo,
  presencasAoVivo,
  sessoesAoVivo,
} from "./schema";

export class AoVivoNaoEncontrado extends Data.TaggedError(
  "AoVivoNaoEncontrado",
)<{
  readonly recurso:
    "empresa" | "evento" | "sessao" | "ingresso" | "presenca" | "gravacao";
}> {}

const obter = <T>(
  linha: T | undefined,
  recurso: AoVivoNaoEncontrado["recurso"],
) =>
  linha === undefined
    ? Effect.fail(new AoVivoNaoEncontrado({ recurso }))
    : Effect.succeed(linha);

export const resumo = ({
  id,
  jornadaId,
  titulo,
  inicio,
  duracaoMinutos,
  modalidade,
  local,
}: typeof eventosAoVivo.$inferSelect): EventoAoVivoResumo => ({
  id,
  jornadaId,
  titulo,
  inicio: inicio.toISOString(),
  duracaoMinutos,
  modalidade,
  local,
});

export const mostrarSessao = ({
  id,
  eventoId,
  titulo,
  inicio,
  fim,
  jornadaId,
  cursoId,
  aulaId,
  modalidade,
  sala,
  gravacaoId,
}: typeof sessoesAoVivo.$inferSelect): SessaoAoVivo => ({
  id,
  eventoId,
  titulo,
  inicio: inicio.toISOString(),
  fim: fim.toISOString(),
  jornadaId,
  cursoId,
  aulaId,
  modalidade,
  sala,
  gravacaoId,
});

export const mostrarPresenca = ({
  sessaoId,
  registradaEm,
  origem,
  duracaoSegundos,
}: typeof presencasAoVivo.$inferSelect): PresencaAoVivo => ({
  sessaoId,
  registradaEm: registradaEm.toISOString(),
  origem,
  duracaoSegundos,
});

export const repositorioAoVivo = (
  tx: TransacaoComContexto,
  { empresaId }: ContextoBanco,
) => {
  const q = tx.consultas;
  const porSessao = (id: SessaoId) =>
    and(eq(sessoesAoVivo.empresaId, empresaId), eq(sessoesAoVivo.id, id));
  const porEvento = (id: EventoAoVivoId) =>
    and(eq(eventosAoVivo.empresaId, empresaId), eq(eventosAoVivo.id, id));
  const credencial = (eventoId: EventoAoVivoId) =>
    and(
      eq(ingressosAoVivo.empresaId, empresaId),
      eq(ingressosAoVivo.eventoId, eventoId),
    );
  const porPresenca = (sessaoId: SessaoId, usuarioId: UsuarioId) =>
    and(
      eq(presencasAoVivo.empresaId, empresaId),
      eq(presencasAoVivo.sessaoId, sessaoId),
      eq(presencasAoVivo.usuarioId, usuarioId),
    );

  const ingresso = ({
    eventoId,
    usuarioId,
  }: Pick<typeof ingressosAoVivo.$inferSelect, "eventoId" | "usuarioId">) =>
    Effect.gen(function* () {
      const [linha] = yield* q
        .select({
          eventoId: ingressosAoVivo.eventoId,
          codigoQr: ingressosAoVivo.codigoQr,
          credenciadoEm: ingressosAoVivo.credenciadoEm,
          confirmadoEm: inscricoesAoVivo.confirmadoEm,
        })
        .from(ingressosAoVivo)
        .innerJoin(
          inscricoesAoVivo,
          and(
            eq(ingressosAoVivo.empresaId, inscricoesAoVivo.empresaId),
            eq(ingressosAoVivo.eventoId, inscricoesAoVivo.eventoId),
            eq(ingressosAoVivo.usuarioId, inscricoesAoVivo.usuarioId),
          ),
        )
        .where(
          and(credencial(eventoId), eq(ingressosAoVivo.usuarioId, usuarioId)),
        );
      const dado = yield* obter(linha, "ingresso");
      return {
        ...dado,
        confirmadoEm: dado.confirmadoEm.toISOString(),
        credenciadoEm:
          dado.credenciadoEm === null ? null : dado.credenciadoEm.toISOString(),
      } satisfies IngressoAoVivo;
    });

  return {
    registrarEvento: tx.registrarEvento,
    agenda: () =>
      q
        .select()
        .from(eventosAoVivo)
        .where(eq(eventosAoVivo.empresaId, empresaId))
        .orderBy(asc(eventosAoVivo.inicio), asc(eventosAoVivo.id)),
    /** Os que ainda não terminaram em `agora`, do mais próximo ao mais distante. */
    naoEncerrados: (agora: Date) =>
      q
        .select()
        .from(eventosAoVivo)
        .where(
          and(
            eq(eventosAoVivo.empresaId, empresaId),
            sql`${eventosAoVivo.inicio} + ${eventosAoVivo.duracaoMinutos} * interval '1 minute' > ${agora.toISOString()}::timestamptz`,
          ),
        )
        .orderBy(asc(eventosAoVivo.inicio), asc(eventosAoVivo.id)),
    /**
     * Os que já terminaram em `agora`, do mais recente ao mais antigo, depois
     * do cursor; `quantos` linhas no máximo.
     */
    encerrados: (agora: Date, cursor: CursorPagina | null, quantos: number) =>
      q
        .select()
        .from(eventosAoVivo)
        .where(
          and(
            eq(eventosAoVivo.empresaId, empresaId),
            sql`${eventosAoVivo.inicio} + ${eventosAoVivo.duracaoMinutos} * interval '1 minute' <= ${agora.toISOString()}::timestamptz`,
            cursor === null
              ? undefined
              : or(
                  lt(eventosAoVivo.inicio, new Date(cursor.instante)),
                  and(
                    eq(eventosAoVivo.inicio, new Date(cursor.instante)),
                    lt(eventosAoVivo.id, eventoAoVivoIdSchema.parse(cursor.id)),
                  ),
                ),
          ),
        )
        .orderBy(desc(eventosAoVivo.inicio), desc(eventosAoVivo.id))
        .limit(quantos),
    referenciasDe: (eventos: readonly EventoAoVivoId[]) =>
      q
        .select({
          eventoId: sessoesAoVivo.eventoId,
          cursoId: sessoesAoVivo.cursoId,
          jornadaId: sessoesAoVivo.jornadaId,
        })
        .from(sessoesAoVivo)
        .where(
          and(
            eq(sessoesAoVivo.empresaId, empresaId),
            inArray(sessoesAoVivo.eventoId, [...eventos]),
          ),
        ),
    referenciasSessoes: () =>
      q
        .select({
          eventoId: sessoesAoVivo.eventoId,
          cursoId: sessoesAoVivo.cursoId,
          jornadaId: sessoesAoVivo.jornadaId,
        })
        .from(sessoesAoVivo)
        .where(eq(sessoesAoVivo.empresaId, empresaId)),
    /** As sessões desses eventos, na mesma ordem que `sessoes` dá a cada um. */
    sessoesDe: (eventos: readonly EventoAoVivoId[]) =>
      q
        .select()
        .from(sessoesAoVivo)
        .where(
          and(
            eq(sessoesAoVivo.empresaId, empresaId),
            inArray(sessoesAoVivo.eventoId, [...eventos]),
          ),
        )
        .orderBy(asc(sessoesAoVivo.inicio), asc(sessoesAoVivo.id)),
    evento: (id: EventoAoVivoId) =>
      q
        .select()
        .from(eventosAoVivo)
        .where(porEvento(id))
        .pipe(Effect.flatMap(([linha]) => obter(linha, "evento"))),
    sessao: (id: SessaoId) =>
      q
        .select()
        .from(sessoesAoVivo)
        .where(porSessao(id))
        .pipe(Effect.flatMap(([linha]) => obter(linha, "sessao"))),
    sessoes: (eventoId: EventoAoVivoId) =>
      q
        .select()
        .from(sessoesAoVivo)
        .where(
          and(
            eq(sessoesAoVivo.empresaId, empresaId),
            eq(sessoesAoVivo.eventoId, eventoId),
          ),
        )
        .orderBy(asc(sessoesAoVivo.inicio), asc(sessoesAoVivo.id)),
    inserirEvento: (dados: typeof eventosAoVivo.$inferInsert) =>
      q.insert(eventosAoVivo).values(dados),
    inserirSessao: (dados: typeof sessoesAoVivo.$inferInsert) =>
      q.insert(sessoesAoVivo).values(dados),
    inscrever: (dados: typeof inscricoesAoVivo.$inferInsert) =>
      q
        .insert(inscricoesAoVivo)
        .values(dados)
        .onConflictDoNothing()
        .returning(),
    emitirIngresso: (dados: typeof ingressosAoVivo.$inferInsert) =>
      q.insert(ingressosAoVivo).values(dados),
    ingresso,
    credenciar: (eventoId: EventoAoVivoId, codigoQr: CodigoQr, agora: Date) =>
      q
        .update(ingressosAoVivo)
        .set({
          credenciadoEm: sql`coalesce(${ingressosAoVivo.credenciadoEm}, ${agora.toISOString()}::timestamptz)`,
        })
        .where(
          and(credencial(eventoId), eq(ingressosAoVivo.codigoQr, codigoQr)),
        )
        .returning({ usuarioId: ingressosAoVivo.usuarioId })
        .pipe(
          Effect.flatMap(([linha]) => obter(linha, "ingresso")),
          Effect.flatMap(({ usuarioId }) => ingresso({ eventoId, usuarioId })),
        ),
    inserirPresenca: (dados: typeof presencasAoVivo.$inferInsert) =>
      q.insert(presencasAoVivo).values(dados).onConflictDoNothing().returning(),
    presenca: (sessaoId: SessaoId, usuarioId: UsuarioId) =>
      q
        .select()
        .from(presencasAoVivo)
        .where(porPresenca(sessaoId, usuarioId))
        .pipe(Effect.flatMap(([linha]) => obter(linha, "presenca"))),
    complementarDuracao: (
      sessaoId: SessaoId,
      usuarioId: UsuarioId,
      duracaoSegundos: number,
    ) =>
      q
        .update(presencasAoVivo)
        .set({ duracaoSegundos })
        .where(
          and(
            porPresenca(sessaoId, usuarioId),
            sql`(${presencasAoVivo.duracaoSegundos} is null or ${presencasAoVivo.duracaoSegundos} < ${duracaoSegundos})`,
          ),
        )
        .returning(),
    anexar: (
      sessaoId: SessaoId,
      arquivoId: NonNullable<(typeof sessoesAoVivo.$inferSelect)["gravacaoId"]>,
    ) =>
      q
        .update(sessoesAoVivo)
        .set({ gravacaoId: arquivoId })
        .where(
          and(
            porSessao(sessaoId),
            sql`${sessoesAoVivo.gravacaoId} is distinct from ${arquivoId}`,
          ),
        )
        .returning(),
  };
};
