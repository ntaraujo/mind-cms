import {
  eventoDominioIdSchema,
  matriculaIdSchema,
  type ContextoAutenticado,
  type CursoId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { DependenciasAcoesProgresso } from "./acoes";
import { projetarCurso, type DependenciasLeituraProgresso } from "./leitura";
import { transitarMatricula } from "./maquinas";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";

export const criarMatricular =
  ({
    abrirBanco,
    curso,
    limiteVideo,
  }: Omit<DependenciasLeituraProgresso, "abrirBanco"> &
    Pick<DependenciasAcoesProgresso, "abrirBanco">) =>
  (contexto: ContextoAutenticado, cursoId: CursoId) =>
    Effect.scoped(
      Effect.gen(function* () {
        if (!contexto.papeis.includes("aluno")) {
          return yield* new FalhaProgresso({
            tipo: "sem_permissao",
            causa: new Error("A matrícula pertence ao aluno"),
          });
        }
        const publicado = yield* curso(contexto, cursoId).pipe(
          Effect.timeout("5 seconds"),
        );
        const limite = yield* limiteVideo(contexto).pipe(
          Effect.timeout("5 seconds"),
        );
        const banco = yield* abrirBanco.pipe(Effect.timeout("5 seconds"));
        return yield* banco.serializable.executar(contexto, (transacao) =>
          Effect.gen(function* () {
            const repo = criarRepositorioProgresso(transacao, contexto);
            const matriculas = yield* repo.listarMatriculas();
            let matricula = matriculas.find((item) => item.cursoId === cursoId);
            if (matricula === undefined) {
              const situacao = yield* transitarMatricula("nao_matriculada", {
                type: "MATRICULAR",
              });
              if (situacao !== "ativa") {
                return yield* new FalhaProgresso({
                  tipo: "interno",
                  causa: new Error("Transição de matrícula inválida"),
                });
              }
              const agora = new Date();
              matricula = {
                id: matriculaIdSchema.parse(crypto.randomUUID()),
                empresaId: contexto.empresaId,
                usuarioId: contexto.usuarioId,
                cursoId,
                jornadaId: publicado.jornadaId,
                criadaEm: agora,
                concluidaEm: null,
              };
              yield* repo.inserirMatricula(matricula);
              yield* transacao.registrarEvento({
                id: eventoDominioIdSchema.parse(crypto.randomUUID()),
                tipo: "matricula.criada",
                versao: 1,
                empresa: contexto.empresaId,
                ocorridoEm: agora.toISOString(),
                payload: {
                  matriculaId: matricula.id,
                  usuarioId: contexto.usuarioId,
                  cursoId,
                  jornadaId: publicado.jornadaId,
                },
              });
            }
            const registros = (yield* repo.listarAulas()).filter(
              (registro) => registro.cursoId === cursoId,
            );
            return projetarCurso(publicado, matricula, registros, limite);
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
