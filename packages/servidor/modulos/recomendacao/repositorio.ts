import type {
  EmpresaId,
  EventoDominio,
  PerfilAluno,
  TrilhaSugerida,
  UsuarioId,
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

export const gravarDecisao = (
  tx: TransacaoComContexto,
  alvo: AlvoRecomendacao,
  decisao: TrilhaSugerida | null,
  calculadaEm: string,
) =>
  tx.consultas
    .insert(recomendacoesCalculadas)
    .values({ ...alvo, decisao, calculadaEm })
    .onConflictDoUpdate({
      target: [
        recomendacoesCalculadas.empresaId,
        recomendacoesCalculadas.usuarioId,
      ],
      set: { decisao, calculadaEm },
    })
    .pipe(Effect.asVoid);
