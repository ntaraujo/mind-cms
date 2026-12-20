import {
  certificadoIdSchema,
  eventoDominioIdSchema,
  type Certificado,
  type CursoId,
  type CursoPublicadoProgresso,
  type EmpresaId,
  type JornadaId,
  type JornadaPublicadaProgresso,
  type UsuarioId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { TransacaoComContexto } from "../../src/banco/servico";
import { decidirConclusaoCurso, decidirConclusaoJornada } from "./avanco";
import { FalhaProgresso } from "./portas";
import { criarRepositorioProgresso } from "./repositorio";

export interface DependenciasEmissaoProgresso {
  readonly nome: (titular: {
    readonly empresaId: EmpresaId;
    readonly usuarioId: UsuarioId;
  }) => Effect.Effect<string, FalhaProgresso>;
  readonly jornada: (
    titular: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
    jornadaId: JornadaId,
  ) => Effect.Effect<JornadaPublicadaProgresso, FalhaProgresso>;
}

export const criarConclusaoProgresso =
  ({ nome, jornada }: DependenciasEmissaoProgresso) =>
  (
    tx: TransacaoComContexto,
    titular: { readonly empresaId: EmpresaId; readonly usuarioId: UsuarioId },
    curso: CursoPublicadoProgresso,
    agora: Date,
  ) =>
    Effect.gen(function* () {
      const repo = criarRepositorioProgresso(tx, titular);
      const matriculas = yield* repo.listarMatriculas();
      const matricula = matriculas.find((item) => item.cursoId === curso.id);
      if (matricula === undefined) {
        return yield* new FalhaProgresso({
          tipo: "interno",
          causa: new Error("Matrícula ausente durante conclusão"),
        });
      }
      const aulas = yield* repo.listarAulas();
      const decisao = yield* decidirConclusaoCurso(
        matricula.concluidaEm === null ? "ativa" : "concluida",
        curso.aulas.map((aula) => aula.id),
        aulas
          .filter((aula) => aula.situacao === "concluida")
          .map((aula) => aula.aulaId),
      );
      if (decisao.situacao !== "concluida") return [];
      const anteriores = yield* repo.listarCertificados();
      const certificadosEmitidos: Certificado[] = [];
      const emitir = (
        alvo:
          | { readonly tipo: "curso"; readonly cursoId: CursoId }
          | { readonly tipo: "jornada"; readonly jornadaId: JornadaId },
        titulo: string,
      ) =>
        Effect.gen(function* () {
          const pessoa = yield* nome(titular).pipe(
            Effect.timeout("5 seconds"),
            Effect.mapError((causa) =>
              causa instanceof FalhaProgresso
                ? causa
                : new FalhaProgresso({ tipo: "interno", causa }),
            ),
          );
          const id = certificadoIdSchema.parse(crypto.randomUUID());
          const codigoSelo = crypto.randomUUID();
          yield* repo.inserirCertificado({
            id,
            ...titular,
            tipo: alvo.tipo,
            cursoId: alvo.tipo === "curso" ? alvo.cursoId : null,
            jornadaId: alvo.tipo === "jornada" ? alvo.jornadaId : null,
            codigoSelo,
            titulo,
            pessoa,
            emitidoEm: agora,
          });
          yield* tx.registrarEvento({
            id: eventoDominioIdSchema.parse(crypto.randomUUID()),
            tipo: "certificado.emitido",
            versao: 1,
            empresa: titular.empresaId,
            ocorridoEm: agora.toISOString(),
            payload: { usuarioId: titular.usuarioId, certificadoId: id },
          });
          return { ...alvo, id, codigoSelo, emitidoEm: agora.toISOString() };
        });
      if (decisao.concluiu) {
        yield* repo.concluirMatricula(curso.id, agora);
        yield* tx.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "curso.concluido",
          versao: 1,
          empresa: titular.empresaId,
          ocorridoEm: agora.toISOString(),
          payload: {
            matriculaId: matricula.id,
            usuarioId: titular.usuarioId,
            cursoId: curso.id,
            jornadaId: curso.jornadaId,
          },
        });
        certificadosEmitidos.push(
          yield* emitir({ tipo: "curso", cursoId: curso.id }, curso.titulo),
        );
      }
      const publicada = yield* jornada(titular, curso.jornadaId).pipe(
        Effect.timeout("5 seconds"),
        Effect.mapError((causa) =>
          causa instanceof FalhaProgresso
            ? causa
            : new FalhaProgresso({ tipo: "interno", causa }),
        ),
      );
      const cursosConcluidos = matriculas
        .filter(
          (item) => item.concluidaEm !== null || item.cursoId === curso.id,
        )
        .map((item) => item.cursoId);
      const jornadaConcluida = anteriores.some(
        (item) => item.tipo === "jornada" && item.jornadaId === publicada.id,
      );
      if (
        decidirConclusaoJornada(
          publicada.cursos,
          cursosConcluidos,
          jornadaConcluida,
        )
      ) {
        yield* tx.registrarEvento({
          id: eventoDominioIdSchema.parse(crypto.randomUUID()),
          tipo: "trilha.concluida",
          versao: 1,
          empresa: titular.empresaId,
          ocorridoEm: agora.toISOString(),
          payload: { usuarioId: titular.usuarioId, jornadaId: publicada.id },
        });
        certificadosEmitidos.push(
          yield* emitir(
            { tipo: "jornada", jornadaId: publicada.id },
            publicada.titulo,
          ),
        );
      }
      return certificadosEmitidos;
    });
