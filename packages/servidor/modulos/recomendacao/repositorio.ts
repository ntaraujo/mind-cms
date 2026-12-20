import {
  eventoDominioIdSchema,
  type EmpresaId,
  type EventoDominio,
  type PerfilAluno,
  type RecomendacaoCalculada,
  type UsuarioId,
} from "@mind/contrato";
import { and, asc, eq, isNotNull, ne } from "drizzle-orm";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import {
  recomendacaoPerfis,
  recomendacaoRegras,
  recomendacaoSinais,
  recomendacoesCalculadas,
} from "./schema";

export type EventoSinal = Extract<EventoDominio, { tipo: "sinal.recebido" }>;

/** Com o recibo comum na mesma transação; a chave protege o fato por si. */
export const gravarSinal = (tx: TransacaoComContexto, evento: EventoSinal) =>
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
    .onConflictDoNothing({ target: recomendacaoSinais.id })
    .pipe(Effect.asVoid);

type RecorteAluno = {
  readonly empresaId: EmpresaId;
  readonly usuarioId: UsuarioId;
};

export const lerDadosRecomendacao = (
  tx: TransacaoComContexto,
  { empresaId, usuarioId }: RecorteAluno,
) =>
  Effect.gen(function* () {
    const sinais = yield* tx.consultas
      .select({
        id: recomendacaoSinais.id,
        ocorridoEm: recomendacaoSinais.ocorridoEm,
        payload: recomendacaoSinais.payload,
      })
      .from(recomendacaoSinais)
      .where(
        and(
          eq(recomendacaoSinais.empresaId, empresaId),
          eq(recomendacaoSinais.usuarioId, usuarioId),
        ),
      );
    const regras = yield* tx.consultas
      .select({ regra: recomendacaoRegras.regra })
      .from(recomendacaoRegras)
      .where(eq(recomendacaoRegras.empresaId, empresaId))
      .orderBy(asc(recomendacaoRegras.ordem), asc(recomendacaoRegras.id));
    return { sinais, regras: regras.map(({ regra }) => regra) };
  });

/** Persistência e evento compartilham commit; escritas concorrentes iguais não repetem saída. */
export const registrarPrioridade = (
  tx: TransacaoComContexto,
  { empresaId, usuarioId }: RecorteAluno,
  agora: string,
  decisao: RecomendacaoCalculada | null,
) =>
  Effect.gen(function* () {
    if (decisao === null) {
      yield* tx.consultas
        .delete(recomendacoesCalculadas)
        .where(
          and(
            eq(recomendacoesCalculadas.empresaId, empresaId),
            eq(recomendacoesCalculadas.usuarioId, usuarioId),
          ),
        );
      return;
    }
    const alteradas = yield* tx.consultas
      .insert(recomendacoesCalculadas)
      .values({ empresaId, usuarioId, calculadaEm: agora, decisao })
      .onConflictDoUpdate({
        target: [
          recomendacoesCalculadas.empresaId,
          recomendacoesCalculadas.usuarioId,
        ],
        set: { decisao, calculadaEm: agora, invalidadaEm: null },
        setWhere: ne(recomendacoesCalculadas.decisao, decisao),
      })
      .returning({ usuarioId: recomendacoesCalculadas.usuarioId });
    if (alteradas.length === 0) {
      yield* tx.consultas
        .update(recomendacoesCalculadas)
        .set({ invalidadaEm: null, calculadaEm: agora })
        .where(
          and(
            eq(recomendacoesCalculadas.empresaId, empresaId),
            eq(recomendacoesCalculadas.usuarioId, usuarioId),
            isNotNull(recomendacoesCalculadas.invalidadaEm),
          ),
        );
      return;
    }

    yield* tx.registrarEvento({
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      tipo: "prioridade.definida",
      versao: 1,
      empresa: empresaId,
      ocorridoEm: agora,
      payload: {
        usuarioId,
        cursoId: decisao.cursoId,
        jornadaId: decisao.jornadaId,
        textoVisivel: decisao.origem.textoVisivel,
      },
    });
  });

export const lerPerfil = (
  tx: TransacaoComContexto,
  { empresaId, usuarioId }: RecorteAluno,
) =>
  Effect.gen(function* () {
    const [linha] = yield* tx.consultas
      .select({ perfil: recomendacaoPerfis.perfil })
      .from(recomendacaoPerfis)
      .where(
        and(
          eq(recomendacaoPerfis.empresaId, empresaId),
          eq(recomendacaoPerfis.usuarioId, usuarioId),
        ),
      );
    return linha === undefined ? null : linha.perfil;
  });

export const gravarPerfil = (
  tx: TransacaoComContexto,
  { empresaId, usuarioId }: RecorteAluno,
  respondidoEm: string,
  perfil: PerfilAluno,
) =>
  tx.consultas
    .insert(recomendacaoPerfis)
    .values({ empresaId, usuarioId, respondidoEm, perfil })
    .onConflictDoUpdate({
      target: [recomendacaoPerfis.empresaId, recomendacaoPerfis.usuarioId],
      set: { respondidoEm, perfil },
    })
    .pipe(Effect.asVoid);
