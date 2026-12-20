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

export type RecorteAluno = {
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

const chaveDaProjecao = ({ empresaId, usuarioId }: RecorteAluno) =>
  and(
    eq(recomendacoesCalculadas.empresaId, empresaId),
    eq(recomendacoesCalculadas.usuarioId, usuarioId),
  );

/** A linha neutra também é checkpoint: concorrentes nunca recalculam sem trava. */
export const bloquearPrioridade = (
  tx: TransacaoComContexto,
  recorte: RecorteAluno,
  agora: string,
) =>
  Effect.gen(function* () {
    yield* tx.consultas
      .insert(recomendacoesCalculadas)
      .values({ ...recorte, calculadaEm: agora, decisao: null })
      .onConflictDoNothing({
        target: [
          recomendacoesCalculadas.empresaId,
          recomendacoesCalculadas.usuarioId,
        ],
      });
    const [anterior] = yield* tx.consultas
      .select({ decisao: recomendacoesCalculadas.decisao })
      .from(recomendacoesCalculadas)
      .where(chaveDaProjecao(recorte))
      .for("update");
    if (anterior === undefined)
      return yield* Effect.fail(
        new Error(
          "Não foi possível bloquear a prioridade no recorte da empresa e do aluno",
        ),
      );
    return anterior.decisao;
  });

/** Deve ser chamado com a linha bloqueada na mesma transação. */
export const registrarPrioridade = (
  tx: TransacaoComContexto,
  recorte: RecorteAluno,
  agora: string,
  anterior: RecomendacaoCalculada | null,
  decisao: RecomendacaoCalculada | null,
) =>
  Effect.gen(function* () {
    const { empresaId, usuarioId } = recorte;
    yield* tx.consultas
      .update(recomendacoesCalculadas)
      .set({ decisao, calculadaEm: agora, invalidadaEm: null })
      .where(chaveDaProjecao(recorte));

    if (decisao === null) return null;
    const {
      cursoId,
      jornadaId,
      origem: { textoVisivel },
    } = decisao;
    if (
      anterior !== null &&
      anterior.cursoId === cursoId &&
      anterior.jornadaId === jornadaId &&
      anterior.origem.textoVisivel === textoVisivel
    )
      return null;

    return {
      id: eventoDominioIdSchema.parse(crypto.randomUUID()),
      tipo: "prioridade.definida",
      versao: 1,
      empresa: empresaId,
      ocorridoEm: agora,
      payload: { usuarioId, cursoId, jornadaId, textoVisivel },
    } satisfies EventoDominio;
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
