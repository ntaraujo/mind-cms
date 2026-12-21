import type { ContextoAutenticado } from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import { FalhaProgresso } from "./portas";
import { aulas, matriculas, reflexoes } from "./schema";

export const criarLerProgressoRecomendacao =
  (abrirBanco: Effect.Effect<BancoComContexto>) =>
  (contexto: ContextoAutenticado) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A leitura pertence ao aluno"),
          });
        }
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const inscricoes = yield* tx.consultas
              .select({
                cursoId: matriculas.cursoId,
                em: matriculas.criadaEm,
                concluidaEm: matriculas.concluidaEm,
              })
              .from(matriculas)
              .where(
                and(
                  eq(matriculas.empresaId, contexto.empresaId),
                  eq(matriculas.usuarioId, contexto.usuarioId),
                ),
              );
            const atividades = yield* tx.consultas
              .select({
                aulaId: aulas.aulaId,
                cursoId: aulas.cursoId,
                situacao: aulas.situacao,
                atualizadaEm: aulas.atualizadaEm,
                concluidaEm: aulas.concluidaEm,
              })
              .from(aulas)
              .where(
                and(
                  eq(aulas.empresaId, contexto.empresaId),
                  eq(aulas.usuarioId, contexto.usuarioId),
                ),
              );
            const enviadas = yield* tx.consultas
              .select({ aulaId: reflexoes.aulaId })
              .from(reflexoes)
              .where(
                and(
                  eq(reflexoes.empresaId, contexto.empresaId),
                  eq(reflexoes.usuarioId, contexto.usuarioId),
                ),
              );
            return {
              matriculas: inscricoes.map(({ cursoId, em, concluidaEm }) => ({
                cursoId,
                matriculadoEm: em.toISOString(),
                concluidaEm:
                  concluidaEm === null ? null : concluidaEm.toISOString(),
              })),
              aulas: atividades.map((aula) => ({
                ...aula,
                atualizadaEm: aula.atualizadaEm.toISOString(),
                concluidaEm:
                  aula.concluidaEm === null
                    ? null
                    : aula.concluidaEm.toISOString(),
              })),
              aulasComReflexao: [
                ...new Set(enviadas.map(({ aulaId }) => aulaId)),
              ],
            };
          }),
        );
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );
