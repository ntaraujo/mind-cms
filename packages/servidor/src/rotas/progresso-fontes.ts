import type { AulaId, AulaPublicada, ClienteContrato } from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Effect } from "effect";

import type { DependenciasComposicaoProgresso } from "../../modulos/progresso/composicao";
import { FalhaProgresso } from "../../modulos/progresso/portas";

export const criarFontesProgresso = (
  conteudo: Pick<ClienteContrato["conteudo"], "aula" | "curso">,
  identidade: Pick<ClienteContrato["identidade"], "alunoPertenceAMinhaEmpresa">,
) => {
  const projetarAula = (aula: AulaPublicada) => {
    const { id, tipo, duracaoMinutos } = aula;
    if (tipo !== "video") return { id, tipo, duracaoMinutos };
    const videos = aula.blocos.filter((bloco) => bloco.tipo === "video");
    return {
      id,
      tipo,
      duracaoMinutos,
      duracaoSegundos:
        videos.length === 0
          ? null
          : videos.reduce((total, video) => total + video.duracaoSegundos, 0),
    };
  };
  const lerAula = (aulaId: AulaId) =>
    Effect.tryPromise({
      try: (signal) => conteudo.aula({ aulaId }, { signal }),
      catch: (causa) =>
        new FalhaProgresso({
          tipo:
            causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
              ? "sem_permissao"
              : causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO"
                ? "nao_encontrado"
                : "interno",
          causa: new Error("Falha na leitura da aula publicada", {
            cause: causa,
          }),
        }),
    }).pipe(Effect.map(({ aula }) => projetarAula(aula)));
  return {
    aulaPublicada: (_contexto, aulaId) => lerAula(aulaId),
    curso: (_contexto, origem) =>
      Effect.gen(function* () {
        const cursoId = typeof origem === "string" ? origem : origem.cursoId;
        const { curso } = yield* Effect.tryPromise({
          try: (signal) => conteudo.curso({ cursoId }, { signal }),
          catch: (causa) =>
            new FalhaProgresso({
              tipo:
                causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
                  ? "sem_permissao"
                  : causa instanceof ORPCError &&
                      causa.code === "NAO_ENCONTRADO"
                    ? "nao_encontrado"
                    : "interno",
              causa: new Error("Falha na leitura do curso publicado", {
                cause: causa,
              }),
            }),
        });
        const aulas = yield* Effect.forEach(
          curso.modulos.flatMap((modulo) => modulo.aulas),
          (resumo) =>
            Effect.gen(function* () {
              if (resumo.tipo !== "video") {
                const { id, tipo, duracaoMinutos } = resumo;
                return { id, tipo, duracaoMinutos };
              }
              if (
                typeof origem !== "string" &&
                origem.aula.id === resumo.id &&
                origem.aula.tipo === "video"
              )
                return origem.aula;
              return yield* lerAula(resumo.id);
            }),
          { concurrency: "unbounded" },
        );
        return {
          id: curso.id,
          jornadaId: curso.jornadaId,
          titulo: curso.titulo,
          aulas,
        };
      }),
    origemAula: (_contexto, aulaId) =>
      Effect.tryPromise({
        try: (signal) => conteudo.aula({ aulaId }, { signal }),
        catch: (causa) =>
          new FalhaProgresso({
            tipo:
              causa instanceof ORPCError && causa.code === "SEM_PERMISSAO"
                ? "sem_permissao"
                : causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO"
                  ? "nao_encontrado"
                  : "interno",
            causa: new Error("Falha na leitura da origem da aula", {
              cause: causa,
            }),
          }),
      }).pipe(
        Effect.map(({ curso, aula }) => ({
          cursoId: curso.id,
          aula: projetarAula(aula),
        })),
      ),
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
    "aulaPublicada" | "curso" | "origemAula" | "verificarVinculo"
  >;
};
