import {
  eventoDominioIdSchema,
  type EmpresaId,
  type EventoDominio,
  type PerfilAluno,
  type RecomendacaoCalculada,
  type UsuarioId,
} from "@mind/contrato";
import { and, asc, eq } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import {
  recomendacaoPerfis,
  recomendacaoRegras,
  recomendacaoSinais,
  recomendacoesCalculadas,
} from "./schema";

export interface AlvoRecomendacao {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
}

export const lerRegras = (tx: TransacaoComContexto, empresaId: EmpresaId) =>
  tx.consultas
    .select({ regra: recomendacaoRegras.regra })
    .from(recomendacaoRegras)
    .where(eq(recomendacaoRegras.empresaId, empresaId))
    .orderBy(asc(recomendacaoRegras.ordem), asc(recomendacaoRegras.id))
    .pipe(Effect.map((linhas) => linhas.map(({ regra }) => regra)));

export const lerSinais = (tx: TransacaoComContexto, alvo: AlvoRecomendacao) =>
  tx.consultas
    .select()
    .from(recomendacaoSinais)
    .where(
      and(
        eq(recomendacaoSinais.empresaId, alvo.empresaId),
        eq(recomendacaoSinais.usuarioId, alvo.usuarioId),
      ),
    );

export const lerPerfil = (tx: TransacaoComContexto, alvo: AlvoRecomendacao) =>
  tx.consultas
    .select({ perfil: recomendacaoPerfis.perfil })
    .from(recomendacaoPerfis)
    .where(
      and(
        eq(recomendacaoPerfis.empresaId, alvo.empresaId),
        eq(recomendacaoPerfis.usuarioId, alvo.usuarioId),
      ),
    )
    .pipe(
      Effect.map((linhas) => {
        const [linha] = linhas;
        return linha === undefined ? null : linha.perfil;
      }),
    );

export const lerRevisaoPerfil = (
  tx: TransacaoComContexto,
  alvo: AlvoRecomendacao,
) =>
  tx.consultas
    .select({ respondidoEm: recomendacaoPerfis.respondidoEm })
    .from(recomendacaoPerfis)
    .where(
      and(
        eq(recomendacaoPerfis.empresaId, alvo.empresaId),
        eq(recomendacaoPerfis.usuarioId, alvo.usuarioId),
      ),
    )
    .pipe(
      Effect.map(([linha]) =>
        linha === undefined ? null : linha.respondidoEm,
      ),
    );

export const lerRevisaoPrioridade = (
  tx: TransacaoComContexto,
  alvo: AlvoRecomendacao,
) =>
  tx.consultas
    .select({ calculadaEm: recomendacoesCalculadas.calculadaEm })
    .from(recomendacoesCalculadas)
    .where(
      and(
        eq(recomendacoesCalculadas.empresaId, alvo.empresaId),
        eq(recomendacoesCalculadas.usuarioId, alvo.usuarioId),
      ),
    )
    .pipe(
      Effect.map(([linha]) => (linha === undefined ? null : linha.calculadaEm)),
    );

export const proximaRevisao = (anterior: string | null, agora: string) =>
  anterior === null || Date.parse(agora) > Date.parse(anterior)
    ? agora
    : new Date(Date.parse(anterior) + 1).toISOString();

export const gravarPerfil = (
  tx: TransacaoComContexto,
  alvo: AlvoRecomendacao,
  perfil: PerfilAluno,
  respondidoEm: string,
) =>
  tx.consultas
    .insert(recomendacaoPerfis)
    .values({ ...alvo, perfil, respondidoEm })
    .onConflictDoUpdate({
      target: [recomendacaoPerfis.empresaId, recomendacaoPerfis.usuarioId],
      set: { perfil, respondidoEm },
    })
    .pipe(Effect.asVoid);

export const gravarSinal = (
  tx: TransacaoComContexto,
  evento: Extract<EventoDominio, { tipo: "sinal.recebido" }>,
) =>
  tx.consultas
    .insert(recomendacaoSinais)
    .values({
      id: evento.id,
      empresaId: evento.empresa,
      usuarioId: evento.payload.usuarioId,
      ocorridoEm: evento.ocorridoEm,
      validoAte: evento.payload.validoAte,
      payload: evento.payload,
    })
    .onConflictDoNothing()
    .pipe(Effect.asVoid);

export const bloquearPrioridade = (
  tx: TransacaoComContexto,
  alvo: AlvoRecomendacao,
  calculadaEm: string,
) =>
  Effect.gen(function* () {
    const inseridas = yield* tx.consultas
      .insert(recomendacoesCalculadas)
      .values({ ...alvo, decisao: null, calculadaEm })
      .onConflictDoNothing({
        target: [
          recomendacoesCalculadas.empresaId,
          recomendacoesCalculadas.usuarioId,
        ],
      })
      .returning({ usuarioId: recomendacoesCalculadas.usuarioId });
    const [anterior] = yield* tx.consultas
      .select({
        decisao: recomendacoesCalculadas.decisao,
        calculadaEm: recomendacoesCalculadas.calculadaEm,
      })
      .from(recomendacoesCalculadas)
      .where(
        and(
          eq(recomendacoesCalculadas.empresaId, alvo.empresaId),
          eq(recomendacoesCalculadas.usuarioId, alvo.usuarioId),
        ),
      )
      .for("update");
    if (anterior === undefined)
      return yield* Effect.fail(
        new Error("Prioridade indisponível após bloqueio transacional"),
      );
    return {
      decisao: anterior.decisao,
      revisao: inseridas.length === 1 ? null : anterior.calculadaEm,
    };
  });

export const registrarPrioridade = (
  tx: TransacaoComContexto,
  alvo: AlvoRecomendacao,
  anterior: Effect.Success<ReturnType<typeof bloquearPrioridade>>,
  decisao: RecomendacaoCalculada | null,
  calculadaEm: string,
) =>
  Effect.gen(function* () {
    yield* tx.consultas
      .update(recomendacoesCalculadas)
      .set({
        decisao,
        calculadaEm: proximaRevisao(anterior.revisao, calculadaEm),
      })
      .where(
        and(
          eq(recomendacoesCalculadas.empresaId, alvo.empresaId),
          eq(recomendacoesCalculadas.usuarioId, alvo.usuarioId),
        ),
      );
    if (
      decisao === null ||
      (anterior.decisao !== null &&
        anterior.decisao.cursoId === decisao.cursoId &&
        anterior.decisao.jornadaId === decisao.jornadaId &&
        anterior.decisao.origem.textoVisivel === decisao.origem.textoVisivel)
    )
      return null;
    const evento = {
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      tipo: "prioridade.definida",
      versao: 1,
      empresa: alvo.empresaId,
      ocorridoEm: calculadaEm,
      payload: {
        usuarioId: alvo.usuarioId,
        cursoId: decisao.cursoId,
        jornadaId: decisao.jornadaId,
        textoVisivel: decisao.origem.textoVisivel,
      },
    } satisfies EventoDominio;
    yield* tx.registrarEvento(evento);
    return evento;
  });
