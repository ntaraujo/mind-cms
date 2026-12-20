import {
  eventoDominioIdSchema,
  type AlunoPertenceAMinhaEmpresaCliente,
  type ContextoAutenticado,
  type EventoDominio,
  type ProgressoDoAluno,
  type UsuarioId,
} from "@mind/contrato";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";

import {
  AcessoProgressoAdminNegado,
  ServicoBanco,
} from "../../src/banco/servico";
import { matriculas, progressoAulas } from "./banco";
import {
  FalhaDependenciaProgresso,
  ProgressoNaoEncontrado,
  type DependenciasProgresso,
} from "./dependencias";

const eventoAuditoria = (
  ator: ContextoAutenticado,
  acao: "acesso_negado" | "leitura_sensivel",
  agora: number,
): Extract<EventoDominio, { tipo: "auditoria.registro_solicitado" }> => ({
  id: eventoDominioIdSchema.parse(crypto.randomUUID()),
  tipo: "auditoria.registro_solicitado",
  empresa: ator.empresaId,
  ocorridoEm: new Date(agora).toISOString(),
  versao: 1,
  payload: {
    usuarioId: ator.usuarioId,
    acao,
    recurso: "progresso.doAluno",
  },
});

export const criarLeitorProgressoAdmin =
  (
    alunoPertenceAMinhaEmpresa: AlunoPertenceAMinhaEmpresaCliente,
    listarCursos: DependenciasProgresso["cursos"],
  ) =>
  (ator: ContextoAutenticado, alunoId: UsuarioId) =>
    Effect.gen(function* () {
      const banco = yield* ServicoBanco;
      const negar = () =>
        banco.executar(ator, ({ registrarEvento }) =>
          Clock.currentTimeMillis.pipe(
            Effect.flatMap((agora) =>
              registrarEvento(eventoAuditoria(ator, "acesso_negado", agora)),
            ),
          ),
        );
      if (!ator.papeis.includes("admin")) {
        yield* negar();
        return yield* new AcessoProgressoAdminNegado();
      }
      const pertence = yield* Effect.tryPromise({
        try: (signal) =>
          alunoPertenceAMinhaEmpresa({ usuarioId: alunoId }, { signal }),
        catch: (causa) =>
          new FalhaDependenciaProgresso({
            operacao: "verificar se o aluno pertence à empresa da sessão",
            causa:
              causa instanceof Error
                ? causa
                : new Error("Falha da porta de Identidade", { cause: causa }),
          }),
      }).pipe(Effect.timeout("5 seconds"));
      if (!pertence) {
        yield* negar();
        return yield* new ProgressoNaoEncontrado({ recurso: "aluno" });
      }

      const catalogo = yield* listarCursos(ator).pipe(
        Effect.timeout("5 seconds"),
      );
      return yield* banco.lerProgressoAdministrativo(
        ator,
        alunoId,
        ({ consultas, registrarAuditoria }) =>
          Effect.gen(function* () {
            const inscricoes = yield* consultas
              .select({
                cursoId: matriculas.cursoId,
                matriculadoEm: matriculas.criadaEm,
              })
              .from(matriculas)
              .where(
                and(
                  eq(matriculas.empresaId, ator.empresaId),
                  eq(matriculas.usuarioId, alunoId),
                ),
              );

            const registros =
              inscricoes.length === 0
                ? []
                : yield* consultas
                    .select({
                      aulaId: progressoAulas.aulaId,
                      situacao: progressoAulas.situacao,
                      atualizadaEm: progressoAulas.atualizadaEm,
                    })
                    .from(progressoAulas)
                    .where(
                      and(
                        eq(progressoAulas.empresaId, ator.empresaId),
                        eq(progressoAulas.usuarioId, alunoId),
                      ),
                    );

            const porCurso = new Map(
              inscricoes.map((inscricao) => [inscricao.cursoId, inscricao]),
            );
            const porAula = new Map(
              registros.map((registro) => [registro.aulaId, registro]),
            );
            const cursos = catalogo.flatMap((curso) => {
              const inscricao = porCurso.get(curso.id);
              if (inscricao === undefined) return [];
              let aulasConcluidas = 0;
              let ultima: Date | null = null;
              for (const aula of curso.aulas) {
                const registro = porAula.get(aula.id);
                if (registro === undefined) continue;
                if (registro.situacao === "concluida") aulasConcluidas += 1;
                if (ultima === null || registro.atualizadaEm > ultima) {
                  ultima = registro.atualizadaEm;
                }
              }
              return [
                {
                  cursoId: curso.id,
                  matriculadoEm: inscricao.matriculadoEm.toISOString(),
                  aulasConcluidas,
                  totalAulas: curso.aulas.length,
                  ultimaAtividadeEm:
                    ultima === null ? null : ultima.toISOString(),
                },
              ];
            });

            const agora = yield* Clock.currentTimeMillis;
            yield* registrarAuditoria(
              eventoAuditoria(ator, "leitura_sensivel", agora),
            );
            return { usuarioId: alunoId, cursos } satisfies ProgressoDoAluno;
          }),
      );
    });
