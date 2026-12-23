import { type ContextoAutenticado, type UsuarioId } from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import {
  auditarNegativaProgresso,
  registrarLeituraProgresso,
} from "./auditoria";
import type { DependenciasLeituraProgresso } from "./leitura";
import { FalhaProgresso } from "./portas";
import { aulas, matriculas } from "./schema";

export interface DependenciasAdministracaoProgresso {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly verificarVinculo: (
    contexto: ContextoAutenticado,
    alvo: UsuarioId,
  ) => Effect.Effect<boolean, FalhaProgresso>;
  readonly cursos: DependenciasLeituraProgresso["cursos"];
}

export const criarLerProgressoAdmin =
  ({
    abrirBanco,
    verificarVinculo,
    cursos: lerCursos,
  }: DependenciasAdministracaoProgresso) =>
  (contexto: ContextoAutenticado, usuarioId: UsuarioId) =>
    Effect.scoped(
      Effect.gen(function* () {
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        const admin = contexto.papeis.includes("admin");
        const vinculo = admin
          ? yield* verificarVinculo(contexto, usuarioId).pipe(
              Effect.timeout("5 seconds"),
            )
          : false;
        const negacao = !admin
          ? new FalhaProgresso({
              tipo: "sem_permissao",
              causa: new Error("A leitura exige papel administrativo"),
            })
          : !vinculo
            ? new FalhaProgresso({
                tipo: "nao_encontrado",
                causa: new Error("Aluno não pertence à empresa"),
              })
            : null;
        if (negacao !== null) {
          return yield* auditarNegativaProgresso(
            banco,
            contexto,
            "doAluno",
            negacao,
          );
        }
        const resultado = yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            // O registro entra antes do escopo administrativo da leitura.
            yield* registrarLeituraProgresso(tx, contexto, "doAluno");
            const escopo = `progresso-admin:${usuarioId}`;
            yield* tx.consultas.execute(
              sql`select set_config('app.escopo', ${escopo}, true)`,
            );
            const inscricoes = yield* tx.consultas
              .select({
                cursoId: matriculas.cursoId,
                criadaEm: matriculas.criadaEm,
                concluidaEm: matriculas.concluidaEm,
              })
              .from(matriculas)
              .where(
                and(
                  eq(matriculas.empresaId, contexto.empresaId),
                  eq(matriculas.usuarioId, usuarioId),
                ),
              );
            const registros = yield* tx.consultas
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
                  eq(aulas.usuarioId, usuarioId),
                ),
              );
            // Os cursos das matrículas numa leitura só do Conteúdo.
            const publicados = yield* lerCursos(
              contexto,
              inscricoes.map(({ cursoId }) => cursoId),
            ).pipe(Effect.timeout("5 seconds"));
            const cursos = yield* Effect.forEach(inscricoes, (matricula) =>
              Effect.gen(function* () {
                const publicado = publicados.find(
                  ({ id }) => id === matricula.cursoId,
                );
                if (publicado === undefined) {
                  return yield* new FalhaProgresso({
                    tipo: "nao_encontrado",
                    causa: new Error("Curso publicado da matrícula ausente"),
                  });
                }
                const atividades = registros.filter(
                  (item) =>
                    item.cursoId === matricula.cursoId &&
                    publicado.aulas.some((aula) => aula.id === item.aulaId),
                );
                const ultima = atividades.reduce(
                  (atual, item) =>
                    item.atualizadaEm > atual ? item.atualizadaEm : atual,
                  matricula.criadaEm,
                );
                return {
                  cursoId: matricula.cursoId,
                  matriculadoEm: matricula.criadaEm.toISOString(),
                  concluidaEm:
                    matricula.concluidaEm === null
                      ? null
                      : matricula.concluidaEm.toISOString(),
                  aulasConcluidas: atividades.filter(
                    (item) => item.situacao === "concluida",
                  ).length,
                  totalAulas: publicado.aulas.length,
                  ultimaAtividadeEm: ultima.toISOString(),
                };
              }),
            );
            return { cursos, registros };
          }),
        );
        return {
          usuarioId,
          cursos: resultado.cursos,
          aulas: resultado.registros.map((aula) => ({
            ...aula,
            atualizadaEm: aula.atualizadaEm.toISOString(),
            concluidaEm:
              aula.concluidaEm === null ? null : aula.concluidaEm.toISOString(),
          })),
        };
      }).pipe(
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      ),
    );
