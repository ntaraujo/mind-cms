import {
  eventoDominioIdSchema,
  type AcaoExpurgoMarcador,
  type ContextoAutenticado,
  type EventoDominio,
  type UsuarioId,
} from "@mind/contrato";
import { and, eq, lt, lte, ne, sql } from "drizzle-orm";
import { Data, Effect } from "effect";

import type { ErroBanco, TransacaoComContexto } from "../../src/banco/servico";
import {
  consentimentos,
  marcadoresExclusao,
  pedidosTitular,
  registrosAuditoria,
} from "./schema";

const janelaExclusaoMs = 30 * 24 * 60 * 60 * 1_000;

// O lock só serializa operações concorrentes deste ator dentro do módulo.
const serializarAtor = (
  transacao: TransacaoComContexto,
  contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) =>
  transacao.consultas.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify([contexto.empresaId, contexto.usuarioId])}, 0))`,
  );

export class TitularRemovido extends Data.TaggedError("TitularRemovido") {}
export class ExpurgoAindaNaoVenceu extends Data.TaggedError(
  "ExpurgoAindaNaoVenceu",
) {}

const existeMarcador = (
  transacao: TransacaoComContexto,
  contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) =>
  Effect.gen(function* () {
    yield* serializarAtor(transacao, contexto);
    const [marcador] = yield* transacao.consultas
      .select({ usuarioId: marcadoresExclusao.usuarioId })
      .from(marcadoresExclusao)
      .where(eq(marcadoresExclusao.usuarioId, contexto.usuarioId));
    return marcador !== undefined;
  });

export const exigirTitularNaoRemovido = (
  transacao: TransacaoComContexto,
  contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
) =>
  Effect.gen(function* () {
    if (yield* existeMarcador(transacao, contexto)) {
      return yield* new TitularRemovido();
    }
  });

export const vincularAtorAuditoria = (
  transacao: TransacaoComContexto,
  contexto: Pick<ContextoAutenticado, "empresaId" | "usuarioId">,
  ocorridoEm: Date,
): Effect.Effect<UsuarioId | null, ErroBanco> =>
  Effect.gen(function* () {
    const removido = yield* existeMarcador(transacao, contexto);
    const foraDaJanela = Date.now() - ocorridoEm.getTime() >= janelaExclusaoMs;
    return removido || foraDaJanela ? null : contexto.usuarioId;
  });

export const excluirTitular = (
  transacao: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "usuario.removido" }>,
) =>
  Effect.gen(function* () {
    const { usuarioId } = evento.payload;
    const contexto = { empresaId: evento.empresa, usuarioId };
    const removidoEm = new Date(evento.ocorridoEm);
    const expurgarEm = new Date(removidoEm.getTime() + janelaExclusaoMs);
    yield* serializarAtor(transacao, contexto);

    const atualizados = yield* transacao.consultas
      .insert(marcadoresExclusao)
      .values({ ...contexto, removidoEm, expurgarEm })
      .onConflictDoUpdate({
        target: [marcadoresExclusao.empresaId, marcadoresExclusao.usuarioId],
        set: { removidoEm, expurgarEm },
        setWhere: lt(marcadoresExclusao.removidoEm, removidoEm),
      })
      .returning({ removidoEm: marcadoresExclusao.removidoEm });

    yield* transacao.consultas
      .delete(consentimentos)
      .where(eq(consentimentos.usuarioId, usuarioId));
    yield* transacao.consultas
      .delete(pedidosTitular)
      .where(
        and(
          eq(pedidosTitular.usuarioId, usuarioId),
          ne(pedidosTitular.tipo, "exclusao"),
        ),
      );
    yield* transacao.consultas
      .update(pedidosTitular)
      .set({
        usuarioId: null,
        remocaoConfirmadaEm: removidoEm,
        aprovadoPor: null,
        tentativaAprovacao: null,
        aprovacaoExpiraEm: null,
      })
      .where(
        and(
          eq(pedidosTitular.usuarioId, usuarioId),
          eq(pedidosTitular.tipo, "exclusao"),
        ),
      );
    yield* transacao.consultas
      .update(pedidosTitular)
      .set({ atendidoPor: null })
      .where(eq(pedidosTitular.atendidoPor, usuarioId));
    yield* transacao.consultas
      .update(pedidosTitular)
      .set({
        aprovadoPor: null,
        tentativaAprovacao: null,
        aprovacaoExpiraEm: null,
      })
      .where(eq(pedidosTitular.aprovadoPor, usuarioId));
    yield* transacao.consultas
      .update(registrosAuditoria)
      .set({ usuarioId: null })
      .where(eq(registrosAuditoria.usuarioId, usuarioId));

    yield* transacao.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      empresa: evento.empresa,
      tipo: "privacidade.exclusao_solicitada",
      versao: 1,
      ocorridoEm: new Date().toISOString(),
      payload: { usuarioId },
    });
    if (atualizados.length === 0) return;
    yield* transacao.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      empresa: evento.empresa,
      tipo: "privacidade.marcador_expurgo_agendado",
      versao: 1,
      ocorridoEm: new Date().toISOString(),
      payload: {
        usuarioId,
        removidoEm: evento.ocorridoEm,
        expurgarEm: expurgarEm.toISOString(),
      },
    });
  });

export const expurgarMarcador = (
  transacao: TransacaoComContexto,
  acao: AcaoExpurgoMarcador,
  expurgarEm: string,
) =>
  Effect.gen(function* () {
    const { empresaId, usuarioId, removidoEm } = acao;
    const agora = new Date();
    if (agora < new Date(expurgarEm)) return yield* new ExpurgoAindaNaoVenceu();
    yield* serializarAtor(transacao, { empresaId, usuarioId });
    yield* transacao.consultas
      .delete(marcadoresExclusao)
      .where(
        and(
          eq(marcadoresExclusao.usuarioId, usuarioId),
          eq(marcadoresExclusao.removidoEm, new Date(removidoEm)),
          lte(marcadoresExclusao.expurgarEm, agora),
        ),
      );
  });
