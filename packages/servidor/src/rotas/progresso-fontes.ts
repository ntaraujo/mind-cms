import type { ClienteContrato, FiltroCurso } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { DependenciasComposicaoProgresso } from "../../modulos/progresso/composicao";
import { FalhaProgresso } from "../../modulos/progresso/portas";

export const criarFontesProgresso = (
  conteudo: Pick<ClienteContrato["conteudo"], "curso" | "cursosParaProgresso">,
  identidade: Pick<ClienteContrato["identidade"], "alunoPertenceAMinhaEmpresa">,
) => {
  const falhaDaLeitura = (causa: unknown) =>
    new FalhaProgresso({
      tipo:
        causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
          ? "sem_permissao"
          : causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO"
            ? "nao_encontrado"
            : "interno",
      causa: new Error("Falha na leitura do curso publicado", {
        cause: causa,
      }),
    });
  const lerCurso = (filtro: FiltroCurso) =>
    Effect.tryPromise({
      try: (signal) => conteudo.curso(filtro, { signal }),
      catch: falhaDaLeitura,
    }).pipe(
      Effect.map(({ curso }) => {
        const aulas = curso.modulos.flatMap((modulo) =>
          modulo.aulas.map(({ id, tipo, duracaoMinutos, duracaoSegundos }) =>
            tipo === "video"
              ? { id, tipo, duracaoMinutos, duracaoSegundos }
              : { id, tipo, duracaoMinutos },
          ),
        );
        return {
          id: curso.id,
          jornadaId: curso.jornadaId,
          titulo: curso.titulo,
          aulas,
        };
      }),
    );
  return {
    curso: (_contexto, cursoId) => lerCurso({ cursoId }),
    // Sem matrícula não há o que ler: a rota pede ao menos um curso.
    cursos: (_contexto, cursosIds) =>
      cursosIds.length === 0
        ? Effect.succeed([])
        : Effect.tryPromise({
            try: (signal) =>
              conteudo.cursosParaProgresso({ cursosIds }, { signal }),
            catch: falhaDaLeitura,
          }),
    origemAula: (_contexto, aulaId) => lerCurso({ aulaId }),
    aulaPublicada: (_contexto, aulaId) =>
      Effect.gen(function* () {
        const curso = yield* lerCurso({ aulaId });
        const aula = curso.aulas.find(({ id }) => id === aulaId);
        if (aula === undefined)
          return yield* new FalhaProgresso({
            tipo: "nao_encontrado",
            causa: new Error("Aula publicada não encontrada"),
          });
        return aula;
      }),
    verificarVinculo: (_contexto, usuarioId) =>
      Effect.tryPromise({
        try: (signal) =>
          identidade.alunoPertenceAMinhaEmpresa({ usuarioId }, { signal }),
        catch: (causa) =>
          new FalhaProgresso({
            tipo:
              causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
                ? "sem_permissao"
                : causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO"
                  ? "nao_encontrado"
                  : "interno",
            causa: new Error("Falha na leitura do vínculo administrativo", {
              cause: causa,
            }),
          }),
      }),
  } satisfies Pick<
    DependenciasComposicaoProgresso,
    "aulaPublicada" | "curso" | "cursos" | "origemAula" | "verificarVinculo"
  >;
};
