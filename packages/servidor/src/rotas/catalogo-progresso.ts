import type {
  AulaId,
  AulaPublicada,
  AulaResumo,
  ClienteContrato,
  ContextoAutenticado,
  CursoId,
} from "@mind/contrato";
import { ORPCError } from "@orpc/server";
import { Data, Effect } from "effect";

import {
  FalhaDependenciaProgresso,
  ProgressoNaoEncontrado,
  type AulaNoProgresso,
  type CursoNoProgresso,
  type DependenciasProgresso,
} from "../../modulos/progresso/dependencias";

type Conteudo = ClienteContrato["conteudo"];
type PortasCatalogoProgresso = Pick<
  DependenciasProgresso,
  "cursos" | "curso" | "aula" | "aulaPublicada" | "jornada"
>;

class ConteudoNaoEncontradoNoProgresso extends ProgressoNaoEncontrado {
  constructor(
    recurso: string,
    override readonly cause: Error,
  ) {
    super({ recurso });
  }
}

class ProjecaoPublicadaInvalida extends Data.TaggedError(
  "ProjecaoPublicadaInvalida",
)<{
  readonly aulaId: AulaId;
  readonly motivo: "video_ausente" | "videos_ambiguos" | "reflexoes_ambiguas";
}> {}

const ler = <Saida>(
  operacao: string,
  recurso: string,
  chamada: (signal: AbortSignal) => Promise<Saida>,
) =>
  Effect.tryPromise({
    try: chamada,
    catch: (causa) => {
      if (causa instanceof ORPCError && causa.code === "NAO_ENCONTRADO") {
        return new ConteudoNaoEncontradoNoProgresso(recurso, causa);
      }
      return new FalhaDependenciaProgresso({
        operacao,
        causa:
          causa instanceof Error
            ? causa
            : new Error("Falha na operação pública de Conteúdo", {
                cause: causa,
              }),
      });
    },
  });

const projecaoInvalida = (
  aulaId: AulaId,
  motivo: ProjecaoPublicadaInvalida["motivo"],
) =>
  Effect.fail(
    new FalhaDependenciaProgresso({
      operacao: "projetar aula publicada",
      causa: new ProjecaoPublicadaInvalida({ aulaId, motivo }),
    }),
  );

const lerAula = (conteudo: Conteudo, aulaId: AulaId) =>
  ler("ler aula publicada", "aula", (signal) =>
    conteudo.aula({ aulaId }, { signal }),
  );

const projetarPublicada = (
  aula: AulaPublicada,
): Effect.Effect<AulaNoProgresso, FalhaDependenciaProgresso> => {
  const { id, tipo, duracaoMinutos } = aula;
  if (tipo !== "video") return Effect.succeed({ id, tipo, duracaoMinutos });
  const [video, segundo] = aula.blocos.filter(
    (bloco) => bloco.tipo === "video",
  );
  if (video === undefined) return projecaoInvalida(id, "video_ausente");
  if (segundo !== undefined) return projecaoInvalida(id, "videos_ambiguos");
  return Effect.succeed({
    id,
    tipo,
    duracaoMinutos,
    duracaoSegundos: video.duracaoSegundos,
  });
};

const projetarAula = (conteudo: Conteudo, resumo: AulaResumo) => {
  const { id, tipo, duracaoMinutos } = resumo;
  if (tipo !== "video") return Effect.succeed({ id, tipo, duracaoMinutos });
  return lerAula(conteudo, id).pipe(
    Effect.flatMap(({ aula }) =>
      aula.tipo === "video"
        ? projetarPublicada(aula)
        : projecaoInvalida(id, "video_ausente"),
    ),
  );
};

const lerCurso = (conteudo: Conteudo, cursoId: CursoId) =>
  Effect.gen(function* () {
    const { curso } = yield* ler("ler curso publicado", "curso", (signal) =>
      conteudo.curso({ cursoId }, { signal }),
    );
    const aulas = yield* Effect.forEach(
      curso.modulos.flatMap((modulo) => modulo.aulas),
      (aula) => projetarAula(conteudo, aula),
      { concurrency: 4 },
    );
    return {
      id: curso.id,
      titulo: curso.titulo,
      jornadaId: curso.jornadaId,
      aulas,
    } satisfies CursoNoProgresso;
  });

/** Projeta apenas fatos publicados do contrato. Nenhuma consulta atravessa o banco de Conteúdo. */
export const criarCatalogoProgresso = (
  cliente: (contexto: ContextoAutenticado) => Conteudo,
): PortasCatalogoProgresso => ({
  curso: (contexto, cursoId) => lerCurso(cliente(contexto), cursoId),
  cursos: (contexto) =>
    Effect.gen(function* () {
      const conteudo = cliente(contexto);
      const catalogo = yield* ler(
        "ler catálogo publicado",
        "catálogo",
        (signal) => conteudo.catalogo(undefined, { signal }),
      );
      const ids = new Set(
        catalogo.jornadas.flatMap(({ cursos }) => cursos.map(({ id }) => id)),
      );
      return yield* Effect.forEach(ids, (id) => lerCurso(conteudo, id));
    }),
  aulaPublicada: (contexto, aulaId) =>
    lerAula(cliente(contexto), aulaId).pipe(
      Effect.flatMap(({ aula }) => projetarPublicada(aula)),
    ),
  aula: (contexto, aulaId) =>
    lerAula(cliente(contexto), aulaId).pipe(
      Effect.flatMap(({ aula, curso }) => {
        const [reflexao, segunda] = aula.blocos.filter(
          (bloco) => bloco.tipo === "reflita",
        );
        if (segunda !== undefined) {
          return projecaoInvalida(aulaId, "reflexoes_ambiguas");
        }
        return Effect.succeed({
          cursoId: curso.id,
          jornadaId: curso.jornada.id,
          perguntaReflexao: reflexao === undefined ? null : reflexao.pergunta,
        });
      }),
    ),
  jornada: (contexto, jornadaId) =>
    ler("ler jornada publicada", "jornada", (signal) =>
      cliente(contexto).jornada({ jornadaId }, { signal }),
    ).pipe(
      Effect.map(({ jornada, cursos }) => ({
        id: jornada.id,
        titulo: jornada.nome,
        cursos: cursos.map(({ id }) => id),
      })),
    ),
});
