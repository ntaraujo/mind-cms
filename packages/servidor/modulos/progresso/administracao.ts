import {
  eventoDominioIdSchema,
  type ContextoAutenticado,
  type UsuarioId,
} from "@mind/contrato";
import { and, eq, sql } from "drizzle-orm";
import { Effect } from "effect";

import type { BancoComContexto } from "../../src/banco/servico";
import type { DependenciasLeituraProgresso } from "./leitura";
import { FalhaProgresso } from "./portas";
import { aulas, matriculas } from "./schema";

export interface DependenciasAdministracaoProgresso {
  readonly abrirBanco: Effect.Effect<BancoComContexto>;
  readonly verificarVinculo: (
    contexto: ContextoAutenticado,
    alvo: UsuarioId,
  ) => Effect.Effect<boolean, FalhaProgresso>;
  readonly curso: DependenciasLeituraProgresso["curso"];
}

export const criarLerProgressoAdmin =
  ({
    abrirBanco,
    verificarVinculo,
    curso,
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
        const resultado = yield* banco.executar(contexto, (tx) =>
          Effect.gen(function* () {
            const permitido = admin && vinculo;
            yield* tx.registrarEvento({
              id: eventoDominioIdSchema.parse(crypto.randomUUID()),
              tipo: "auditoria.registro_solicitado",
              versao: 1,
              empresa: contexto.empresaId,
              ocorridoEm: new Date().toISOString(),
              payload: {
                usuarioId: contexto.usuarioId,
                acao: permitido ? "leitura_sensivel" : "acesso_negado",
                recurso: "progresso.doAluno",
              },
            });
            if (!admin) {
              return { tipo: "sem_permissao" } satisfies {
                tipo: "sem_permissao";
              };
            }
            if (!vinculo) {
              return { tipo: "sem_vinculo" } satisfies {
                tipo: "sem_vinculo";
              };
            }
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
            const cursos = yield* Effect.forEach(inscricoes, (matricula) =>
              Effect.gen(function* () {
                const publicado = yield* curso(
                  contexto,
                  matricula.cursoId,
                ).pipe(Effect.timeout("5 seconds"));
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
            return { tipo: "permitido", cursos, registros } satisfies {
              tipo: "permitido";
              cursos: typeof cursos;
              registros: typeof registros;
            };
          }),
        );
        if (resultado.tipo === "sem_permissao") {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A leitura exige papel administrativo"),
          });
        }
        if (resultado.tipo === "sem_vinculo") {
          return yield* new FalhaProgresso({
            tipo: "nao_encontrado",
            causa: new Error("Aluno não pertence à empresa"),
          });
        }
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
