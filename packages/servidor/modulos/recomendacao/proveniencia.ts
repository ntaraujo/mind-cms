import {
  eventoDominioIdSchema,
  type ContextoAutenticado,
  type CursoId,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Data, Effect } from "effect";

import type {
  BancoComContexto,
  TransacaoComContexto,
} from "../../src/banco/servico";
import { recomendacaoSinais, recomendacoesCalculadas } from "./schema";

export class AcessoProvenienciaNegado extends Data.TaggedError(
  "AcessoProvenienciaNegado",
) {}

export class SinalDaProvenienciaAusente extends Data.TaggedError(
  "SinalDaProvenienciaAusente",
) {}

const auditar = (
  tx: TransacaoComContexto,
  contexto: ContextoAutenticado,
  acao: "leitura_sensivel" | "acesso_negado",
) =>
  tx.registrarEvento({
    id: eventoDominioIdSchema.parse(crypto.randomUUID()),
    tipo: "auditoria.registro_solicitado",
    versao: 1,
    empresa: contexto.empresaId,
    ocorridoEm: new Date().toISOString(),
    payload: {
      usuarioId: contexto.usuarioId,
      acao,
      recurso: "recomendacao.proveniencia",
    },
  });

export const consultarProvenienciaPersistidaDoTitular = (
  banco: BancoComContexto,
  contexto: ContextoAutenticado,
  cursoId: CursoId,
) =>
  Effect.gen(function* () {
    const permitido = contexto.papeis.includes("aluno");
    yield* banco.executar(contexto, (tx) =>
      auditar(tx, contexto, permitido ? "leitura_sensivel" : "acesso_negado"),
    );
    if (!permitido) return yield* new AcessoProvenienciaNegado();
    return yield* banco.executar(contexto, (tx) =>
      Effect.gen(function* () {
        const [linha] = yield* tx.consultas
          .select({
            decisao: recomendacoesCalculadas.decisao,
            calculadaEm: recomendacoesCalculadas.calculadaEm,
          })
          .from(recomendacoesCalculadas)
          .where(
            and(
              eq(recomendacoesCalculadas.empresaId, contexto.empresaId),
              eq(recomendacoesCalculadas.usuarioId, contexto.usuarioId),
            ),
          );
        if (linha === undefined || linha.decisao === null) return null;
        const item = linha.decisao.proveniencias.find(
          (entrada) => entrada.cursoId === cursoId,
        );
        if (item === undefined) return null;
        if (item.proveniencia.tipo !== "sinal")
          return {
            calculadaEm: linha.calculadaEm,
            proveniencia: item.proveniencia,
          };
        const [sinal] = yield* tx.consultas
          .select({ payload: recomendacaoSinais.payload })
          .from(recomendacaoSinais)
          .where(
            and(
              eq(recomendacaoSinais.id, item.proveniencia.sinalId),
              eq(recomendacaoSinais.empresaId, contexto.empresaId),
              eq(recomendacaoSinais.usuarioId, contexto.usuarioId),
            ),
          );
        if (sinal === undefined) return yield* new SinalDaProvenienciaAusente();
        return {
          calculadaEm: linha.calculadaEm,
          proveniencia: {
            ...item.proveniencia,
            origem: sinal.payload.origem,
          },
        };
      }),
    );
  });
