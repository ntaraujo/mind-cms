import type {
  CursoId,
  CursoResumo,
  Jornada,
  MeuProgresso,
} from "@mind/contrato";

import type { AvancoCurso } from "../componentes/curso";

export interface CursoComJornada {
  readonly curso: CursoResumo;
  readonly jornada: Jornada;
}

/** Junta, na tela, o que dois módulos donos devolvem: Conteúdo e Progresso. */
export const indexarCatalogo = (
  jornadas: readonly {
    readonly jornada: Jornada;
    readonly cursos: readonly CursoResumo[];
  }[],
): ReadonlyMap<CursoId, CursoComJornada> =>
  new Map(
    jornadas.flatMap(({ jornada, cursos }) =>
      cursos.map((curso): [CursoId, CursoComJornada] => [
        curso.id,
        { curso, jornada },
      ]),
    ),
  );

/**
 * `progresso.meu` lista só os cursos com matrícula. Um curso que não está ali
 * é um curso sem matrícula, e a tela mostra isso como "Não iniciado" (`null`).
 */
export const avancoDoCurso = (
  progresso: MeuProgresso,
  cursoId: CursoId,
): AvancoCurso | null => {
  const curso = progresso.cursos.find((item) => item.cursoId === cursoId);
  if (curso === undefined) return null;
  return { concluidas: curso.aulasConcluidas, total: curso.totalAulas };
};
